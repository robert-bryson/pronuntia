import { voiceId, voiceLabel, type VoiceList } from '../audio/speech.ts'
import { element } from './controls.ts'

export function renderVoices(select: HTMLSelectElement, voices: VoiceList, preferred: string) {
  const counts = new Map<string, number>()
  for (const voice of voices.choices) {
    const name = voiceLabel(voice)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  function optionLabel(voice: SpeechSynthesisVoice) {
    const name = voiceLabel(voice)
    return counts.get(name)! > 1 && voice.voiceURI ? name + ' · ' + voice.voiceURI : name
  }
  const automatic = voices.automatic ? 'Automatic · ' + optionLabel(voices.automatic) : 'Automatic'
  const options: [string, string][] = [['', automatic]]
  for (const voice of voices.choices) options.push([voiceId(voice), optionLabel(voice)])
  // Preserve focus and an open native menu when the list has not changed.
  if (select.length !== options.length || options.some(([id, text], i) =>
    select.options[i]?.value !== id || select.options[i]?.textContent !== text)) {
    select.replaceChildren(...options.map(([id, text]) => {
      const option = element('option', text)
      option.value = id
      return option
    }))
  }
  if (voices.missing && voices.engine === 'remote') select.selectedIndex = -1
  else select.value = voices.missing ? '' : preferred
  select.disabled = !voices.choices.length
}
