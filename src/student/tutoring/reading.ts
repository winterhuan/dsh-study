/** Learner recordings are decoded and transcribed locally without assigning a pronunciation score. */
import { createHash } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { TutoringAnswer } from './answer.ts'
import type { SpeechConfig } from '../knowledge/speech-config.ts'
import { decodeSpeechAudio, localSpeech, speechWave } from '../knowledge/local-speech.ts'
import { transcribe } from '../knowledge/transcribe.ts'

/** Transcribe a bounded learner recording locally; retain original audio in the explicit submission.
 * @param ctx - Native local speech, subprocess and recording owners.
 * @param agent - Authorized learning session.
 * @param recording - Validated browser recording.
 * @param config - Speech configuration; external mode is deliberately not used for learner audio.
 * @param signal - Cancels decoding and transcription.
 * @returns Unreviewed text, never a correctness or pronunciation judgment.
 */
export async function readingText(ctx: Context, agent: Agent, recording: NonNullable<TutoringAnswer['recording']>, config: SpeechConfig, signal: AbortSignal): Promise<string> {
  const localConfig = { ...config, mode: 'local' as const }
  localSpeech(ctx, localConfig)
  const bytes = Buffer.from(recording.data, 'base64')
  if (!bytes.length || bytes.length > 6 * 1024 * 1024) throw new Error('跟读录音须小于 6 MB')
  const pcm = await decodeSpeechAudio(ctx, bytes, { mediaType: recording.mediaType }, config.ffmpegPath, signal, 120)
  const wave = speechWave(pcm)
  const segments = await transcribe(ctx, agent, { id: 'reading', sha256: createHash('sha256').update(wave).digest('hex'), title: '跟读文字自查', filename: 'reading.wav', mediaType: 'audio/wav', duration: pcm.length / 32000 }, wave, '', localConfig, signal, pcm)
  const text = segments.map(segment => segment.text).join(' ').trim()
  if (!text || text.length > 2000) throw new Error('请使用更短的句子录音后再核对')
  return text
}
