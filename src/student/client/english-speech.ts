import { useEffect, useMemo, useRef, useState } from 'react'
import type { StudentSessionId } from '../types.ts'
import type { TtsRequest, TtsReply } from '../tts/config.ts'
import { hasChineseText } from './text-diff.ts'
import { setStudyAudio } from './companion/companion-bus.ts'

/** Cancellable TTS callback scoped to a student session. */
export type SpeakEnglish = (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>
/** Bilingual TTS callback alias shared by Chinese and English readers. */
export type SpeakText = SpeakEnglish
let currentSpeaker: (() => void) | undefined

type State = { playingKey: string | null; error?: string }

function resolveLanguage(text: string, requested?: 'zh' | 'en' | 'auto'): 'zh' | 'en' {
  if (requested === 'zh' || requested === 'en') return requested
  return hasChineseText(text) ? 'zh' : 'en'
}

/** One cancellable Chinese/English voice with browser fallback and cross-control interruption. */
export function createEnglishSpeaker(options: { synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined; onStateChange?(state: State): void }) {
  let controller: AbortController | undefined, audio: HTMLAudioElement | undefined, utterance: SpeechSynthesisUtterance | undefined
  let playingKey: string | null = null
  function stop() {
    setStudyAudio(stop, false)
    if (currentSpeaker === stop) currentSpeaker = undefined
    controller?.abort(); controller = undefined
    if (audio) { audio.onended = null; audio.onerror = null; audio.pause(); audio.removeAttribute('src'); audio = undefined }
    if (utterance) { utterance.onend = null; utterance.onerror = null; window.speechSynthesis?.cancel(); utterance = undefined }
    playingKey = null; options.onStateChange?.({ playingKey })
  }
  function failed() { stop(); options.onStateChange?.({ playingKey: null, error: 'Speech is unavailable. Please try again.' }) }
  async function speak(key: string, text: string, opts?: { slow?: boolean; language?: 'zh' | 'en' | 'auto'; waitForEnd?: boolean }) {
    const same = key === playingKey
    stop()
    if (same) return
    currentSpeaker?.()
    currentSpeaker = stop
    setStudyAudio(stop, true)
    const task = new AbortController(); controller = task
    const language = resolveLanguage(text, opts?.language)
    const waitEnd = opts?.waitForEnd === true
    playingKey = key; options.onStateChange?.({ playingKey })
    try {
      if (options.synthesize) {
        try {
          const reply = await options.synthesize({ text, language, rate: opts?.slow ? 0.72 : 1 }, task.signal)
          if (task.signal.aborted) return
          if (reply.mode === 'audio') {
            const player = new Audio('data:' + reply.mediaType + ';base64,' + reply.data); audio = player
            if (waitEnd) {
              await new Promise<void>((resolve, reject) => {
                player.onended = () => { if (!task.signal.aborted) stop(); resolve() }
                player.onerror = () => reject(new Error('audio'))
                task.signal.addEventListener('abort', () => resolve(), { once: true })
                void player.play().catch(reject)
              })
            } else {
              player.onended = () => { if (!task.signal.aborted) stop() }
              await new Promise<void>((resolve, reject) => {
                player.onerror = () => reject(new Error('audio'))
                task.signal.addEventListener('abort', () => resolve(), { once: true })
                void player.play().then(resolve, reject)
              })
              if (!task.signal.aborted) player.onerror = failed
            }
            return
          }
        } catch { if (task.signal.aborted) return }
      }
      if (task.signal.aborted) return
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.onended = null; audio.onerror = null; audio = undefined }
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') throw new Error('speech')
      const speech = new SpeechSynthesisUtterance(text); utterance = speech
      speech.lang = language === 'zh' ? 'zh-CN' : 'en-US'; speech.rate = opts?.slow ? 0.75 : 1
      const voicePattern = language === 'zh' ? /^zh[-_]/iu : /^en[-_]/iu
      speech.voice = window.speechSynthesis.getVoices().find(voice => voicePattern.test(voice.lang)) ?? null
      if (waitEnd) {
        await new Promise<void>((resolve) => {
          speech.onend = () => { if (!task.signal.aborted) stop(); resolve() }
          speech.onerror = () => { if (!task.signal.aborted) failed(); resolve() }
          task.signal.addEventListener('abort', () => resolve(), { once: true })
          window.speechSynthesis.speak(speech)
        })
      } else {
        speech.onend = () => { if (!task.signal.aborted) stop() }
        speech.onerror = () => { if (!task.signal.aborted) failed() }
        window.speechSynthesis.speak(speech)
      }
    } catch { if (!task.signal.aborted) failed() }
  }
  return { speak, stop, dispose: stop }
}

/** Alias for creating a shared Chinese/English read-aloud speaker. */
export const createTextSpeaker = createEnglishSpeaker

/** React hook binding a cancellable Chinese/English speaker to component lifetime. */
export function useEnglishSpeaker(synthesize: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined) {
  const callback = useRef(synthesize); callback.current = synthesize
  const [state, setState] = useState<State>({ playingKey: null })
  const speaker = useMemo(() => createEnglishSpeaker({ synthesize: (request, signal) => callback.current ? callback.current(request, signal) : Promise.resolve({ mode: 'browser' }), onStateChange: setState }), [])
  useEffect(() => () => speaker.dispose(), [speaker])
  return { ...speaker, ...state }
}

/** Alias for using the shared Chinese/English read-aloud hook. */
export const useTextSpeaker = useEnglishSpeaker
