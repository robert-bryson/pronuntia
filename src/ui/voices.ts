import { voiceId, voiceLabel, type VoiceList } from '../audio/speech.ts'
import { element } from './controls.ts'

export function renderVoices(select: HTMLSelectElement, voices: VoiceList, preferred: string) {
  const automatic = voices.automatic ? 'Automatic · ' + voiceLabel(voices.automatic) : 'Automatic'
  const options: [string, string][] = [['', automatic]]
  for (const voice of voices.local) options.push([voiceId(voice), voiceLabel(voice)])
  // Preserve focus and an open native menu when the list has not changed.
  if (select.length !== options.length || options.some(([id, text], i) =>
    select.options[i]?.value !== id || select.options[i]?.textContent !== text)) {
    select.replaceChildren(...options.map(([id, text]) => {
      const option = element('option', text)
      option.value = id
      return option
    }))
  }
  select.value = voices.missing ? '' : preferred
  select.disabled = !voices.local.length
}
