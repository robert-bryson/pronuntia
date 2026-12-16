import type { Port } from './controller.ts'

export function mediaPort(assetUrl: (path: string) => string): Port {
  let current: HTMLAudioElement | undefined
  return {
    start(file, rate, events) {
      const audio = new Audio(assetUrl(file))
      current = audio
      audio.playbackRate = rate
      audio.onplaying = () => events.started()
      audio.onended = () => {
        if (current === audio) current = undefined
        events.ended()
      }
      audio.onerror = () => events.failed('error')
      audio.play().catch(error => {
        events.failed(error?.name === 'NotAllowedError' ? 'blocked' : 'error')
      })
    },
    stop() {
      const audio = current
      if (!audio) return
      current = undefined
      audio.onplaying = audio.onended = audio.onerror = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }
}
