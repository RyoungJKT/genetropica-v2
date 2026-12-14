import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { VDW, traces, type Atom, type Ligand, type Residue } from '../../lib/bindingPose'

export const ELEMENTS: Record<string, string> = {
  C: '#ffa327', N: '#397aff', O: '#f43939', S: '#f3dc34', H: '#f9f8ef',
  Cl: '#63d969', F: '#9de777', P: '#e56624', Br: '#ad4e30',
}
const RADIUS: Record<string, number> = {
  C: 0.435, O: 0.39, N: 0.405, H: 0.245, F: 0.36, Cl: 0.455, S: 0.47, Br: 0.49, P: 0.47,
}
const Y = new T.Vector3(0, 1, 0)
interface Part { matrix: T.Matrix4; colour: string }

function ball(p: T.Vector3, radius: number, colour: string): Part {
  return { matrix: new T.Matrix4().makeScale(radius, radius, radius).setPosition(p), colour }
}

function stick(a: T.Vector3, b: T.Vector3, radius: number, colour: string): Part {
  const mid = a.clone().lerp(b, 0.5)
  const d = b.clone().sub(a)
  const scale = new T.Vector3(radius, d.length(), radius)
  return { matrix: new T.Matrix4().compose(mid, new T.Quaternion().setFromUnitVectors(Y, d.normalize()), scale), colour }
}

// The same instance transforms and colours are used at both resolutions.
// A geometry swap avoids rebuilding the model or compiling new materials.
const detail = new WeakMap<T.Mesh, { still: T.BufferGeometry; moving: T.BufferGeometry }>()
export function setMotionGeometry(model: T.Object3D, moving: boolean) {
  model.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    const pair = detail.get(obj)
    if (!pair) return
    obj.geometry = moving ? pair.moving : pair.still
    obj.receiveShadow = !moving && obj.castShadow
  })
}

function instances(parts: Part[], sphere: boolean, roughness: number) {
  const shape = sphere ? new T.SphereGeometry(1, 40, 28) : new T.CylinderGeometry(1, 1, 1, 24, 1, true)
  const material = new T.MeshStandardMaterial({ roughness, metalness: 0.03 })
  const mesh = new T.InstancedMesh(shape, material, parts.length)
  parts.forEach(({ matrix, colour }, i) => {
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, new T.Color(colour))
  })
  detail.set(mesh, {
    still: shape,
    moving: sphere ? new T.SphereGeometry(1, 16, 12) : new T.CylinderGeometry(1, 1, 1, 10, 1, true),
  })
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export function drugModel({ atoms, bonds }: Ligand, hydrogens: boolean) {
  const shown = atoms.filter(a => (a.element === 'H') === hydrogens)
  const spheres = shown.map(a => ball(a.p, RADIUS[a.element], ELEMENTS[a.element]))
  const links: Part[] = []
  for (const { a, b, order } of bonds) {
    const start = atoms[a], end = atoms[b]
    if ((start.element === 'H' || end.element === 'H') !== hydrogens) continue
    // Draw parallel rails in the local bond plane for explicit double/triple
    // bonds. Never infer drug connectivity from interatomic distances.
    const axis = end.p.clone().sub(start.p).normalize()
    let offset = new T.Vector3()
    if (order > 1) {
      for (const { a: u, b: v } of bonds) {
        if (![u, v].some(i => i === a || i === b)) continue
        const adjacent = [u, v].find(i => i !== a && i !== b)
        if (adjacent === undefined) continue
        const d = atoms[adjacent].p.clone().sub(start.p)
        offset = d.addScaledVector(axis, -axis.dot(d))
        if (offset.lengthSq() > 0.02) break
      }
      if (offset.lengthSq() < 0.02) offset.crossVectors(axis, Math.abs(axis.y) < 0.9 ? Y : new T.Vector3(1, 0, 0))
      offset.normalize()
    }
    const radius = hydrogens ? 0.088 : order === 1 ? 0.164 : order === 2 ? 0.099 : 0.076
    for (let k = 0; k < order; k++) {
      const shift = (k - (order - 1) / 2) * (order === 3 ? 0.214 : 0.29)
      const p = start.p.clone().addScaledVector(offset, shift), q = end.p.clone().addScaledVector(offset, shift)
      const mid = p.clone().lerp(q, 0.5)
      links.push(stick(p, mid, radius, ELEMENTS[start.element]), stick(mid, q, radius, ELEMENTS[end.element]))
    }
  }
  const balls = instances(spheres, true, 0.31), rails = instances(links, false, 0.35)
  const group = new T.Group().add(balls, rails)
  function fill(enabled: boolean) {
    if (rails.visible === !enabled) return
    rails.visible = !enabled
    shown.forEach((a, i) => {
      const r = VDW[a.element]
      balls.setMatrixAt(i, enabled ? new T.Matrix4().makeScale(r, r, r).setPosition(a.p) : spheres[i].matrix)
    })
    balls.instanceMatrix.needsUpdate = true
    balls.computeBoundingSphere()
    balls.material.roughness = enabled ? 0.42 : 0.31
  }
  return { group, fill }
}

// A trace through the deposited C-alpha positions. No secondary structure
// assignments are present in the cropped files.
export function backbone(pocket: Residue[]) {
  const sections = traces(pocket)
  function geometry(samples: number, sides: number) {
    const parts = sections.map(ps => new T.TubeGeometry(new T.CatmullRomCurve3(ps), (ps.length - 1) * samples, 0.39, sides, false))
    const geo = mergeGeometries(parts)
    for (const p of parts) p.dispose()
    return geo
  }
  const tube = new T.Mesh(geometry(10, 14), new T.MeshStandardMaterial({ color: '#468f83', roughness: 0.52, side: T.DoubleSide }))
  detail.set(tube, { still: tube.geometry, moving: geometry(4, 8) })
  return tube
}

// PDB exports omit CONECT records. Infer only short, intra-residue stick
// segments in the displayed residues, never link them to the drug.
export function residueSticks(residues: Residue[], selected = false) {
  const spheres: Part[] = [], links: Part[] = []
  const colour = (a: Atom) => a.element === 'C' ? selected ? '#c5f253' : '#92d2bd' : ELEMENTS[a.element]
  for (const r of residues) {
    const atoms = Array.from(r.atoms.values())
    for (const [i, a] of atoms.entries()) {
      spheres.push(ball(a.p, selected ? 0.275 : 0.157, colour(a)))
      for (const b of atoms.slice(0, i)) {
        const length = a.p.distanceTo(b.p)
        if (length < 0.9 || length > (a.element === 'S' || b.element === 'S' ? 1.98 : 1.79)) continue
        const mid = a.p.clone().lerp(b.p, 0.5), radius = selected ? 0.146 : 0.109
        links.push(stick(a.p, mid, radius, colour(a)), stick(mid, b.p, radius, colour(b)))
      }
    }
  }
  return new T.Group().add(instances(spheres, true, 0.4), instances(links, false, 0.44))
}

export function disposeMeshes(group: T.Object3D) {
  group.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    if (o instanceof T.InstancedMesh) o.dispose()
    const pair = detail.get(o)
    if (pair) {
      pair.still.dispose()
      pair.moving.dispose()
      detail.delete(o)
    } else o.geometry.dispose()
    o.material.dispose()
  })
  group.removeFromParent()
}
