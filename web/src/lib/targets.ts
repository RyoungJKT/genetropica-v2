export const targetGroups = [
  { disease: 'Dengue', ids: ['DENV_NS3', 'DENV_NS5', 'DENV_E'] },
  { disease: 'Chikungunya', ids: ['CHIKV_nsP2', 'CHIKV_nsP1'] },
  { disease: 'Leptospirosis', ids: ['LEPTO_LipL32'] },
]
export const order = targetGroups.flatMap(({ ids }) => ids)
export const shortName: Record<string, string> = {
  DENV_NS3: 'NS3',
  DENV_NS5: 'NS5',
  DENV_E: 'E',
  CHIKV_nsP2: 'nsP2',
  CHIKV_nsP1: 'nsP1',
  LEPTO_LipL32: 'LipL32',
}
export function initialTarget() {
  const id = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('target')
  return id && order.includes(id) ? id : 'DENV_NS3'
}
