/** Unified companion speech playback: Host TTS + Web Audio RMS lip-sync with automatic browser SpeechSynthesis fallback. */
import type { TtsReply, TtsRequest } from '../../tts/config.ts'

const MAX_SPOKEN_CHARS = 360

/** Active speech engine reported to the companion UI for transparency. */
export type SpeechEngineKind = 'host' | 'browser'

/** Strip markdown, code blocks and URLs so the companion speaks natural guidance sentences.
 * @param raw - Raw reply or prompt text.
 * @returns Concise spoken text bounded for comfortable listening.
 */
export function cleanForCompanionSpeech(raw: string): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/gu, ' ')
    .replace(/`([^`]+)`/gu, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
    .replace(/https?:\/\/\S+/gu, ' ')
    .replace(/<[^>]+>/gu, ' ')
    .replace(/^#{1,6}\s+/gmu, '')
    .replace(/[*_~>]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
  if (cleaned.length <= MAX_SPOKEN_CHARS) return cleaned
  const slice = cleaned.slice(0, MAX_SPOKEN_CHARS)
  const stop = Math.max(slice.lastIndexOf('。'), slice.lastIndexOf('！'), slice.lastIndexOf('？'), slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '))
  return (stop > 40 ? slice.slice(0, stop + 1) : slice).trim()
}

/** Detect Chinese vs English dominant script for automatic voice selection. */
export function detectCompanionLanguage(text: string): 'zh' | 'en' {
  const cjk = (text.match(/[一-鿿]/gu) ?? []).length
  const latin = (text.match(/[A-Za-z]/gu) ?? []).length
  return cjk >= latin || cjk >= 4 ? 'zh' : 'en'
}

/** Callbacks and optional host TTS synthesizer for {@link createCompanionSpeechPlayer}. */
export interface CompanionSpeechOptions {
  synthesize?: (request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>
  onMouth(open: number): void
  onPlaying(playing: boolean): void
  onEngine?(engine: SpeechEngineKind): void
  onError?(message: string): void
}

/** Cancellable speech playback controller returned by {@link createCompanionSpeechPlayer}. */
export interface CompanionSpeechPlayer {
  play(text: string, rate: number): Promise<void>
  stop(): void
  dispose(): void
}

/** Create a cancellable speech player with real-time RMS lip-sync for Host audio and boundary beats for browser TTS.
 * @param options - Host TTS callback and reactive UI listeners.
 * @returns Controller exposing play, stop and dispose.
 */
export function createCompanionSpeechPlayer(options: CompanionSpeechOptions): CompanionSpeechPlayer {
  let controller: AbortController | undefined
  let audio: HTMLAudioElement | undefined
  let audioCtx: AudioContext | undefined
  let rafId = 0
  let beatTimer: ReturnType<typeof setInterval> | undefined
  let disposed = false
  let generation = 0
  let utteranceOwner: SpeechSynthesisUtterance | undefined

  const isStale = (token: number, signal?: AbortSignal): boolean =>
    disposed || token !== generation || Boolean(signal?.aborted)

  const closeAudioCtx = (): void => {
    if (!audioCtx) return
    void audioCtx.close().catch(() => {})
    audioCtx = undefined
  }

  function stopAnim(): void {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0 }
    if (beatTimer !== undefined) { clearInterval(beatTimer); beatTimer = undefined }
    options.onMouth(0)
  }

  function finishPlayback(token: number, cleanup?: () => void): void {
    if (token !== generation) return
    stopAnim()
    cleanup?.()
    options.onPlaying(false)
  }

  function stopInternal(): void {
    generation += 1
    controller?.abort()
    controller = undefined
    if (audio) {
      audio.onended = null
      audio.onerror = null
      audio.pause()
      audio.src = ''
      audio = undefined
    }
    closeAudioCtx()
    if (utteranceOwner) {
      utteranceOwner = undefined
      try { window.speechSynthesis.cancel() } catch {}
    }
    stopAnim()
    options.onPlaying(false)
  }

  function startFallbackBeat(token: number): void {
    let phase = 0
    beatTimer = setInterval(() => {
      if (isStale(token)) return
      phase += 1
      options.onMouth(0.25 + 0.55 * Math.abs(Math.sin(phase * 0.9)))
    }, 95)
  }

  function playHostAudio(mediaType: string, base64: string, rate: number, token: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (isStale(token)) { resolve(); return }
      if (typeof Audio === 'undefined') { reject(new Error('Audio unavailable')); return }
      const element = new Audio(`data:${mediaType};base64,${base64}`)
      element.playbackRate = rate
      audio = element
      options.onEngine?.('host')
      options.onPlaying(true)

      const Ctx = typeof window !== 'undefined' && typeof window.AudioContext === 'function' ? window.AudioContext : undefined
      if (Ctx) {
        try {
          const ctx = new Ctx()
          audioCtx = ctx
          const source = ctx.createMediaElementSource(element)
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 256
          source.connect(analyser)
          analyser.connect(ctx.destination)
          const samples = new Uint8Array(analyser.fftSize)
          let smoothed = 0
          const step = () => {
            if (isStale(token)) return
            analyser.getByteTimeDomainData(samples)
            let sum = 0
            for (let i = 0; i < samples.length; i++) {
              const centered = (samples[i]! - 128) / 128
              sum += centered * centered
            }
            const rms = Math.sqrt(sum / samples.length)
            smoothed = smoothed * 0.45 + Math.min(1, Math.max(0, (rms - 0.015) * 6.5)) * 0.55
            options.onMouth(smoothed)
            rafId = requestAnimationFrame(step)
          }
          rafId = requestAnimationFrame(step)
        } catch {
          startFallbackBeat(token)
        }
      } else {
        startFallbackBeat(token)
      }

      const cleanupHost = () => {
        if (audio === element) audio = undefined
        closeAudioCtx()
      }
      element.onended = () => { finishPlayback(token, cleanupHost); resolve() }
      element.onerror = () => { finishPlayback(token, cleanupHost); reject(new Error('Audio playback failed')) }
      controller?.signal.addEventListener('abort', () => resolve(), { once: true })
      void element.play().catch(error => { finishPlayback(token, cleanupHost); reject(error) })
    })
  }

  function playBrowserSpeech(text: string, language: 'zh' | 'en', rate: number, token: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (isStale(token)) { resolve(); return }
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        reject(new Error('Browser speech unavailable'))
        return
      }
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = language === 'en' ? 'en-US' : 'zh-CN'
      utterance.rate = rate
      const prefix = language === 'en' ? 'en' : 'zh'
      const matched = (window.speechSynthesis.getVoices?.() ?? []).find(item => item.lang.toLowerCase().startsWith(prefix))
      if (matched) utterance.voice = matched

      options.onEngine?.('browser')
      options.onPlaying(true)
      startFallbackBeat(token)

      const releaseOwner = () => { if (utteranceOwner === utterance) utteranceOwner = undefined }
      utterance.onboundary = () => { if (!isStale(token)) options.onMouth(0.85) }
      utterance.onend = () => { releaseOwner(); finishPlayback(token); resolve() }
      utterance.onerror = () => { releaseOwner(); finishPlayback(token); reject(new Error('Browser speech failed')) }
      controller?.signal.addEventListener('abort', () => resolve(), { once: true })
      utteranceOwner = utterance
      window.speechSynthesis.speak(utterance)
    })
  }

  return {
    async play(raw: string, rate: number): Promise<void> {
      stopInternal()
      if (disposed) return
      const text = cleanForCompanionSpeech(raw)
      if (!text) return
      const language = detectCompanionLanguage(text)
      const token = generation
      const task = new AbortController()
      controller = task

      if (options.synthesize) {
        try {
          const reply = await options.synthesize({ text, language, rate }, task.signal)
          if (isStale(token, task.signal)) return
          if (reply.mode === 'audio') {
            await playHostAudio(reply.mediaType, reply.data, rate, token)
            return
          }
        } catch {
          if (isStale(token, task.signal)) return
        }
      }
      if (isStale(token, task.signal)) return
      try {
        await playBrowserSpeech(text, language, rate, token)
      } catch (reason) {
        if (isStale(token)) return
        utteranceOwner = undefined
        finishPlayback(token)
        options.onError?.(reason instanceof Error ? reason.message : 'Speech unavailable')
      }
    },
    stop(): void { stopInternal() },
    dispose(): void { disposed = true; stopInternal() },
  }
}
