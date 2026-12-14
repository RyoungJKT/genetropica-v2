import * as T from 'three'
import { depthGrid } from './visibility'
import { VDW, type Ligand, type Residue } from '../../lib/bindingPose'

// Heavy-atom van der Waals surface (Å), not a solvent surface.
// Table 1, https://doi.org/10.1021/acs.energyfuels.9b00165
const TEAL: Record<string, string> = { C: '#55ae9c', N: '#429095', O: '#8bc5af', S: '#acba81' }

// Orthographic sphere impostors. One quad per atom, with the true curved
// surface reconstructed per pixel, including depth for occlusion and rotation.
export function spaceFill(pocket: Residue[], ligand: Ligand, origin: T.Vector3) {
  const balls = pocket.flatMap((r, i) => [...r.atoms.values()].map(a => ({
    p: a.p.clone().sub(origin), radius: VDW[a.element], colour: new T.Color(TEAL[a.element]), residue: i, view: new T.Vector3(),
  })))
  // Compact the visible atoms into one buffer. The local shading records
  // never change as the camera turns, so each is copied as a single block.
  const neighbours = [0, 1, 2, 3, 4, 5]
  const stride = 8 + 4 * neighbours.length
  const records = new Float32Array(stride * balls.length)
  const instances = new T.InstancedInterleavedBuffer(new Float32Array(records.length), stride).setUsage(T.DynamicDrawUsage)
  const quad = new T.PlaneGeometry(2, 2)
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex(quad.index)
  geo.setAttribute('position', quad.getAttribute('position'))
  geo.setAttribute('sphere', new T.InterleavedBufferAttribute(instances, 4, 0))
  geo.setAttribute('tint', new T.InterleavedBufferAttribute(instances, 4, 4))
  neighbours.forEach(i => geo.setAttribute('near' + i, new T.InterleavedBufferAttribute(instances, 4, 8 + i * 4)))
  const material = new T.ShaderMaterial({
    vertexShader: `
      attribute vec4 sphere, tint;
      ${neighbours.map((_, i) => 'attribute vec4 near' + i + ';').join('\n')}
      varying vec4 vNear[6];
      varying vec3 vTint;
      varying vec2 vXY;
      varying float vZ, vFocus, vScale;
      void main() {
        vXY = position.xy;
        vFocus = tint.w;
        vTint = tint.rgb;
        float radius = sphere.w;
        vec4 centre = modelViewMatrix * vec4(sphere.xyz, 1.);
        vZ = centre.z + cameraPosition.z;
        vScale = radius * projectionMatrix[2].z * 0.5;
        centre.xy += position.xy * radius;
        gl_Position = projectionMatrix * centre;
        ${neighbours.map((_, i) => 'vNear[' + i + '] = vec4(mat3(modelViewMatrix) * near' + i + '.xyz, near' + i + '.w);').join('\n')}
      }
    `,
    fragmentShader: `
      varying vec4 vNear[6];
      varying vec3 vTint;
      varying vec2 vXY;
      varying float vZ, vFocus, vScale;
      float shade(vec4 other, vec3 n) {
        vec3 d = other.xyz - n;
        float dist = max(length(d), 0.001);
        float facing = dot(n,d) / dist;
        float range = smoothstep(0.28, 1.1, other.w / dist);
        return clamp(facing + 0.86, 0., 1.) * range;
      }
      void main() {
        float r2 = dot(vXY, vXY);
        if (r2 > 1.) discard;
        vec3 n = vec3(vXY, sqrt(1. - r2));
        gl_FragDepth = gl_FragCoord.z + vScale * n.z;
        float occ = 0.;
        for (int i = 0; i < 6; i++) occ += shade(vNear[i], n);
        float ao = 0.045 + 0.955 * exp(-1.42 * occ);
        vec3 key = normalize(vec3(-0.45, 0.8, 0.8));
        float rim = max(0., dot(n, normalize(vec3(0.85,0.55,-0.25))));
        float spec = pow(max(dot(n, normalize(key + vec3(0.,0.,1.))), 0.), 36.);
        vec3 base = mix(vTint, vec3(0.73,0.98,0.19),vFocus);
        vec3 light = base * (0.17 + 0.91 * max(dot(n,key), 0.) + 0.22 * rim);
        light += vec3(0.65,1.,0.94) * (0.16 * spec + 0.26 * rim * rim * rim);
        float depth = mix(0.09,0.93,smoothstep(-11.,5.,vZ));
        light *= mix(ao * depth,0.38 + 0.74 * ao,vFocus);
        gl_FragColor = vec4(light + vec3(0.001,0.007,0.01),1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.Mesh(geo, material)
  // The base quad does not bound all instances. show() handles culling.
  mesh.frustumCulled = false
  // Nearest spheres supply ambient occlusion only. They imply no bonds.
  const sorted = balls.map((_, i) => i).sort((a, b) => balls[a].p.x - balls[b].p.x)
  let left = 0
  for (const i of sorted) {
    const { p, radius, colour } = balls[i]
    const offset = i * stride
    records[offset] = p.x + origin.x
    records[offset + 1] = p.y + origin.y
    records[offset + 2] = p.z + origin.z
    records[offset + 3] = radius
    colour.toArray(records, offset + 4)
    const closest: { d: number; j: number }[] = []
    while (balls[sorted[left]].p.x < p.x - 5) left++
    for (let k = left; k < sorted.length; k++) {
      const j = sorted[k]
      if (balls[j].p.x > p.x + 5) break
      const d = p.distanceToSquared(balls[j].p)
      if (i !== j && d < 25) closest.push({ d, j })
    }
    closest.sort((a, b) => a.d - b.d || a.j - b.j).slice(0, neighbours.length).forEach(({ j }, k) => {
      const other = balls[j], slot = offset + 8 + 4 * k
      records[slot] = (other.p.x - p.x) / radius
      records[slot + 1] = (other.p.y - p.y) / radius
      records[slot + 2] = (other.p.z - p.z) / radius
      records[slot + 3] = other.radius / radius
    })
  }
  const blocks = balls.map((_, i) => records.subarray(i * stride, (i + 1) * stride))

  // Reuse the transformed positions and index list across frames. Both
  // cutaway and culling operate in view space and never edit the geometry.
  const drug = ligand.atoms.map(a => ({ p: a.p.clone().sub(origin), view: new T.Vector3(), h: a.element === 'H' }))
  const heavy = drug.filter(a => !a.h)
  const focus: typeof balls = []
  const visible: number[] = []
  const grid = depthGrid()
  const byDepth = (i: number, j: number) => balls[j].view.z - balls[i].view.z
  function show(rotation: T.Quaternion, camera: T.OrthographicCamera, cutaway: boolean, selected: number, hydrogens: boolean) {
    const halfWidth = camera.right / camera.zoom, halfHeight = camera.top / camera.zoom
    const cx = camera.position.x, cy = camera.position.y
    const ligandAtoms = hydrogens ? drug : heavy
    focus.length = visible.length = 0
    for (const a of ligandAtoms) a.view.copy(a.p).applyQuaternion(rotation)
    for (const b of balls) {
      b.view.copy(b.p).applyQuaternion(rotation)
      if (b.residue === selected) focus.push(b)
    }
    for (let i = 0; i < balls.length; i++) {
      const { view, radius, residue } = balls[i]
      if (Math.abs(view.x - cx) > halfWidth + radius || Math.abs(view.y - cy) > halfHeight + radius) continue
      if (cutaway && residue !== selected) {
        if (view.z >= 1.5 + 0.025 * (view.x * view.x + view.y * view.y)) continue
        if (occludes(view, ligandAtoms, radius, radius + 0.95)) continue
        if (occludes(view, focus, 0, radius + 0.7)) continue
      }
      visible.push(i)
    }
    visible.sort(byDepth)
    grid.clear(cx, cy, halfWidth, halfHeight)
    let count = 0
    for (const i of visible) {
      const { view, radius, residue } = balls[i]
      if (!grid.visible(view.x, view.y, view.z, radius)) continue
      instances.array.set(blocks[i], count * stride)
      instances.array[count * stride + 7] = Number(residue === selected)
      count++
    }
    geo.instanceCount = count
    instances.clearUpdateRanges()
    if (count > 0) {
      instances.addUpdateRange(0, count * stride)
      instances.needsUpdate = true
    }
  }
  return { mesh, show }
}

function occludes(p: T.Vector3, targets: { view: T.Vector3 }[], depth: number, distance: number) {
  for (const { view } of targets) {
    if (p.z > view.z - depth && (p.x - view.x) ** 2 + (p.y - view.y) ** 2 < distance * distance) return true
  }
  return false
}
