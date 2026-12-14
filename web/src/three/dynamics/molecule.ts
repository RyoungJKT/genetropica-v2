import * as T from 'three'
import { trailSegments, type FrameSpan, type MdTraj } from '../../lib/mdTraj'
import { createPose } from './poses'

const element: Record<string, [string, number]> = {
  C: ['#ffb01e', 0.54],
  N: ['#4885ff', 0.52],
  O: ['#ff4937', 0.5],
  F: ['#85ed96', 0.48],
  S: ['#f4df47', 0.61],
  P: ['#f68633', 0.6],
  Cl: ['#55ce63', 0.58],
  Br: ['#ba6031', 0.61],
}
const up = new T.Vector3(0, 1, 0)

export function molecule(traj: MdTraj) {
  const pose = createPose(traj)
  const sphere = new T.SphereGeometry(1, 18, 12)
  const cylinder = new T.CylinderGeometry(1, 1, 1, 12, 1, true)
  const material = new T.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal, vColor;
      void main(){
        mat3 m=mat3(instanceMatrix);
        vNormal=normalMatrix*(m*normal);
        vColor=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 vNormal, vColor;
      void main(){
        vec3 n=normalize(vNormal);
        float light=.15+.95*max(0.,dot(n,normalize(vec3(-.5,.84,.6))))+.29*max(0.,n.z);
        float edge=pow(max(0.,dot(n,normalize(vec3(.72,.42,-.28)))),4.);
        float glint=pow(max(0.,dot(n,normalize(vec3(-.32,.45,.83)))),26.);
        float rim=pow(1.-clamp(n.z,0.,1.),3.);
        vec3 c=vColor*light+vec3(.98,.97,.84)*(.86*glint+.35*edge+.12*rim);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
  // All spheres share one draw call and all half-bonds share another.
  const atoms = new T.InstancedMesh(sphere, material, traj.n_ligand_atoms)
  const bonds = new T.InstancedMesh(cylinder, material, 2 * traj.ligand_bonds.length)
  const radii = traj.ligand_elements.map((el) => element[el]?.[1] ?? 0.6)
  const colors = traj.ligand_elements.map((el) => new T.Color(element[el]?.[0] ?? '#d7dfe9'))
  colors.forEach((color, i) => atoms.setColorAt(i, color))
  traj.ligand_bonds.forEach(([a, b], i) => {
    bonds.setColorAt(i * 2, colors[a])
    bonds.setColorAt(i * 2 + 1, colors[b])
  })
  for (const mesh of [atoms, bonds]) {
    mesh.layers.enable(1) // The detail camera sees just the drug.
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  // Size the magnified view once. A changing scale would suggest a change in size.
  const point = new T.Vector3()
  let radius = 0
  for (let i = 0; i < traj.frames; i++) {
    point.fromArray(pose.centres, i * 3)
    for (let j = 0; j < traj.n_ligand_atoms; j++) {
      radius = Math.max(
        radius,
        point.distanceTo(pose.centre.fromArray(traj.lig, (i * traj.n_ligand_atoms + j) * 3)) + radii[j],
      )
    }
  }

  const segments = trailSegments(traj)
  const ends = new Uint16Array(traj.frames)
  for (let k = 1; k < segments.length; k += 2) ends[segments[k]] = k + 1
  for (let i = 1; i < traj.frames; i++) ends[i] = Math.max(ends[i], ends[i - 1])
  const path = new T.BufferGeometry()
  path.setAttribute('position', new T.BufferAttribute(pose.centres, 3))
  path.setIndex(new T.BufferAttribute(segments, 1))
  const trail = new T.LineSegments(
    path,
    new T.LineBasicMaterial({ color: '#ffc66a', transparent: true, opacity: 0.58, depthWrite: false }),
  )
  trail.frustumCulled = false

  // Protein partner coordinates are exported only for individual frames.
  // Draw the exact endpoints on pause, never stretch them across two poses.
  const maxHb = Math.max(1, ...traj.hbonds.map((p) => p.length))
  const hbMaterial = new T.MeshBasicMaterial({ color: '#ff93d8' })
  const dashes = new T.InstancedMesh(cylinder, hbMaterial, maxHb * 5)
  const partners = new T.InstancedMesh(sphere, hbMaterial, maxHb)
  dashes.frustumCulled = false
  partners.frustumCulled = false
  const group = new T.Group().add(atoms, bonds, trail, dashes, partners)
  const xyz = pose.points
  const mat = new T.Matrix4(),
    rot = new T.Quaternion()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    dir = new T.Vector3(),
    scale = new T.Vector3()
  function link(mesh: T.InstancedMesh, index: number, n: number, r: number, part: number) {
    dir.subVectors(b, a)
    scale.set(r, (dir.length() * part) / n, r)
    rot.setFromUnitVectors(up, dir.normalize())
    for (let i = 0; i < n; i++) {
      point.lerpVectors(a, b, (i + 0.5) / n)
      mesh.setMatrixAt(index + i, mat.compose(point, rot, scale))
    }
  }
  function setPose(span: FrameSpan, frame: number, playing: boolean) {
    pose.update(span)
    for (let i = 0; i < traj.n_ligand_atoms; i++) {
      const r = radii[i]
      atoms.setMatrixAt(i, mat.makeScale(r, r, r).setPosition(point.fromArray(xyz, i * 3)))
    }
    atoms.instanceMatrix.needsUpdate = true
    for (let k = 0; k < traj.ligand_bonds.length; k++) {
      const [i, j] = traj.ligand_bonds[k]
      a.fromArray(xyz, 3 * i)
      b.fromArray(xyz, 3 * j)
      link(bonds, 2 * k, 2, 0.194, 1.001)
    }
    bonds.instanceMatrix.needsUpdate = true
    const first = ends[Math.max(0, span.i0 - Math.round(3 / traj.dt_ns))]
    path.setDrawRange(first, ends[span.i0] - first)
    const list = traj.hbonds[frame]
    partners.count = playing ? 0 : list.length
    dashes.count = partners.count * 5
    for (let k = 0; k < partners.count; k++) {
      const [atom, x, y, z] = list[k]
      a.fromArray(xyz, 3 * atom)
      b.set(x, y, z)
      partners.setMatrixAt(k, mat.makeScale(0.27, 0.27, 0.27).setPosition(b))
      link(dashes, k * 5, 5, 0.082, 0.57)
    }
    if (partners.count) {
      partners.instanceMatrix.needsUpdate = true
      dashes.instanceMatrix.needsUpdate = true
    }
  }

  return {
    group,
    setPose,
    radius,
    centre: pose.centre,
    trail,
    dispose() {
      atoms.dispose()
      bonds.dispose()
      dashes.dispose()
      partners.dispose()
      sphere.dispose()
      cylinder.dispose()
      material.dispose()
      hbMaterial.dispose()
      path.dispose()
      trail.material.dispose()
    },
  }
}
