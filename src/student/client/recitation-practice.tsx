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
import type { CheckReading } from './reading-review.tsx'
import { useAudioRecorder } from './use-audio-recorder.ts'
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx'
import { MaskModeGroup, PracticeCompareSection, UnsavedSwitchNotice, VoiceCapturePanel } from './voice-capture-panel.tsx'
import css from './learning.module.css'

type Recording = NonNullable<TutoringAnswer['recording']>

/**
 * Practice confirmed Chinese or English passages without requiring uploaded audio.
 * Supports four deterministic mask levels, optional host TTS read-aloud, local speech self-review and dictation diffing.
 */
export function RecitationPractice({ sessionId, title, subject = 'chinese', segments, requestId, contentSha256, learnerGrade, resumeIndex, resumeCompleted, resumeMaskMode, onResume, submit, checkReading, synthesize, onRecordingChange, onSubmitted, t }: {
  sessionId?: string; title?: string | undefined; subject?: 'chinese' | 'english' | undefined; segments: readonly RecitationSegment[]
  requestId: string; contentSha256: string; learnerGrade?: string | undefined; resumeIndex?: number | undefined; resumeCompleted?: string[] | undefined; resumeMaskMode?: RecitationMaskMode | undefined
  onResume?(state: { index: number; maskMode: RecitationMaskMode; total: number; completed: string[]; completedCount: number }): void
  submit: SubmitTutoringAnswer; checkReading?: CheckReading | undefined; synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  onRecordingChange?(active: boolean): void; onSubmitted?(): void; t: Translate
}) {
  const isEnglish = subject === 'english'
  const gradeDefaults = isEnglish ? englishGradeDefaults(learnerGrade) : chineseGradeDefaults(learnerGrade)
  const speech = useTextSpeaker(synthesize)
  const [scope, setScope] = useState<'sentence' | 'whole'>(segments.length > 1 && resumeIndex === undefined ? gradeDefaults.defaultRecitationScope : 'sentence')
  const [index, setIndex] = useState(resumeIndex !== undefined ? Math.min(Math.max(0, resumeIndex), Math.max(0, segments.length - 1)) : 0)
  const [maskMode, setMaskMode] = useState<RecitationMaskMode>(resumeMaskMode ?? (learnerGrade ? gradeDefaults.defaultRecitationMask : 'full'))
  const [peeked, setPeeked] = useState<number[]>([]), [ignorePunctuation, setIgnorePunctuation] = useState(true)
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
    if (resumeIndex !== undefined) { setScope('sentence'); setIndex(Math.min(Math.max(0, resumeIndex), Math.max(0, segments.length - 1))) }
    if (resumeMaskMode !== undefined) setMaskMode(resumeMaskMode)
    if (resumeCompleted?.length) setCompleted(segments.filter(item => resumeCompleted.includes(item.id)).map(item => item.id))
  }, [resumeIndex, resumeMaskMode, resumeCompleted])
  const remember = (position: number, mode: RecitationMaskMode, ids: string[]) => onResume?.({ index: position, maskMode: mode, total: segments.length, completed: ids, completedCount: ids.includes('__whole__') ? segments.length : ids.length })

  const [answer, setAnswer] = useState(''), [recording, setRecording] = useState<Recording | undefined>(undefined), [previous, setPrevious] = useState<Recording | undefined>(undefined)
  const [recordingVersion, setRecordingVersion] = useState(0), [review, setReview] = useState<TutoringAnswer['readingReview'] | undefined>(undefined)
  const [checking, setChecking] = useState(false), [autoCheck, setAutoCheck] = useState(false)
  const [pending, setPending] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState(''), [pendingNext, setPendingNext] = useState<number | undefined>(undefined)
  const busy = useRef(false), request = useRef<{ payload: string; id: string } | undefined>(undefined)
  const { recordingNow, recordingSeconds, asking, setAsking, alive, toggleRecord: record } = useAudioRecorder({
    isBlocked: () => busy.current,
    onBeforeStart: () => { speech.stop(); setError('') },
    onStarted: () => setSent(false),
    onCaptured: value => { replaceRecording(value); setSent(false) },
    onError: kind => setError(t(kind === 'mic' ? 'listeningMicFailed' : 'listeningFileFailed')),
    onRecordingChange,
  })
  const segment = segments[index]
  const reference = scope === 'whole' ? segments.map(item => item.text).join('\n') : (segment?.text ?? '')
  const slots = buildPassageRecitationSlots(reference, maskMode, subject)

  function replaceRecording(value: Recording | undefined) {
    speech.stop(); setChecking(false); setPrevious(value ? recording : undefined); setRecording(value); setReview(undefined); setRecordingVersion(v => v + 1)
  }
  function applySentence(next: number) {
    interacted.current = true; setPendingNext(undefined); speech.stop(); setIndex(next); remember(next, maskMode, completed)
    setAnswer(''); setPeeked([]); replaceRecording(undefined); setSent(false); request.current = undefined
  }
  function chooseSentence(next: number) {
    if ((!!answer.trim() || !!recording) && !sent) { setPendingNext(next); return }
    applySentence(next)
  }
  useEffect(() => () => { speech.stop() }, [])
  if (!segment) return null
  const exercise = useActiveExercise(sessionId, !sent)
  useRecordingPriority(asking || recordingNow)
  const locked = checking || pending || asking || recordingNow
  const speechPrefix = scope === 'whole' ? 'whole' : segment.id

  return <section data-study-practice="" {...exercise} className={`${css.card} study-surface`} aria-label={t('recitePractice')}>
    <div className={css.listeningHeader}>
      <strong>{t('listeningProgress').replace('{n}', String(index + 1)).replace('{total}', String(segments.length))}</strong>
      {title && <small>{title}</small>}
      <small>{t('listeningCompleted').replace('{n}', String(completed.length))}</small>
    </div>
    <p className={css.listeningMeta}>{t(isEnglish ? 'reciteEnglishHelp' : 'reciteHelp')}</p>
    {segments.length > 1 && <div className={css.actions + ' ' + css.listeningControls} role="group" aria-label={t('reciteScopeGroup')}>
      {(['sentence', 'whole'] as const).map(nextScope => <Button key={nextScope} size="sm" variant={scope === nextScope ? 'primary' : 'outline'} aria-pressed={scope === nextScope} onClick={() => { interacted.current = true; setScope(nextScope); setPeeked([]); setSent(false) }}>{t(nextScope === 'sentence' ? 'reciteScopeSentence' : 'reciteScopeWhole')}</Button>)}
    </div>}
    <MaskModeGroup maskMode={maskMode} onChange={mode => { interacted.current = true; setMaskMode(mode); setPeeked([]); remember(index, mode, completed) }} t={t}>
      {([false, true] as const).map(slow => {
        const key = `${speechPrefix}:${slow}`
        return <Button key={String(slow)} size="sm" variant="outline" aria-pressed={speech.playingKey === key} onClick={() => void speech.speak(key, reference, { slow, language: isEnglish ? 'en' : 'zh' })}>{t(speech.playingKey === key ? 'speechStop' : slow ? 'speechSlow' : 'speechRead')}</Button>
      })}
    </MaskModeGroup>
    {scope === 'sentence' && <div className={css.actions + ' ' + css.listeningControls}>
      <Button size="sm" variant="outline" disabled={locked || index === 0} onClick={() => chooseSentence(index - 1)}>{t('listeningPrevious')}</Button>
      <label>{t('listeningSentence')}<select value={index} disabled={locked || (!!answer || !!recording) && !sent} onChange={event => chooseSentence(Number(event.target.value))}>{segments.map((item, number) => <option key={item.id} value={number}>{number + 1}{completed.includes(item.id) ? ' ✓' : ''}</option>)}</select></label>
    </div>}
    {pendingNext !== undefined && <UnsavedSwitchNotice onConfirm={() => applySentence(pendingNext)} onStay={() => setPendingNext(undefined)} t={t} />}
    <p aria-label={t('recitePromptText')} style={{ whiteSpace: 'pre-wrap' }}>{slots.map(slot => {
      if (!slot.masked) {
        if (isEnglish && maskMode === 'full' && /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/u.test(slot.char)) {
          return <button key={slot.index} type="button" className={css.word} aria-pressed={speech.playingKey === `slot:${slot.index}`} onClick={() => void speech.speak(`slot:${slot.index}`, slot.char, { language: 'en' })}>{slot.char}</button>
        }
        return <span key={slot.index}>{slot.char}</span>
      }
      const placeholder = isEnglish ? '_'.repeat(Math.max(2, Math.min(8, slot.char.length))) : '□'
      return peeked.includes(slot.index)
        ? <span key={slot.index} style={{ textDecoration: 'underline dotted' }}>{slot.char}</span>
        : <button key={slot.index} type="button" className={css.word} aria-label={t(isEnglish ? 'reciteEnglishPeekWord' : 'recitePeekChar')} onClick={() => setPeeked(prev => prev.includes(slot.index) ? prev : [...prev, slot.index])}>{placeholder}</button>
    })}</p>
    {maskMode !== 'full' && <small className={css.listeningMeta}>{t(isEnglish ? 'reciteEnglishPeekHint' : 'recitePeekHint').replace('{n}', String(peeked.length))}</small>}
    {speech.error && <p role="alert">{t('speechFailed')}</p>}
    <div className={css.listeningGroup}>
      <h3>{t('reciteStepWrite')}</h3>
      <label className={css.editor}>{t('reciteWriteInput')}<textarea maxLength={8000} disabled={pending} value={answer} onChange={event => { setPendingNext(undefined); setAnswer(event.target.value); setSent(false) }} /></label>
    </div>
    <VoiceCapturePanel heading={t('reciteStepRead')} recordingNow={recordingNow} recordingSeconds={recordingSeconds} asking={asking} setAsking={setAsking} alive={alive} recordDisabled={checking || pending || asking} locked={locked} onToggleRecord={() => { void record() }} onBeforeUpload={() => setPendingNext(undefined)} onUploaded={value => { replaceRecording(value); setSent(false) }} onError={setError} recording={recording} previous={previous} recordingVersion={recordingVersion} onDiscard={() => { replaceRecording(undefined); setSent(false) }} checkReading={checkReading} canAutoCheck={Boolean(checkReading)} reviewInput={recording ? { source: { kind: 'recitation', requestId, segmentId: scope === 'whole' ? '__whole__' : segment.id, contentSha256 }, answer: '', recording } : undefined} autoCheck={autoCheck} onAutoCheckChange={setAutoCheck} onCheckingChange={setChecking} onConfirmReview={value => { setReview(value); setSent(false) }} reviewDisabled={locked || sent} t={t} />
    <p className={css.listeningMeta}>{t(isEnglish ? 'reciteEnglishDisclaimer' : 'reciteDisclaimer')}</p>
    <div className={css.actions}>
      <Button size="sm" variant={sent ? 'outline' : 'primary'} disabled={locked || sent || (!answer.trim() && !recording)} onClick={() => {
        if (busy.current) return
        const peekNote = peeked.length > 0 ? (isEnglish ? `（本次查看提示词 ${peeked.length} 处）` : `（本次查看单字提示 ${peeked.length} 处）`) : ''
        const input: TutoringAnswer = {
          source: { kind: 'recitation', requestId, segmentId: scope === 'whole' ? '__whole__' : segment.id, contentSha256 },
          answer: answer.trim() ? `${answer.trim()}${peekNote}` : peekNote,
          ...(recording ? { recording } : {}), ...(review ? { readingReview: review } : {}),
        }
        const payload = JSON.stringify(input)
        if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() }
        busy.current = true; setPending(true); setError('')
        void submit(input, request.current.id).then(() => {
          if (!alive.current) return
          interacted.current = true
          const ids = scope === 'whole' ? segments.map(item => item.id) : completed.includes(segment.id) ? completed : [...completed, segment.id]
          setSent(true); setCompleted(ids); remember(index, maskMode, ids); onSubmitted?.()
        }).catch(reason => { if (alive.current) setError(reason instanceof Error ? reason.message : t('tutoringFailed')) }).finally(() => { busy.current = false; if (alive.current) setPending(false) })
      }}>{t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend')}</Button>
      {index < segments.length - 1 && <Button size="sm" variant={sent ? 'primary' : 'outline'} disabled={!sent || locked} onClick={() => chooseSentence(index + 1)}>{t('listeningNext')}</Button>}
    </div>
    {sent && <p role="status">{t('tutoringSaved')}</p>}
    {sent && <PracticeCompareSection title={t('reciteCompareTitle')} disclaimer={t(isEnglish ? 'reciteEnglishDisclaimer' : 'reciteDisclaimer')} reference={reference} answer={answer} hasRecording={Boolean(recording)} ignorePunctuation={ignorePunctuation} onIgnorePunctuationChange={setIgnorePunctuation} diffClassName={css.diffText} requireAnswerForDiff t={t} />}
    {error && <p role="alert">{error}</p>}
  </section>
}
