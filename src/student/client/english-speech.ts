import { useEffect, useMemo, useRef, useState } from 'react'
import type { StudentSessionId } from '../types.ts'
import type { TtsRequest, TtsReply } from '../tts/config.ts'

export type SpeakEnglish = (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>
let currentSpeaker: (() => void) | undefined

type State = { playingKey: string | null; error?: string }

/** One cancellable English voice with browser fallback. */
export function createEnglishSpeaker(options: { synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined; onStateChange?(state: State): void }) {
  let controller: AbortController | undefined, audio: HTMLAudioElement | undefined, utterance: SpeechSynthesisUtterance | undefined
  let playingKey: string | null = null
  function stop() {
    if (currentSpeaker === stop) currentSpeaker = undefined
    controller?.abort(); controller = undefined
    if (audio) { audio.onended = null; audio.onerror = null; audio.pause(); audio.removeAttribute('src'); audio = undefined }
    if (utterance) { utterance.onend = null; utterance.onerror = null; window.speechSynthesis?.cancel(); utterance = undefined }
    playingKey = null; options.onStateChange?.({ playingKey })
  }
  function failed() { stop(); options.onStateChange?.({ playingKey: null, error: 'English speech is unavailable. Please try again.' }) }
  async function speak(key: string, text: string, opts?: { slow?: boolean }) {
    const same = key === playingKey
    stop()
    if (same) return
    currentSpeaker?.()
    currentSpeaker = stop
    const task = new AbortController(); controller = task
    playingKey = key; options.onStateChange?.({ playingKey })
    try {
      if (options.synthesize) {
        try {
          const reply = await options.synthesize({ text, language: 'en', rate: opts?.slow ? 0.72 : 1 }, task.signal)
          if (task.signal.aborted) return
          if (reply.mode === 'audio') {
            const player = new Audio('data:' + reply.mediaType + ';base64,' + reply.data); audio = player
            player.onended = () => { if (!task.signal.aborted) stop() }
            await new Promise<void>((resolve, reject) => {
              player.onerror = () => reject(new Error('audio'))
              task.signal.addEventListener('abort', () => resolve(), { once: true })
              void player.play().then(resolve, reject)
            })
            if (!task.signal.aborted) player.onerror = failed
            return
          }
        } catch { if (task.signal.aborted) return }
      }
      if (task.signal.aborted) return
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.onended = null; audio.onerror = null; audio = undefined }
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') throw new Error('speech')
      const speech = new SpeechSynthesisUtterance(text); utterance = speech
      speech.lang = 'en-US'; speech.rate = opts?.slow ? 0.75 : 1
      speech.voice = window.speechSynthesis.getVoices().find(voice => /^en[-_]/iu.test(voice.lang)) ?? null
      speech.onend = () => { if (!task.signal.aborted) stop() }
      speech.onerror = () => { if (!task.signal.aborted) failed() }
      window.speechSynthesis.speak(speech)
    } catch { if (!task.signal.aborted) failed() }
  }
  return { speak, stop, dispose: stop }
}

export function useEnglishSpeaker(synthesize: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined) {
  const callback = useRef(synthesize); callback.current = synthesize
  const [state, setState] = useState<State>({ playingKey: null })
  const speaker = useMemo(() => createEnglishSpeaker({ synthesize: (request, signal) => callback.current ? callback.current(request, signal) : Promise.resolve({ mode: 'browser' }), onStateChange: setState }), [])
  useEffect(() => () => speaker.dispose(), [speaker])
  return { ...speaker, ...state }
}
