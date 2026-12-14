import { Box3, Matrix4, Quaternion, Vector3 } from 'three'
import type { Contact } from '../data/types'

// Readers for GeneTropica's static exports only. Both files already use the same
// coordinate frame (Å). Never fit the drug and the protein separately.
// Conventional Bondi van der Waals radii in Å (https://doi.org/10.1021/j100785a001).
export const VDW: Record<string, number> = {
  H: 1.2, C: 1.7, O: 1.52, N: 1.55, S: 1.8, F: 1.47, Cl: 1.75, P: 1.8, Br: 1.85,
}

export interface Atom { element: string; p: Vector3 }
export interface Bond { a: number; b: number; order: number }
export interface Residue {
  id: string
  chain: string
  number: number
  atoms: Map<string, Atom>
}
export interface Ligand { atoms: Atom[]; bonds: Bond[] }

export function residueKey(c: Pick<Contact, 'chain' | 'num' | 'res'>) {
  return [c.chain.trim(), String(c.num).trim(), c.res.trim().toUpperCase()].join('/')
}

function point(line: string, offset: number, width: number) {
  const fields = [0, 1, 2].map(i => line.slice(offset + i * width, offset + (i + 1) * width).trim())
  if (fields.some(f => !f || !Number.isFinite(Number(f)))) throw Error('Missing coordinates')
  return new Vector3(...fields.map(Number))
}

export function readLigand(mol: string): Ligand {
  // Keep leading blank lines. The fixed-width V2000 counts row is line 4.
  const rows = mol.split(/\r?\n/)
  if (!rows[3]?.includes('V2000')) throw Error('Expected a V2000 molecule')
  const n = Number(rows[3].slice(0, 3)), m = Number(rows[3].slice(3, 6))
  if (!Number.isInteger(n) || !Number.isInteger(m) || n < 1 || m < 0 ||
      rows.length < n + m + 5 || !rows.slice(4 + n + m).some(l => l.startsWith('M  END'))) {
    throw Error('Incomplete molecule')
  }
  const atoms = rows.slice(4, n + 4).map(l => {
    const element = l.slice(31, 34).trim()
    if (!Object.hasOwn(VDW, element)) throw Error('Unsupported element')
    return { element, p: point(l, 0, 10) }
  })
  const bonds = rows.slice(n + 4, n + m + 4).map(l => {
    const a = Number(l.slice(0, 3)) - 1, b = Number(l.slice(3, 6)) - 1, order = Number(l.slice(6, 9))
    if (!atoms[a] || !atoms[b] || a === b || ![1, 2, 3].includes(order)) throw Error('Invalid bond')
    return { a, b, order }
  })
  return { atoms, bonds }
}

export function readPocket(pdb: string): Residue[] {
  const residues = new Map<string, Residue>()
  for (const l of pdb.split(/\r?\n/)) {
    if (l.startsWith('ENDMDL')) break
    if (!l.startsWith('ATOM  ') || ![' ', 'A'].includes(l[16])) continue
    const element = l.slice(76, 78).trim()
    if (element === 'H') continue
    const chain = l[21].trim(), num = l.slice(22, 26).trim(), res = l.slice(17, 20).trim()
    const name = l.slice(12, 16).trim()
    if (!num || !res || !Object.hasOwn(VDW, element) || !name) throw Error('Incomplete atom record')
    const id = residueKey({ chain, num: num + l[26].trim(), res })
    if (!residues.has(id)) residues.set(id, { id, chain, number: Number(num), atoms: new Map() })
    residues.get(id)!.atoms.set(name, { element, p: point(l, 30, 8) })
  }
  if (!residues.size) throw Error('Empty pocket')
  return [...residues.values()]
}

// The site supplies fragments. Don't draw a continuous backbone across gaps.
export function traces(residues: Residue[]) {
  const pieces: Vector3[][] = []
  let previous: Residue | undefined
  for (const residue of residues) {
    const ca = residue.atoms.get('CA')?.p
    if (!ca) { previous = undefined; continue }
    if (!previous || residue.chain !== previous.chain || residue.number !== previous.number + 1 ||
        ca.distanceTo(previous.atoms.get('CA')!.p) > 4.3) pieces.push([])
    pieces[pieces.length - 1].push(ca)
    previous = residue
  }
  return pieces.filter(piece => piece.length > 1)
}

// Find a readable orthographic projection, favouring views where atoms don't
// eclipse one another. Only the view rotates. The input pose is immutable.
export function framing(ligand: Ligand, pocket: Residue[]) {
  const heavy = ligand.atoms.filter(a => a.element !== 'H').map(a => a.p)
  if (heavy.length < 2) throw Error('Missing scaffold')
  const centre = new Box3().setFromPoints(heavy).getCenter(new Vector3())
  const span = new Vector3()
  const pairs: Vector3[] = []
  for (const [i, a] of heavy.entries()) for (const b of heavy.slice(0, i)) {
    const v = a.clone().sub(b)
    pairs.push(v)
    if (v.lengthSq() > span.lengthSq()) span.copy(v)
  }
  const outward = new Vector3()
  for (const residue of pocket) {
    for (const a of residue.atoms.values()) {
      const delta = centre.clone().sub(a.p)
      outward.addScaledVector(delta, 1 / Math.max(1, delta.lengthSq()))
    }
  }
  outward.normalize()
  let best = Infinity
  const z = new Vector3()
  for (let i = 0; i < 512; i++) {
    const h = (i + 0.5) / 512, r = Math.sqrt(1 - h * h), t = 2.399963 * i
    const axis = new Vector3(r * Math.cos(t), r * Math.sin(t), h)
    let score = 0.056 * span.dot(axis) ** 2 - 0.7 * Math.abs(axis.dot(outward))
    for (const v of pairs) score += Math.max(0, 1.42 - v.lengthSq() + v.dot(axis) ** 2) ** 4
    if (score < best) { best = score; z.copy(axis) }
  }
  if (z.dot(outward) < 0) z.negate()
  const y = z.clone().cross(span).normalize()
  const x = y.clone().cross(z)
  const rotation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)).invert()
  rotation.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.28))
  const box = new Box3().setFromPoints(heavy.map(p => p.clone().applyQuaternion(rotation)))
  const origin = box.getCenter(new Vector3()).applyQuaternion(rotation.clone().invert())
  return { origin, rotation, size: box.getSize(new Vector3()), diameter: span.length() }
}
