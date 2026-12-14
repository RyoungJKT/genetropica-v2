import * as T from 'three'
import { chainSegments, type FrameSpan, type MdTraj } from '../../lib/mdTraj'
import type { MdSeries } from '../../data/types'

const STEPS = 6
const SIDES = 10
const mix = T.MathUtils.lerp
const smooth = T.MathUtils.smoothstep
const signed = (x: number, exponent: number) => Math.sign(x) * Math.abs(x) ** exponent

// The starting secondary-structure assignment is the only one in the export.
// It controls the ribbon profile. Each frame supplies fresh C-alpha positions.
function profile(ss: string, i: number) {
  const helix = ss[i] === 'H',
    sheet = ss[i] === 'E'
  const tip = sheet && ss[i + 1] !== 'E'
  return {
    width: helix ? 1.73 : sheet ? (tip ? 2.52 : 1.54) : 0.43,
    thick: helix ? 0.33 : sheet ? 0.3 : 0.43,
    flat: helix || sheet ? 1 : 0,
    tip,
  }
}

export function ribbonGeometry(traj: MdTraj, series: MdSeries) {
  const ca = Array.from({ length: traj.n_residues }, (_, i) => new T.Vector3().fromArray(traj.ca, i * 3))
  const segments = chainSegments(traj)
  const count = segments.reduce((n, [start, end]) => n + ((end - start - 1) * STEPS + 1) * SIDES, 0)
  const geo = new T.BufferGeometry()
  // Each vertex stores a reference direction, profile, colour and spline addresses.
  // The GPU expands these into a ribbon from just one row of coordinates.
  const axis = new Float32Array(count * 3)
  const shape = new Float32Array(count * 4)
  const tint = new Float32Array(count * 3)
  const address = new Float32Array(count * 4)
  const index = new Uint16Array((count - segments.length * SIDES) * 6)
  const ss = traj.secondary_structure
  const profiles = ca.map((_, i) => profile(ss, i))
  const shades = ca.map((pos, i) => {
    // A baked, local shading term gives the inside of the fold some depth
    // without a second render pass. No per-frame neighbour searches.
    let packing = 0
    for (let j = 0; j < ca.length; j++) {
      if (Math.abs(i - j) <= 2) continue
      const d = pos.distanceToSquared(ca[j])
      if (d < 144) packing += 1 - d / 144
    }
    const flex = smooth(series.rmsf[i]?.[1] ?? 0, 0.7, 3.3)
    return new T.Color(ss[i] === 'E' ? '#2dd1c8' : ss[i] === 'H' ? '#348ee0' : '#6db9e4')
      .lerp(new T.Color('#a8efff'), flex * 0.66)
      .multiplyScalar(1.18 - 0.78 * smooth(packing, 4, 27))
  })
  const a = new T.Vector3(),
    b = new T.Vector3(),
    guide = new T.Vector3(),
    tintAt = new T.Color()
  const directions = ca.map(() => new T.Vector3())
  let vertex = 0,
    cursor = 0
  for (const [start, end] of segments) {
    const last = end - 1
    for (let r = start + 1; r < last; r++) {
      const v = directions[r]
        .crossVectors(a.subVectors(ca[r], ca[r - 1]), b.subVectors(ca[r + 1], ca[r]))
        .normalize()
      // C-alpha bends alternate on strands. Pick one consistent side of the ribbon.
      if (r > start + 1 && v.dot(directions[r - 1]) < 0) v.negate()
    }
    if (last - start < 2) directions[start].set(1, 0, 0)
    else directions[start].copy(directions[start + 1])
    directions[last].copy(directions[last - 1] ?? directions[start])
    const rings = (last - start) * STEPS
    for (let ring = 0; ring <= rings; ring++) {
      const i = start + Math.floor(ring / STEPS),
        j = Math.min(last, i + 1)
      const u = (ring % STEPS) / STEPS,
        s = smooth(u, 0, 1)
      const p = profiles[i],
        q = profiles[j]
      const flat = mix(p.flat, q.flat, s)
      const width =
        q.tip && !p.tip
          ? mix(p.width, q.width, smooth(u, 0.55, 1))
          : p.tip
            ? mix(p.width, 0.36, u)
            : mix(p.width, q.width, s)
      const depth = mix(p.thick, q.thick, s)
      const exponent = mix(1, 0.55, flat)
      guide.copy(directions[i]).lerp(directions[j], u).normalize()
      tintAt.copy(shades[i]).lerp(shades[j], u)
      // Round the ends of each fragment separately. Never connect a gap.
      const cap = ring === 0 || ring === rings ? 0.02 : 1
      for (let side = 0; side < SIDES; side++, vertex++) {
        const angle = (side * 2 * Math.PI) / SIDES,
          x = Math.cos(angle),
          y = Math.sin(angle)
        guide.toArray(axis, vertex * 3)
        tintAt.toArray(tint, vertex * 3)
        const k = vertex * 4
        shape[k] = signed(x, exponent) * width * cap
        shape[k + 1] = signed(y, exponent) * depth * cap
        shape[k + 2] = signed(x, 2 - exponent) / width
        shape[k + 3] = signed(y, 2 - exponent) / depth
        // Consecutive indices are exact in float32. Store segment bounds to
        // clamp the cubic interpolation even where the chain is discontinuous.
        address[k] = i + u
        address[k + 1] = start
        address[k + 2] = last
        address[k + 3] = mix(ss[i] === 'E' ? 0.24 : 0.065, ss[j] === 'E' ? 0.24 : 0.065, s)
        if (ring === rings) continue
        const next = side === SIDES - 1 ? vertex - side : vertex + 1
        index[cursor++] = vertex
        index[cursor++] = next
        index[cursor++] = vertex + SIDES
        index[cursor++] = next
        index[cursor++] = next + SIDES
        index[cursor++] = vertex + SIDES
      }
    }
  }
  geo.setAttribute('position', new T.BufferAttribute(axis, 3))
  geo.setAttribute('profile', new T.BufferAttribute(shape, 4))
  geo.setAttribute('address', new T.BufferAttribute(address, 4))
  geo.setAttribute('tint', new T.BufferAttribute(tint, 3))
  geo.setIndex(new T.BufferAttribute(index, 1))
  return geo
}

export function ribbon(traj: MdTraj, series: MdSeries) {
  const geometry = ribbonGeometry(traj, series)
  const n = traj.n_residues
  const values = new Float32Array(n * 4)
  const texture = new T.DataTexture(values, n, 1, T.RGBAFormat, T.FloatType)
  const focus = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { trace: { value: texture }, focus },
    vertexShader: `
      uniform highp sampler2D trace;
      attribute vec4 profile, address;
      attribute vec3 tint;
      varying vec3 vColor, vNormal, vEye;
      vec4 sampleAt(int i) {
        return texelFetch(trace,ivec2(clamp(i, int(address.y),int(address.z)),0),0);
      }
      void main() {
        int i = int(address.x);
        float t = fract(address.x), s=address.w;
        vec4 b=sampleAt(i), c=sampleAt(i+1);
        vec3 a=sampleAt(i-1).xyz, d=sampleAt(i+2).xyz;
        // Smooth the strand zigzag without inventing unrecorded backbone atoms.
        vec3 p = b.xyz + s*(a+c.xyz-2.*b.xyz);
        vec3 q = c.xyz + s*(b.xyz+d-2.*c.xyz);
        vec3 m = .5*(c.xyz-a), n = .5*(d-b.xyz);
        vec3 e = 3.*(q-p)-2.*m-n;
        vec3 f = m+n-2.*(q-p);
        vec3 centre = p + t*(m+t*(e+t*f));
        vec3 tangent=normalize(m + t*(2.*e+3.*t*f));
        vec3 side=cross(tangent,position);
        if(dot(side,side)<.0001) side=cross(tangent,abs(tangent.y)<.9?vec3(0,1,0):vec3(1,0,0));
        vec3 normalDir=normalize(side), wide=cross(normalDir,tangent);
        vec3 point=centre+wide*profile.x+normalDir*profile.y;
        vNormal=normalMatrix*normalize(wide*profile.z+normalDir*profile.w);
        float contact=mix(b.w,c.w,smoothstep(.33,.67,t));
        vColor=mix(tint, vec3(1.,.29,.055),contact);
        vec4 mv=modelViewMatrix*vec4(point,1.);
        vEye=mv.xyz+vec3(0.,0.,300.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec3 vColor, vNormal, vEye;
      uniform float focus;
      void main() {
        vec3 n=normalize(vNormal);
        // In the tracking view a circular cutaway reveals the drug when a
        // foreground fold would obscure it. Depth is unchanged elsewhere.
        if(focus>.0 && vEye.z>4. && dot(vEye.xy,vEye.xy)<focus*focus) discard;
        vec3 key=normalize(vec3(-.58,.86,.54));
        vec3 side=normalize(vec3(.85,.25,-.42));
        vec3 eye=vec3(0.,0.,1.);
        float light=smoothstep(-.14,1.,dot(n,key));
        float rim=pow(1.-clamp(n.z,0.,1.),3.5);
        float edge=pow(max(0.,dot(n,side)),2.);
        float shine=max(0.,dot(n,normalize(key+eye)));
        float depth=mix(.105,1.14,smoothstep(-33.,26.,vEye.z));
        vec3 c = vColor * (vec3(.085,.112,.175) + light*1.07 + edge*.46 + .08*n.z);
        c += vec3(.54,.87,1.)*(.54*pow(shine,44.)+.12*pow(shine,9.)+rim*.29+edge*.24);
        c = mix(vec3(.002,.012,.036),c,depth);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  function setPose(span: FrameSpan, frame: number) {
    const a = span.i0 * n * 3,
      b = span.i1 * n * 3
    for (let i = 0; i < n; i++) {
      const j = i * 4
      for (let d = 0; d < 3; d++) {
        const k = i * 3 + d
        values[j + d] = mix(traj.ca[a + k], traj.ca[b + k], span.f)
      }
      values[j + 3] = 0
    }
    for (const id of traj.contacts[frame]) values[4 * id + 3] = 1
    texture.needsUpdate = true
  }
  return {
    mesh,
    setPose,
    focus,
    dispose() {
      texture.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
