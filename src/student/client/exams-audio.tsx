/** Demonstration playback never submits learner evidence. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import type { ExamQuestion, StudentSessionId } from '../types.ts'
import { knowledgeAddress, type KnowledgeResource } from './resource.ts'
import type { ExamTranslate } from './exams-copy.ts'
import css from './exams.module.css'
import { useEnglishSpeaker, type SpeakEnglish } from './english-speech.ts'

export function ExamQuestionAudio({ audio, sessionId, useResource, t }: {
  audio: NonNullable<ExamQuestion['audio']>; sessionId: StudentSessionId;
  useResource(address: string): ResourceSnapshot<KnowledgeResource>; t: ExamTranslate;
}) {
  const [opened, setOpened] = useState(false), [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false), [rate, setRate] = useState(1)
  const player = useRef<HTMLAudioElement>(null), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const resource = useResource(opened ? knowledgeAddress(sessionId, { kind: 'audio', bookId: audio.bookId, audioId: audio.audioId, sha256: audio.sha256 }, 0) : '')
  const src = resource.value?.kind === 'audio' ? 'data:' + resource.value.mediaType + ';base64,' + resource.value.data : undefined
  const start = audio.segmentStart ?? 0, end = audio.segmentEnd
  function clearTimer() { clearTimeout(timer.current); timer.current = undefined }
  function scheduleStop(element: HTMLAudioElement) {
    clearTimer()
    if (element.paused || end === undefined) return
    timer.current = setTimeout(() => { element.pause(); element.currentTime = start; setPlaying(false) }, Math.max(0, (end - element.currentTime) / element.playbackRate * 1000))
  }
  useEffect(() => {
    const element = player.current
    return () => { clearTimer(); if (element) { element.pause(); element.removeAttribute('src'); element.load() } }
  }, [src, audio.audioId, audio.sha256, start, end])
  async function play(restart = false) {
    if (!opened) { setOpened(true); return }
    const element = player.current
    if (!element || !src) return
    setFailed(false)
    if (restart || element.currentTime < start || end !== undefined && element.currentTime >= end) element.currentTime = start
    element.playbackRate = rate
    try { await element.play(); setPlaying(true); scheduleStop(element) } catch { setFailed(true); setPlaying(false) }
  }
  return <section className={css.stack} aria-label={t('listeningMaterial') + ': ' + audio.title}>
    <small>{t('listeningMaterial')}: {audio.title}</small>
    <audio key={String(src) + ':' + start + ':' + end} ref={player} src={src} preload="metadata" aria-label={audio.title}
      onLoadedMetadata={event => { const element = event.currentTarget; if (start >= element.duration || end !== undefined && end > element.duration) { setFailed(true); return }; element.currentTime = start; void play() }}
      onPlay={event => { setPlaying(true); scheduleStop(event.currentTarget) }}
      onPause={() => { clearTimer(); setPlaying(false) }} onEnded={() => { clearTimer(); setPlaying(false) }}
      onError={() => { clearTimer(); setFailed(true); setPlaying(false) }}
      onTimeUpdate={event => { const element = event.currentTarget; if (end !== undefined && element.currentTime >= end) { element.pause(); element.currentTime = start; setPlaying(false); clearTimer() } }} />
    <div className={css.actions}>
      <Button type="button" size="sm" variant="outline" disabled={opened && !src} onClick={() => { if (playing) player.current?.pause(); else void play() }}>{t(playing ? 'listeningPause' : 'listeningPlay')}</Button>
      <Button type="button" size="sm" variant="ghost" disabled={!src} onClick={() => void play(true)}>{t('listeningReplay')}</Button>
      <label>{t('listeningSpeed')}<select value={rate} onChange={event => { const speed = Number(event.target.value); setRate(speed); if (player.current) { player.current.playbackRate = speed; scheduleStop(player.current) } }}><option value={0.75}>0.75×</option><option value={1}>1.0×</option></select></label>
    </div>
    {(failed || opened && resource.status === 'failed') && <p role="alert">{t('listeningLoadFailed')}</p>}
  </section>
}

/** Hidden prompt text never enters rendered student labels or markup. */
export function ExamListeningPrompt({ question, bookId, sessionId, useResource, synthesizeSpeech, parent = false, t }: {
  question: ExamQuestion; bookId: string; sessionId: StudentSessionId;
  useResource(address: string): ResourceSnapshot<KnowledgeResource>; synthesizeSpeech?: SpeakEnglish | undefined;
  parent?: boolean; t: ExamTranslate;
}) {
  const prompt = question.audioPrompt
  const speech = useEnglishSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined)
  if (!prompt) return question.audio ? <ExamQuestionAudio audio={question.audio} sessionId={sessionId} useResource={useResource} t={t} /> : null
  return <section className={css.stack} aria-label={t('listeningMaterial')}>
    {prompt.kind === 'tts' && <div className={css.actions}>{([false, true] as const).map(slow => <Button key={String(slow)} type="button" size="sm" variant="outline" onClick={() => void speech.speak(question.id + slow, prompt.text ?? '', { slow })}>{t(slow ? 'listeningSlow' : 'listeningPlay')}</Button>)}{speech.error && <p role="alert">{t('listeningLoadFailed')}</p>}</div>}
    {prompt.kind === 'recording' && prompt.audioId && prompt.sha256 && <ExamQuestionAudio key={JSON.stringify(prompt)} audio={{ bookId, audioId: prompt.audioId, sha256: prompt.sha256, title: t('listeningMaterial'), segmentStart: prompt.startSeconds, segmentEnd: prompt.endSeconds }} sessionId={sessionId} useResource={useResource} t={t} />}
    {(parent || prompt.showText) && prompt.text && <p>{prompt.text}</p>}
  </section>
}
