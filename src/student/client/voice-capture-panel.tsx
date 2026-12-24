/** Shared voice recording, upload, mask-mode and post-submit diff controls for listening and recitation practice. */
import type { ReactNode, RefObject } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TutoringAnswer } from '../tutoring/answer.ts'
import type { RecitationMaskMode } from '../tutoring/recitation.ts'
import { TextDiffView } from './client-utils.tsx'
import type { Translate } from './locales.ts'
import { ReadingReview, type CheckReading } from './reading-review.tsx'
import { readRecording } from './recording.ts'
import { diffLearnerText } from './text-diff.ts'
import { formatRecordingClock } from './use-audio-recorder.ts'
import css from './learning.module.css'

type Recording = NonNullable<TutoringAnswer['recording']>
const MASK_MODES: readonly RecitationMaskMode[] = ['full', 'keywords', 'clue', 'blind']
const MASK_KEYS: Record<RecitationMaskMode, Parameters<Translate>[0]> = { full: 'reciteMaskFull', keywords: 'reciteMaskKeywords', clue: 'reciteMaskClue', blind: 'reciteMaskBlind' }

/** Unsaved work confirmation banner displayed before switching sentences or playback modes. */
export function UnsavedSwitchNotice({ onConfirm, onStay, t }: { onConfirm(): void; onStay(): void; t: Translate }) {
  return <div className={css.switchNotice} role="alert"><p>{t('listeningSwitchWarn')}</p><div className={css.actions}><Button size="sm" variant="outline" onClick={onConfirm}>{t('listeningSwitchConfirm')}</Button><Button size="sm" variant="ghost" onClick={onStay}>{t('listeningSwitchStay')}</Button></div></div>
}

/** Four-level recitation mask selector with optional trailing controls inside the same group. */
export function MaskModeGroup({ maskMode, onChange, children, t }: { maskMode: RecitationMaskMode; onChange(mode: RecitationMaskMode): void; children?: ReactNode; t: Translate }) {
  return <div className={css.actions + ' ' + css.listeningControls} role="group" aria-label={t('reciteMaskGroup')}>
    {MASK_MODES.map(mode => <Button key={mode} size="sm" variant={maskMode === mode ? 'primary' : 'outline'} aria-pressed={maskMode === mode} onClick={() => onChange(mode)}>{t(MASK_KEYS[mode])}</Button>)}
    {children}
  </div>
}

/** Shared microphone record, audio file upload, replay/discard and local ReadingReview group. */
export function VoiceCapturePanel({ heading, recordingNow, recordingSeconds, asking, setAsking, alive, recordDisabled, locked, onToggleRecord, onBeforeUpload, onUploaded, onError, recording, previous, recordingVersion, audioRef, onDiscard, extraReplayControls, checkReading, canAutoCheck, reviewInput, autoCheck, onAutoCheckChange, onCheckingChange, onConfirmReview, reviewDisabled, t }: {
  heading: string; recordingNow: boolean; recordingSeconds: number; asking: boolean; setAsking(value: boolean): void; alive: RefObject<boolean>
  recordDisabled: boolean; locked: boolean; onToggleRecord(): void; onBeforeUpload(): void; onUploaded(value: Recording): void; onError(message: string): void
  recording: Recording | undefined; previous: Recording | undefined; recordingVersion: number; audioRef?: RefObject<HTMLAudioElement | null>
  onDiscard(): void; extraReplayControls?: ReactNode; checkReading?: CheckReading | undefined; canAutoCheck: boolean; reviewInput?: TutoringAnswer | undefined
  autoCheck: boolean; onAutoCheckChange(value: boolean): void; onCheckingChange(value: boolean): void; onConfirmReview(value: TutoringAnswer['readingReview']): void; reviewDisabled: boolean; t: Translate
}) {
  return <div className={css.listeningGroup}>
    <h3>{heading}</h3>
    <div className={css.actions + ' ' + css.listeningControls}>
      <Button size="sm" variant={recordingNow ? 'primary' : 'outline'} disabled={recordDisabled} onClick={onToggleRecord}>{recordingNow && <span className={css.recordingDot} aria-hidden="true" />}{recordingNow ? t('listeningRecordingActive').replace('{time}', formatRecordingClock(recordingSeconds)) : t(asking ? 'listeningRequesting' : 'listeningRecord')}</Button>
      <label>{t('listeningUpload')}<input type="file" accept="audio/webm,audio/ogg,audio/mp4,audio/wav,audio/mpeg,.m4a" disabled={locked} onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        onError(''); setAsking(true); onBeforeUpload()
        void readRecording(file).then(value => { if (alive.current) onUploaded(value) }).catch(() => { if (alive.current) onError(t('listeningFileFailed')) }).finally(() => { if (alive.current) setAsking(false) })
      }} /></label>
      {canAutoCheck && <label><input type="checkbox" checked={autoCheck} onChange={event => onAutoCheckChange(event.target.checked)} />{t('listeningAutoCheck')}</label>}
    </div>
    {recording && <><audio ref={audioRef} className={css.tutoringAudio} controls src={`data:${recording.mediaType};base64,${recording.data}`} aria-label={t('listeningReplay')} /><Button size="sm" variant="ghost" disabled={locked} onClick={onDiscard}>{t('listeningDiscard')}</Button>{extraReplayControls}</>}
    {previous && <audio className={css.tutoringAudio} controls src={`data:${previous.mediaType};base64,${previous.data}`} aria-label={t('rrPrevious')} />}
    {recording && reviewInput && checkReading && <ReadingReview key={recordingVersion} input={reviewInput} check={checkReading} checking={onCheckingChange} auto={autoCheck} confirm={onConfirmReview} disabled={reviewDisabled} t={t} />}
  </div>
}

/** Post-submit reference-vs-answer diff comparison block shared by listening and recitation practice. */
export function PracticeCompareSection({ title, disclaimer, reference, answer, hasRecording, ignorePunctuation, onIgnorePunctuationChange, diffClassName, requireAnswerForDiff = false, t }: {
  title: string; disclaimer: string; reference: string; answer: string; hasRecording: boolean; ignorePunctuation: boolean
  onIgnorePunctuationChange(value: boolean): void; diffClassName?: string; requireAnswerForDiff?: boolean; t: Translate
}) {
  return <section className={css.compare} aria-label={t('listeningCompare')}>
    <h3>{title}</h3><p>{disclaimer}</p>
    {reference ? <>
      <div className={css.actions + ' ' + css.listeningControls}><label><input type="checkbox" checked={ignorePunctuation} onChange={event => onIgnorePunctuationChange(event.target.checked)} />{t('reciteIgnorePunct')}</label></div>
      <label>{t('listeningReference')}<p>{reference}</p></label>
      <label>{t('listeningMyAnswer')}<p>{answer || (hasRecording ? t('recentRecording') : '')}</p></label>
      {(!requireAnswerForDiff || answer.trim()) && <p className={diffClassName} aria-label={t('listeningCompare')}><TextDiffView parts={diffLearnerText(reference, answer, { ignorePunctuation })} /></p>}
    </> : <p>{t('listeningNoReference')}</p>}
  </section>
}
