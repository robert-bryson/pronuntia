import research from '../../research/sdsu.json' with { type: 'json' }
import { sampleNames, sampleText } from '../../src/core/samples.ts'
import type { TaxonRecord } from '../../src/core/resolve.ts'

const poppy = sampleNames[0]
const monarchGuide = 'https://dam.assets.ohio.gov/image/upload/ohiodnr.gov/documents/wildlife/backyard-wildlife/Butterflies%20and%20skippers%20of%20Ohio%20Field%20Guide%20pub204.pdf#page=2'

function references(name: string) {
  if (name === 'Danaus plexippus') return [monarchGuide]
  // The SDSU page for coast live oak also covers both of its varieties.
  const page = name === 'Quercus agrifolia var. oxyadenia' ? 'Quercus agrifolia' : name
  return research.pages.filter(url => url.endsWith('/' + page.replaceAll(' ', '_') + '/'))
}

// The spellings below are experiments for listeners. None is an endorsement.
const experiments: Record<typeof sampleNames[number], [string, string]> = {
  'Eschscholzia californica': ['California poppy', ''],
  'Salvia apiana': ['White sage', 'sal vee uh, ah pee ah nuh'],
  'Quercus agrifolia': ['Coast live oak', 'kwer kus, ag rih foh lee uh'],
  'Arctostaphylos pungens': ['Pointleaf manzanita', 'ark toh staf ih loss, pun jenz'],
  'Adenostoma fasciculatum': ['Chamise', 'ad en oh stoh muh, fah sik yoo lay tum'],
  'Ardea herodias': ['Great blue heron', 'ar dee uh, heh roh dee us'],
  'Amanita muscaria': ['Fly agaric', 'am uh nye tuh, mus kair ee uh'],
  'Danaus plexippus': ['Monarch', 'dan ay us, plek sip us'],
  'Quercus agrifolia var. oxyadenia': ['Variety', 'kwer kus, ag rih foh lee uh, ok see ah dee nee uh'],
  'Quercus × alvordiana': ['Hybrid', 'kwer kus cross, al vor dee ah nuh']
}

export function listeningSamples(records: Pick<TaxonRecord, 'taxonId' | 'name' | 'variants'>[]) {
  const variants = records.find(r => r.taxonId === 48225 && r.name === poppy)?.variants
  const reading = variants?.find(v => v.id === 'poppy-en-us-a') ??
    variants?.find(v => v.locale === 'en-US' && v.primary)
  return sampleNames.map(name => {
    const [common, proposed] = experiments[name]
    const entry = name === poppy ? reading : undefined
    return {
      name, common, proposed: entry?.speakAs ?? proposed,
      sources: entry?.references ?? references(name),
      spelling: sampleText(name),
      convention: entry?.convention ?? 'US English',
      guide: entry?.hint,
      comparison: name === poppy ? 'NC State · es-SHOLT-zee-ah kal-ih-FOR-nik-ah' : undefined
    }
  })
}
