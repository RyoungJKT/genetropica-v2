import { Matrix4, Quaternion, Vector3 } from 'three'
import { ligandCentroids, type FrameSpan, type MdTraj } from '../../lib/mdTraj'

// Reconstruct a display pose between adjacent samples. Interpolating world-space
// atoms directly can shrink a turning ring to a line. Instead rotate local bond
// frames, then close cycles and preserve the measured lengths. This only affects
// the visual transition. Measurements always come from one original snapshot.
export function createPose(traj: MdTraj) {
  const count = traj.n_ligand_atoms
  const stride = count * 3
  const points = new Float32Array(stride)
  const centres = ligandCentroids(traj)
  const centre = new Vector3()
  const neighbours = Array.from({ length: count }, () => [] as number[])
  const bonds = traj.ligand_bonds
  for (const [a, b] of bonds) {
    neighbours[a].push(b)
    neighbours[b].push(a)
  }
  // A rooted traversal lets each branch turn around its parent. For rings the
  // non-tree edges are enforced below along with all other bond constraints.
  const order = [neighbours.findIndex((n) => n.length >= 2)]
  if (order[0] < 0) order[0] = 0
  const edges: { parent: number; child: number; from: Vector3; to: Vector3 }[] = []
  for (let i = 0; i < order.length; i++) {
    const parent = order[i]
    for (const child of neighbours[parent]) {
      if (order.includes(child)) continue
      order.push(child)
      edges.push({ parent, child, from: new Vector3(), to: new Vector3() })
    }
  }
  if (order.length !== count) throw new Error('Incomplete ligand topology')
  const nodes = neighbours.map(() => ({ a: new Quaternion(), b: new Quaternion(), q: new Quaternion() }))
  const x = new Vector3(),
    y = new Vector3(),
    z = new Vector3(),
    tmp = new Vector3()
  const matrix = new Matrix4()
  function basis(i: number, offset: number, out: Quaternion) {
    if (neighbours[i].length < 2) return out.identity()
    tmp.fromArray(traj.lig, offset + i * 3)
    x.fromArray(traj.lig, offset + neighbours[i][0] * 3)
      .sub(tmp)
      .normalize()
    y.fromArray(traj.lig, offset + neighbours[i][1] * 3).sub(tmp)
    z.crossVectors(x, y).normalize()
    y.crossVectors(z, x)
    return out.setFromRotationMatrix(matrix.makeBasis(x, y, z))
  }
  const inverse = new Quaternion()
  function localVector(offset: number, parent: number, child: number, q: Quaternion, v: Vector3) {
    return v
      .fromArray(traj.lig, offset + child * 3)
      .sub(tmp.fromArray(traj.lig, offset + parent * 3))
      .applyQuaternion(inverse.copy(q).invert())
  }

  // The second-neighbour distances constrain angles at branch points. Use
  // these as soft guides only, giving the actual bond lengths final priority.
  const pairs = bonds.slice()
  for (const list of neighbours) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) pairs.push([list[i], list[j]])
    }
  }
  const lengths = new Float32Array(pairs.length)
  const fromLen = new Float32Array(pairs.length),
    toLen = new Float32Array(pairs.length)
  function distances(offset: number, dest: Float32Array) {
    for (let i = 0; i < pairs.length; i++) {
      const [a, b] = pairs[i]
      dest[i] = x.fromArray(traj.lig, offset + a * 3).distanceTo(y.fromArray(traj.lig, offset + b * 3))
    }
  }

  let previous = -1
  function update({ i0, i1, f }: FrameSpan) {
    centre.fromArray(centres, i0 * 3).lerp(tmp.fromArray(centres, i1 * 3), f)
    if (!f || i0 === i1 || f === 1) {
      const start = (f === 1 ? i1 : i0) * stride
      for (let i = 0; i < stride; i++) points[i] = traj.lig[start + i]
      return
    }
    if (previous !== i0) {
      previous = i0
      distances(i0 * stride, fromLen)
      distances(i1 * stride, toLen)
      for (let i = 0; i < count; i++) {
        basis(i, i0 * stride, nodes[i].a)
        basis(i, i1 * stride, nodes[i].b)
      }
      for (const edge of edges) {
        const { parent, child } = edge
        localVector(i0 * stride, parent, child, nodes[parent].a, edge.from)
        localVector(i1 * stride, parent, child, nodes[parent].b, edge.to)
      }
    }
    for (const node of nodes) node.q.slerpQuaternions(node.a, node.b, f)
    points.fill(0)
    for (const e of edges) {
      tmp
        .copy(e.from)
        .lerp(e.to, f)
        .applyQuaternion(nodes[e.parent].q)
        .add(x.fromArray(points, e.parent * 3))
        .toArray(points, e.child * 3)
    }
    for (let i = 0; i < pairs.length; i++) lengths[i] = fromLen[i] + (toLen[i] - fromLen[i]) * f
    for (let pass = 0; pass < 24; pass++) {
      const soft = pass < 7
      let worst = 0
      for (let i = (soft ? pairs.length : bonds.length) - 1; i >= 0; i--) {
        const a = pairs[i][0] * 3,
          b = pairs[i][1] * 3
        const dx = points[b] - points[a],
          dy = points[b + 1] - points[a + 1],
          dz = points[b + 2] - points[a + 2]
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
        const err = len - lengths[i]
        worst = Math.max(worst, Math.abs(err))
        const k = (err * (i < bonds.length ? 0.5 : 0.35)) / len
        points[a] += dx * k
        points[a + 1] += dy * k
        points[a + 2] += dz * k
        points[b] -= dx * k
        points[b + 1] -= dy * k
        points[b + 2] -= dz * k
      }
      if (worst < 0.0005) break
    }
    tmp.set(0, 0, 0)
    for (let i = 0; i < stride; i += 3) tmp.add(x.fromArray(points, i))
    tmp.multiplyScalar(-1 / count).add(centre)
    for (let i = 0; i < stride; i += 3) x.fromArray(points, i).add(tmp).toArray(points, i)
  }
  return { points, centre, centres, update }
}
