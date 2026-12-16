import { speechText } from './resolve.ts'

// Only public names belong here. Proposed readings stay in tools/listening.
export const sampleNames = [
  'Eschscholzia californica',
  'Salvia apiana',
  'Quercus agrifolia',
  'Arctostaphylos pungens',
  'Adenostoma fasciculatum',
  'Ardea herodias',
  'Amanita muscaria',
  'Danaus plexippus',
  'Quercus agrifolia var. oxyadenia',
  'Quercus × alvordiana'
] as const

export function sampleText(name: string) {
  return speechText(name.replace(' var. ', ' '))
}
