/** Text-backed Chinese reading, three-tier masked recitation and dictation self-review. */
import { useEffect, useRef, useState } from 'react'
import { useActiveExercise } from './companion/active-exercise.ts'
import { useRecordingPriority } from './companion/audio-priority.ts'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TutoringAnswer } from '../tutoring/answer.ts'
import { buildPassageRecitationSlots, type RecitationMaskMode, type RecitationSegment } from '../tutoring/recitation.ts'
import { chineseGradeDefaults } from '../chinese-wordbook/grade-band.ts'
import { englishGradeDefaults } from '../vocabulary/grade-band.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import { useTextSpeaker } from './english-speech.ts'
import type { Translate } from './locales.ts'
import { ReadingReview, type CheckReading } from './reading-review.tsx'
import { readRecording } from './recording.ts'
import { diffLearnerText } from './text-diff.ts'
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx'
import css from './learning.module.css'

type Recording = NonNullable<TutoringAnswer['recording']>
const MAX_BYTES = 6 * 1024 * 1024
const MASK_MODES: readonly RecitationMaskMode[] = ['full', 'keywords', 'clue', 'blind']
const MASK_KEYS = { full: 'reciteMaskFull', keywords: 'reciteMaskKeywords', clue: 'reciteMaskClue', blind: 'reciteMaskBlind' } as const

function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

/**
 * Practice confirmed Chinese or English passages without requiring uploaded audio.
 * Supports four deterministic mask levels, optional host TTS read-aloud, local speech self-review and dictation diffing.
 */
export function RecitationPractice({
  sessionId,
  title,
  subject = 'chinese',
  segments,
  requestId,
  contentSha256,
  learnerGrade,
  resumeIndex,
  resumeCompleted,
  resumeMaskMode,
  onResume,
  submit,
  checkReading,
  synthesize,
  onRecordingChange,
  onSubmitted,
  t,
}: {
  sessionId?: string
  title?: string | undefined
  subject?: 'chinese' | 'english' | undefined
  segments: readonly RecitationSegment[]
  requestId: string
  contentSha256: string
  learnerGrade?: string | undefined
  resumeIndex?: number | undefined
  resumeCompleted?: string[] | undefined
  resumeMaskMode?: RecitationMaskMode | undefined
  onResume?(state: { index: number; maskMode: RecitationMaskMode; total: number; completed: string[]; completedCount: number }): void
  submit: SubmitTutoringAnswer
  checkReading?: CheckReading | undefined
  synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  onRecordingChange?(active: boolean): void
  onSubmitted?(): void
  t: Translate
}) {
  const isEnglish = subject === 'english'
  const gradeDefaults = isEnglish ? englishGradeDefaults(learnerGrade) : chineseGradeDefaults(learnerGrade)
  const speech = useTextSpeaker(synthesize)
  const [scope, setScope] = useState<'sentence' | 'whole'>(segments.length > 1 && resumeIndex === undefined ? gradeDefaults.defaultRecitationScope : 'sentence')
  const [index, setIndex] = useState(resumeIndex !== undefined ? Math.min(Math.max(0, resumeIndex), Math.max(0, segments.length - 1)) : 0)
  const [maskMode, setMaskMode] = useState<RecitationMaskMode>(resumeMaskMode ?? (learnerGrade ? gradeDefaults.defaultRecitationMask : 'full'))
  const [peeked, setPeeked] = useState<number[]>([])
  const [ignorePunctuation, setIgnorePunctuation] = useState(true)
  const interacted = useRef(false)
  const hydratedResume = useRef(resumeIndex !== undefined || resumeMaskMode !== undefined || !!resumeCompleted?.length)
  useEffect(() => {
    if (!learnerGrade || resumeMaskMode || resumeIndex !== undefined || interacted.current) return
    setScope(segments.length > 1 ? gradeDefaults.defaultRecitationScope : 'sentence')
    setMaskMode(gradeDefaults.defaultRecitationMask)
  }, [gradeDefaults.band])
  const [completed, setCompleted] = useState<string[]>(() => segments.filter(item => resumeCompleted?.includes(item.id)).map(item => item.id))
  useEffect(() => {
    if (interacted.current || hydratedResume.current) return
    if (resumeIndex === undefined && resumeMaskMode === undefined && !resumeCompleted?.length) return
    hydratedResume.current = true
    if (resumeIndex !== undefined) {
      setScope('sentence')
      setIndex(Math.min(Math.max(0, resumeIndex), Math.max(0, segments.length - 1)))
    }
    if (resumeMaskMode !== undefined) setMaskMode(resumeMaskMode)
    if (resumeCompleted?.length) setCompleted(segments.filter(item => resumeCompleted.includes(item.id)).map(item => item.id))
  }, [resumeIndex, resumeMaskMode, resumeCompleted])
  function remember(position: number, mode: RecitationMaskMode, ids: string[]) {
    onResume?.({ index: position, maskMode: mode, total: segments.length, completed: ids, completedCount: ids.includes('__whole__') ? segments.length : ids.length })
  }
  const [answer, setAnswer] = useState('')
  const [recording, setRecording] = useState<Recording | undefined>(undefined)
  const [previous, setPrevious] = useState<Recording | undefined>(undefined)
  const [recordingVersion, setRecordingVersion] = useState(0)
  const [review, setReview] = useState<TutoringAnswer['readingReview'] | undefined>(undefined)
  const [checking, setChecking] = useState(false)
  const [autoCheck, setAutoCheck] = useState(false)
  const [recordingNow, setRecordingNow] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [asking, setAsking] = useState(false)
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [pendingNext, setPendingNext] = useState<number | undefined>(undefined)

  const recorder = useRef<MediaRecorder | undefined>(undefined)
  const stream = useRef<MediaStream | undefined>(undefined)
  const alive = useRef(true)
  const busy = useRef(false)
  const acquiring = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const request = useRef<{ payload: string; id: string } | undefined>(undefined)

  const segment = segments[index]
  const reference = scope === 'whole' ? segments.map(item => item.text).join('\n') : (segment?.text ?? '')
  const slots = buildPassageRecitationSlots(reference, maskMode, subject)

  function replaceRecording(value: Recording | undefined) {
    speech.stop()
    setChecking(false)
    setPrevious(value ? recording : undefined)
    setRecording(value)
    setReview(undefined)
    setRecordingVersion(version => version + 1)
  }

  function applySentence(next: number) {
    interacted.current = true
    setPendingNext(undefined)
    speech.stop()
    setIndex(next)
    remember(next, maskMode, completed)
    setAnswer('')
    setPeeked([])
    replaceRecording(undefined)
    setSent(false)
    request.current = undefined
  }

  function chooseSentence(next: number) {
    if ((!!answer.trim() || !!recording) && !sent) { setPendingNext(next); return }
    applySentence(next)
  }

  useEffect(() => {
    onRecordingChange?.(recordingNow)
    if (!recordingNow) { setRecordingSeconds(0); return }
    const startedAt = Date.now()
    setRecordingSeconds(0)
    const tick = window.setInterval(() => setRecordingSeconds(Math.min(120, Math.floor((Date.now() - startedAt) / 1000))), 1000)
    return () => { window.clearInterval(tick); onRecordingChange?.(false) }
  }, [recordingNow])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      clearTimeout(timer.current)
      if (recorder.current?.state === 'recording') recorder.current.stop()
      stream.current?.getTracks().forEach(track => track.stop())
      speech.stop()
    }
  }, [])

  async function record() {
    speech.stop()
    if (acquiring.current || busy.current) return
    if (recorder.current?.state === 'recording') { recorder.current.stop(); return }
    acquiring.current = true; setAsking(true); setError('')
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('microphone')
      const input = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) { input.getTracks().forEach(track => track.stop()); return }
      stream.current = input
      const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type))
      const capture = new MediaRecorder(input, mimeType ? { mimeType } : undefined)
      recorder.current = capture
      const chunks: Blob[] = []
      let bytes = 0
      capture.ondataavailable = event => {
        bytes += event.data.size
        if (bytes <= MAX_BYTES) chunks.push(event.data)
        else if (capture.state === 'recording') capture.stop()
      }
      capture.onerror = () => { input.getTracks().forEach(track => track.stop()); if (alive.current) { setRecordingNow(false); setError(t('listeningMicFailed')) } }
      capture.onstop = () => {
        clearTimeout(timer.current)
        input.getTracks().forEach(track => track.stop())
        if (!alive.current) return
        setRecordingNow(false)
        if (bytes > MAX_BYTES) { setError(t('listeningFileFailed')); return }
        void readRecording(new Blob(chunks, { type: capture.mimeType }))
          .then(value => { if (alive.current) { replaceRecording(value); setSent(false) } })
          .catch(() => { if (alive.current) setError(t('listeningFileFailed')) })
      }
      capture.start(1000); setRecordingNow(true); setSent(false)
      timer.current = setTimeout(() => { if (capture.state === 'recording') capture.stop() }, 120000)
    } catch {
      stream.current?.getTracks().forEach(track => track.stop())
      if (alive.current) setError(t('listeningMicFailed'))
    } finally { acquiring.current = false; if (alive.current) setAsking(false) }
  }

  if (!segment) return null
  const exercise = useActiveExercise(sessionId, !sent)
  useRecordingPriority(asking || recordingNow)
  const locked = checking || pending || asking || recordingNow

  return <section data-study-practice="" {...exercise} className={css.card} aria-label={t('recitePractice')}>
    <div className={css.listeningHeader}>
      <strong>{t('listeningProgress').replace('{n}', String(index + 1)).replace('{total}', String(segments.length))}</strong>
      {title && <small>{title}</small>}
      <small>{t('listeningCompleted').replace('{n}', String(completed.length))}</small>
    </div>
    <p className={css.listeningMeta}>{t(isEnglish ? 'reciteEnglishHelp' : 'reciteHelp')}</p>
    {segments.length > 1 && <div className={css.actions + ' ' + css.listeningControls} role="group" aria-label={t('reciteScopeGroup')}>
      <Button size="sm" variant={scope === 'sentence' ? 'primary' : 'outline'} aria-pressed={scope === 'sentence'} onClick={() => { interacted.current = true; setScope('sentence'); setPeeked([]); setSent(false) }}>{t('reciteScopeSentence')}</Button>
      <Button size="sm" variant={scope === 'whole' ? 'primary' : 'outline'} aria-pressed={scope === 'whole'} onClick={() => { interacted.current = true; setScope('whole'); setPeeked([]); setSent(false) }}>{t('reciteScopeWhole')}</Button>
    </div>}
    <div className={css.actions + ' ' + css.listeningControls} role="group" aria-label={t('reciteMaskGroup')}>
      {MASK_MODES.map(mode => <Button key={mode} size="sm" variant={maskMode === mode ? 'primary' : 'outline'} aria-pressed={maskMode === mode} onClick={() => { interacted.current = true; setMaskMode(mode); setPeeked([]); remember(index, mode, completed) }}>{t(MASK_KEYS[mode])}</Button>)}
      {([false, true] as const).map(slow => <Button key={String(slow)} size="sm" variant="outline" aria-pressed={speech.playingKey === (scope === 'whole' ? 'whole' : segment.id) + ':' + slow} onClick={() => void speech.speak((scope === 'whole' ? 'whole' : segment.id) + ':' + slow, reference, { slow, language: isEnglish ? 'en' : 'zh' })}>{t(speech.playingKey === (scope === 'whole' ? 'whole' : segment.id) + ':' + slow ? 'speechStop' : slow ? 'speechSlow' : 'speechRead')}</Button>)}
    </div>
    {scope === 'sentence' && <div className={css.actions + ' ' + css.listeningControls}>
      <Button size="sm" variant="outline" disabled={locked || index === 0} onClick={() => chooseSentence(index - 1)}>{t('listeningPrevious')}</Button>
      <label>{t('listeningSentence')}<select value={index} disabled={locked || (!!answer || !!recording) && !sent} onChange={event => chooseSentence(Number(event.target.value))}>{segments.map((item, number) => <option key={item.id} value={number}>{number + 1}{completed.includes(item.id) ? ' ✓' : ''}</option>)}</select></label>
    </div>}
    {pendingNext !== undefined && <div className={css.switchNotice} role="alert"><p>{t('listeningSwitchWarn')}</p><div className={css.actions}><Button size="sm" variant="outline" onClick={() => applySentence(pendingNext)}>{t('listeningSwitchConfirm')}</Button><Button size="sm" variant="ghost" onClick={() => setPendingNext(undefined)}>{t('listeningSwitchStay')}</Button></div></div>}
    <p aria-label={t('recitePromptText')} style={{ whiteSpace: 'pre-wrap' }}>{slots.map(slot => {
      if (!slot.masked) {
        if (isEnglish && maskMode === 'full' && /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/u.test(slot.char)) {
          return <button key={slot.index} type="button" className={css.word} aria-pressed={speech.playingKey === `slot:${slot.index}`} onClick={() => void speech.speak(`slot:${slot.index}`, slot.char, { language: 'en' })}>{slot.char}</button>
        }
        return <span key={slot.index}>{slot.char}</span>
      }
      const revealed = peeked.includes(slot.index)
      const placeholder = isEnglish ? '_'.repeat(Math.max(2, Math.min(8, slot.char.length))) : '□'
      return revealed
        ? <span key={slot.index} style={{ textDecoration: 'underline dotted' }}>{slot.char}</span>
        : <button key={slot.index} type="button" className={css.word} aria-label={t(isEnglish ? 'reciteEnglishPeekWord' : 'recitePeekChar')} onClick={() => setPeeked(prev => prev.includes(slot.index) ? prev : [...prev, slot.index])}>{placeholder}</button>
    })}</p>
    {maskMode !== 'full' && <small className={css.listeningMeta}>{t(isEnglish ? 'reciteEnglishPeekHint' : 'recitePeekHint').replace('{n}', String(peeked.length))}</small>}
    {speech.error && <p role="alert">{t('speechFailed')}</p>}
    <div className={css.listeningGroup}>
      <h3>{t('reciteStepWrite')}</h3>
      <label className={css.editor}>{t('reciteWriteInput')}<textarea maxLength={8000} disabled={pending} value={answer} onChange={event => { setPendingNext(undefined); setAnswer(event.target.value); setSent(false) }} /></label>
    </div>
    <div className={css.listeningGroup}>
      <h3>{t('reciteStepRead')}</h3>
      <div className={css.actions + ' ' + css.listeningControls}>
        <Button size="sm" variant={recordingNow ? 'primary' : 'outline'} disabled={checking || pending || asking} onClick={() => { void record() }}>{recordingNow && <span className={css.recordingDot} aria-hidden="true" />}{recordingNow ? t('listeningRecordingActive').replace('{time}', formatClock(recordingSeconds)) : t(asking ? 'listeningRequesting' : 'listeningRecord')}</Button>
        <label>{t('listeningUpload')}<input type="file" accept="audio/webm,audio/ogg,audio/mp4,audio/wav,audio/mpeg,.m4a" disabled={locked} onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          setError(''); setAsking(true); setPendingNext(undefined)
          void readRecording(file)
            .then(value => { if (alive.current) { replaceRecording(value); setSent(false) } })
            .catch(() => { if (alive.current) setError(t('listeningFileFailed')) })
            .finally(() => { if (alive.current) setAsking(false) })
        }} /></label>
        {checkReading && <label><input type="checkbox" checked={autoCheck} onChange={event => setAutoCheck(event.target.checked)} />{t('listeningAutoCheck')}</label>}
      </div>
      {recording && <><audio className={css.tutoringAudio} controls src={`data:${recording.mediaType};base64,${recording.data}`} aria-label={t('listeningReplay')} /><Button size="sm" variant="ghost" disabled={locked} onClick={() => { replaceRecording(undefined); setSent(false) }}>{t('listeningDiscard')}</Button></>}
      {previous && <audio className={css.tutoringAudio} controls src={`data:${previous.mediaType};base64,${previous.data}`} aria-label={t('rrPrevious')} />}
      {recording && checkReading && <ReadingReview key={recordingVersion} input={{ source: { kind: 'recitation', requestId, segmentId: scope === 'whole' ? '__whole__' : segment.id, contentSha256 }, answer: '', recording }} check={checkReading} checking={setChecking} auto={autoCheck} confirm={value => { setReview(value); setSent(false) }} disabled={locked || sent} t={t} />}
    </div>
    <p className={css.listeningMeta}>{t(isEnglish ? 'reciteEnglishDisclaimer' : 'reciteDisclaimer')}</p>
    <div className={css.actions}>
      <Button size="sm" variant={sent ? 'outline' : 'primary'} disabled={locked || sent || (!answer.trim() && !recording)} onClick={() => {
        if (busy.current) return
        const peekNote = peeked.length > 0 ? (isEnglish ? `（本次查看提示词 ${peeked.length} 处）` : `（本次查看单字提示 ${peeked.length} 处）`) : ''
        const submittedAnswer = answer.trim() ? `${answer.trim()}${peekNote}` : peekNote
        const input: TutoringAnswer = {
          source: { kind: 'recitation', requestId, segmentId: scope === 'whole' ? '__whole__' : segment.id, contentSha256 },
          answer: submittedAnswer,
          ...(recording ? { recording } : {}),
          ...(review ? { readingReview: review } : {}),
        }
        const payload = JSON.stringify(input)
        if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() }
        busy.current = true; setPending(true); setError('')
        void submit(input, request.current.id)
          .then(() => {
            if (!alive.current) return
            interacted.current = true
            const ids = scope === 'whole'
              ? segments.map(item => item.id)
              : completed.includes(segment.id) ? completed : [...completed, segment.id]
            setSent(true); setCompleted(ids); remember(index, maskMode, ids); onSubmitted?.()
          })
          .catch(reason => { if (alive.current) setError(reason instanceof Error ? reason.message : t('tutoringFailed')) })
          .finally(() => { busy.current = false; if (alive.current) setPending(false) })
      }}>{t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend')}</Button>
      {index < segments.length - 1 && <Button size="sm" variant={sent ? 'primary' : 'outline'} disabled={!sent || locked} onClick={() => chooseSentence(index + 1)}>{t('listeningNext')}</Button>}
    </div>
    {sent && <p role="status">{t('tutoringSaved')}</p>}
    {sent && <section className={css.compare} aria-label={t('listeningCompare')}>
      <h3>{t('reciteCompareTitle')}</h3>
      <p>{t(isEnglish ? 'reciteEnglishDisclaimer' : 'reciteDisclaimer')}</p>
      <div className={css.actions + ' ' + css.listeningControls}><label><input type="checkbox" checked={ignorePunctuation} onChange={event => setIgnorePunctuation(event.target.checked)} />{t('reciteIgnorePunct')}</label></div>
      <label>{t('listeningReference')}<p>{reference}</p></label>
      <label>{t('listeningMyAnswer')}<p>{answer || (recording ? t('recentRecording') : '')}</p></label>
      {answer.trim() && <p className={css.diffText} aria-label={t('listeningCompare')}>{diffLearnerText(reference, answer, { ignorePunctuation }).map((part, number) => part.added ? <ins key={number}>{part.value}</ins> : part.removed ? <del key={number}>{part.value}</del> : <span key={number}>{part.value}</span>)}</p>}
    </section>}
    {error && <p role="alert">{error}</p>}
  </section>
}
