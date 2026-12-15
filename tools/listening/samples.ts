import poppy from '../../catalog/entries/48225-eschscholzia-californica.json' with { type: 'json' }
import research from '../../research/sdsu.json' with { type: 'json' }
import { speechText } from '../../src/core/resolve.ts'

const draft = poppy.variants.find(v => v.id === 'poppy-en-us-a')

// The spellings below are experiments for listeners. None is an endorsement.
const experiments: [string, string, string][] = [
  [poppy.name, 'California poppy', draft?.speakAs ?? ''],
  ['Salvia apiana', 'White sage', 'sal vee uh, ah pee ah nuh'],
  ['Quercus agrifolia', 'Coast live oak', 'kwer kus, ag rih foh lee uh'],
  ['Arctostaphylos pungens', 'Pointleaf manzanita', 'ark toh staf ih loss, pun jenz'],
  ['Adenostoma fasciculatum', 'Chamise', 'ad en oh stoh muh, fah sik yoo lay tum'],
  ['Ardea herodias', 'Great blue heron', 'ar dee uh, heh roh dee us'],
  ['Amanita muscaria', 'Fly agaric', 'am uh nye tuh, mus kair ee uh'],
  ['Danaus plexippus', 'Monarch', 'dan ay us, plek sip us'],
  ['Quercus agrifolia var. oxyadenia', 'Variety', 'kwer kus, ag rih foh lee uh, ok see ah dee nee uh'],
  ['Quercus × alvordiana', 'Hybrid', 'kwer kus cross, al vor dee ah nuh']
]

export const samples = experiments.map(([name, common, proposed]) => {
  const sources = name === poppy.name && draft ? draft.references :
    research.pages.filter(url => url.endsWith('/' + name.replaceAll(' ', '_') + '/'))
  return {
    name, common, proposed, sources,
    spelling: speechText(name.replace(' var. ', ' ')),
    convention: name === poppy.name && draft ? draft.convention : 'US English',
    guide: name === poppy.name && draft ? draft.hint : ''
  }
})
