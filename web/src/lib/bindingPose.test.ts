import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { framing, readLigand, readPocket, residueKey, traces } from './bindingPose'
import type { BindingData, BindingIndex } from '../data/types'
import { ELEMENTS } from '../three/binding/molecules'

const asset = (name: string) => readFileSync(new URL('../../public/' + name, import.meta.url), 'utf8')
const index: BindingIndex = JSON.parse(asset('data/binding/index.json'))
const sample = asset('data/binding/DENV_NS3__abacavir.mol')
const pocket = readPocket(asset('structures/DENV_NS3.pdb'))

describe('Binding viewer', () => {
  it('reads exact file coordinates and explicit bond order, including the leading blank title', () => {
    const ligand = readLigand(sample.replace(/\r?\n/g, '\r\n'))
    expect(ligand.atoms[0].p.toArray()).toEqual([-8.181, -7.485, 13.019])
    expect(ligand.bonds).toHaveLength(42)
    expect(ligand.bonds[4]).toEqual({ a: 4, b: 5, order: 2 })
    expect(pocket[0].atoms.get('CA')?.p.toArray()).toEqual([-17.168, -3.093, 3.624])
  })

  it('identifies residues using the chain, full number and name', () => {
    const c = { res: 'Gly', num: 55, chain: 'A' }
    expect(pocket[0].id).toBe(residueKey(c))
    expect(residueKey({ ...c, chain: 'B' })).not.toBe(pocket[0].id)
    expect(residueKey({ ...c, num: '55A' })).not.toBe(pocket[0].id)
    expect(residueKey({ ...c, res: 'Cys' })).not.toBe(pocket[0].id)
  })

  it('breaks the trace at a missing residue or a chain boundary', () => {
    expect(traces(pocket.slice(0, 2))).toEqual([])
    const linked = pocket.findIndex((r, i) => i > 0 && traces([pocket[i - 1], r]).length)
    expect(linked).toBeGreaterThan(0)
    expect(traces([pocket[linked - 1], { ...pocket[linked], chain: 'B' }])).toEqual([])
  })

  it('rejects HTML error pages, truncated files and broken bonds', () => {
    expect(() => readLigand('<html/>')).toThrow()
    expect(() => readPocket('<html/>')).toThrow()
    expect(() => readLigand(sample.slice(0, -50))).toThrow()
    expect(() => readLigand(sample.replace('  1  2  1  0', '999  2  1  0'))).toThrow()
  })

  for (const [id, drugs] of Object.entries(index)) {
    it('displays every exported ' + id + ' pose in the shared coordinate frame', () => {
      const protein = readPocket(asset('structures/' + id + '.pdb'))
      const residues = new Set(protein.map(r => r.id))
      expect(traces(protein).length).toBeGreaterThan(0)
      expect(protein.every(r => [...r.atoms.values()].every(a => ['C', 'N', 'O', 'S'].includes(a.element)))).toBe(true)
      for (const name of drugs) {
        const base = 'data/binding/' + id + '__' + name
        const { contacts }: BindingData = JSON.parse(asset(base + '.json'))
        expect(contacts.every(c => residues.has(residueKey(c))), base).toBe(true)
        const mol = asset(base + '.mol'), drug = readLigand(mol)
        expect(drug.atoms.every(a => ELEMENTS[a.element]), base).toBe(true)
        expect(drug.atoms.length).toBe(Number(mol.split('\n')[3].slice(0, 3)))
        const original = drug.atoms[0].p.clone()
        const { rotation, origin, size } = framing(drug, protein)
        expect(rotation.length(), base).toBeCloseTo(1, 7)
        expect(size.x, base).toBeGreaterThan(0)
        expect(drug.atoms[0].p.equals(original)).toBe(true)
        const view = (p: typeof original) => p.clone().sub(origin).applyQuaternion(rotation)
        const atom = protein[0].atoms.values().next().value!.p
        expect(view(atom).distanceTo(view(original)), base).toBeCloseTo(atom.distanceTo(original), 7)
      }
    })
  }
})
