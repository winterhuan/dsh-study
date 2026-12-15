import { readRecording } from './recording.ts'
import { ReadingReview, type CheckReading } from './reading-review.tsx'
import { recoverScope } from './listening-recovery.ts'
import { readListeningDraft, type ListeningScope, saveListeningDraft } from './listening-draft.ts'
import { diffLearnerText, hasChineseText } from './text-diff.ts'
import { maskChineseRecitation, maskRecitationText, type RecitationMaskMode } from '../tutoring/recitation.ts'
import { validVocabularyTerm } from '../vocabulary/schema.ts'
import { useTextSpeaker } from './english-speech.ts'
import type { TtsRequest, TtsReply } from '../tts/config.ts'
import { useEffect, useRef, useState } from 'react'
import { useActiveExercise } from './companion/active-exercise.ts'
import { useRecordingPriority } from './companion/audio-priority.ts'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AudioTranscript } from '../knowledge/transcript.ts'
import type { TutoringAnswer } from '../tutoring/answer.ts'
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx'
import type { Translate } from './locales.ts'
import css from './learning.module.css'

type Recording = NonNullable<TutoringAnswer['recording']>
const maxBytes = 6 * 1024 * 1024
function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

/** Listen to reviewed segments and submit actual text or audio to the owning conversation.
 * @param props - Original recording, reviewed timing, native message identity and admission.
 * @returns Sequential listening controls with explicit microphone use and upload fallback.
 */
export function ListeningPractice({ sessionId, synthesize, src, transcript, requestId, submit, t, storageKey, confirmReceipt, checkReading, resumeIndex, resumeCompleted, onResume, onRecordingChange, onSubmitted, title, openReview, addVocabularyWord }: { synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined; sessionId?: string; title?: string | undefined; openReview?: (() => void) | undefined; addVocabularyWord?: ((term: string, sentence: string) => Promise<void>) | undefined; checkReading?: CheckReading; storageKey?: string; confirmReceipt?(id: string): Promise<boolean>; resumeIndex?: number | undefined; resumeCompleted?: string[] | undefined; onResume?(index: number, meta: { total: number; completedCount: number; completed: string[] }): void; onRecordingChange?(active: boolean): void; onSubmitted?(): void; src: string; transcript: AudioTranscript | null; requestId: string; submit: SubmitTutoringAnswer; t: Translate }) {
  const speech = useTextSpeaker(synthesize)
  const [speed, setSpeed] = useState(1), [comparison, setComparison] = useState<'original' | 'mine' | null>(null)
  const [pickedWord, setPickedWord] = useState<string>(''), [wordStatus, setWordStatus] = useState<string>(''), [wordBusy, setWordBusy] = useState(false)
  const [ignorePunctuation, setIgnorePunctuation] = useState(false)
  const comparisonPhase = useRef<'original' | 'mine' | null>(null), comparisonCleanup = useRef<(() => void) | undefined>(undefined)
  const mine = useRef<HTMLAudioElement | null>(null)
  const segments = transcript?.state === 'reviewed' ? transcript.segments : []
  const [restored] = useState(() => { try { return { draft: storageKey ? readListeningDraft(storageKey) : undefined, failed: false } } catch { return { draft: undefined, failed: true } } })
  const savedScope = restored.draft && recoverScope(restored.draft, segments)
  const staleDraft = !!restored.draft && (restored.draft.revision !== (transcript?.revision ?? 0)
    || (savedScope?.kind === 'sentence' && segments[restored.draft.index]?.id !== savedScope.segmentId)
    || (!savedScope && !!(restored.draft.answer || restored.draft.receipt || restored.draft.hadRecording)))
  const [practicing, setPracticing] = useState(false)
  const [wholeCount, setWholeCount] = useState(staleDraft ? 0 : restored.draft?.wholeCount ?? 0)
  const counted = useRef(staleDraft ? undefined : restored.draft?.countedReceipt)
  const [stale, setStale] = useState(staleDraft), [hydrated, setHydrated] = useState(!restored.draft?.receipt)
  const [draftError, setDraftError] = useState(restored.failed), [lostRecording, setLostRecording] = useState(!!restored.draft?.hadRecording)
  const receipt = useRef(restored.draft?.receipt)
  const [index, setIndex] = useState(!staleDraft ? Math.min(restored.draft?.index ?? resumeIndex ?? 0, Math.max(0, segments.length - 1)) : 0), [hidden, setHidden] = useState(true), [loop, setLoop] = useState(false)
  const [maskMode, setMaskMode] = useState<RecitationMaskMode>('full')
  const [whole, setWhole] = useState(segments.length === 0 || savedScope?.kind === 'whole')
  const [completed, setCompleted] = useState<string[]>(() => staleDraft ? [] : segments.filter(item => (restored.draft?.completed ?? resumeCompleted ?? []).includes(item.id) && (restored.draft?.scope || item.id !== 'whole')).map(item => item.id))
  const [time, setTime] = useState(0)
  const [pendingSwitch, setPendingSwitch] = useState<{ kind: 'whole'; next: boolean } | { kind: 'sentence'; next: number } | undefined>(undefined)
  const segment = whole ? undefined : segments[index]
  const scope: ListeningScope = segment ? { kind: 'sentence', segmentId: segment.id } : { kind: 'whole' }
  function markSubmitted(id: string) {
    if (scope.kind === 'sentence') setCompleted(previous => previous.includes(scope.segmentId) ? previous : [...previous, scope.segmentId])
    else if (counted.current !== id) { counted.current = id; setWholeCount(n => n + 1) }
  }
  const reference = segment?.text ?? (segments.length ? segments.map(item => item.text).join(' ') : '')
  function applyWhole(next: boolean) {
    setPendingSwitch(undefined)
    if (next === whole) return
    setWhole(next); setAnswer(''); replaceRecording(undefined); setSent(false); setHidden(true); receipt.current = undefined
    request.current = undefined; setLostRecording(false); setPracticing(true)
    if (player.current) { player.current.pause(); player.current.currentTime = next ? 0 : segments[index]?.start ?? 0 }
  }
  function applySentence(next: number) {
    setPendingSwitch(undefined)
    setWhole(false); setIndex(next); setAnswer(''); replaceRecording(undefined); setSent(false); setHidden(true); receipt.current = undefined
    request.current = undefined; setLostRecording(false); setPracticing(true)
    if (player.current) { player.current.pause(); player.current.currentTime = segments[next]?.start ?? 0 }
  }
  function chooseWhole(next: boolean) {
    if (next === whole) return
    if ((!!answer.trim() || !!recording) && !sent) { setPendingSwitch({ kind: 'whole', next }); return }
    applyWhole(next)
  }
  function chooseSentence(next: number) {
    if ((!!answer.trim() || !!recording) && !sent) { setPendingSwitch({ kind: 'sentence', next }); return }
    applySentence(next)
  }
  const [checking, setChecking] = useState(false)
  const [autoCheck, setAutoCheck] = useState(false)
  const [review, setReview] = useState<TutoringAnswer['readingReview'] | undefined>(undefined), [recordingVersion, setRecordingVersion] = useState(0), [previous, setPrevious] = useState<Recording | undefined>(undefined)
  const [answer, setAnswer] = useState(restored.draft?.answer ?? ''), [recording, setRecording] = useState<Recording | undefined>(undefined)
  const [recordingNow, setRecordingNow] = useState(false), [recordingSeconds, setRecordingSeconds] = useState(0), [asking, setAsking] = useState(false), [pending, setPending] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState('')
  const player = useRef<HTMLAudioElement | null>(null), recorder = useRef<MediaRecorder | undefined>(undefined), stream = useRef<MediaStream | undefined>(undefined)
  const alive = useRef(true), busy = useRef(false), acquiring = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const request = useRef<{ payload: string; id: string } | undefined>(!staleDraft ? restored.draft?.request : undefined)
  function replaceRecording(value: Recording | undefined) {
    if (value) setPracticing(true)
    stopComparison()
    setChecking(false); setPrevious(value ? recording : undefined); setRecording(value); setReview(undefined); setRecordingVersion(version => version + 1)
  }
  useEffect(() => {
    let active = true
    const id = restored.draft?.receipt
    if (!id || !confirmReceipt || staleDraft) { setHydrated(true); return }
    void confirmReceipt(id).then(accepted => { if (active) { setSent(accepted); if (accepted) { setLostRecording(false); markSubmitted(id) } } }).catch(() => { if (active) setDraftError(true) }).finally(() => { if (active) setHydrated(true) })
    return () => { active = false }
  }, [storageKey])
  useEffect(() => {
    if (!storageKey || !hydrated || stale) return
    try { saveListeningDraft(storageKey, { revision: transcript?.revision ?? 0, index, scope, answer, completed, wholeCount, countedReceipt: counted.current, hadRecording: !!recording || lostRecording, ...(request.current && !recording && !lostRecording ? { request: request.current } : {}), ...(receipt.current ? { receipt: receipt.current } : {}) }) }
    catch { setDraftError(true) }
  }, [storageKey, hydrated, stale, index, answer, recording, sent, pending, lostRecording, transcript?.revision, completed, whole, wholeCount])
  useEffect(() => {
    if (!practicing || stale || !hydrated || whole) return
    const completedSentences = completed.filter(id => segments.some(item => item.id === id)).length
    onResume?.(index, { total: segments.length, completedCount: completedSentences, completed })
  }, [practicing, index, whole, stale, hydrated, completed.length, segments.length])
  useEffect(() => {
    if ((!recording || sent) && !recordingNow) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [recording, sent, recordingNow])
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
    }
  }, [])
  function stopComparison() {
    comparisonCleanup.current?.(); comparisonCleanup.current = undefined
    comparisonPhase.current = null; setComparison(null)
    player.current?.pause(); mine.current?.pause()
  }
  function compareRecording() {
    if (comparisonPhase.current) { stopComparison(); return }
    const original = player.current, recorded = mine.current
    if (!original || !recorded) return
    speech.stop(); stopComparison(); setError('')
    let active = true
    const failed = () => { if (active) { stopComparison(); setError(t('listeningPlaybackFailed')) } }
    const playMine = () => {
      if (comparisonPhase.current !== 'original') return
      original.pause(); comparisonPhase.current = 'mine'; setComparison('mine')
      recorded.currentTime = 0
      void recorded.play().catch(failed)
    }
    const atBoundary = () => { if (segment && original.currentTime >= segment.end) playMine() }
    original.addEventListener('timeupdate', atBoundary)
    original.addEventListener('ended', playMine)
    original.addEventListener('error', failed)
    recorded.addEventListener('ended', stopComparison)
    recorded.addEventListener('error', failed)
    comparisonCleanup.current = () => {
      active = false
      original.pause(); recorded.pause()
      original.removeEventListener('timeupdate', atBoundary); original.removeEventListener('ended', playMine); original.removeEventListener('error', failed)
      recorded.removeEventListener('ended', stopComparison); recorded.removeEventListener('error', failed)
    }
    comparisonPhase.current = 'original'; setComparison('original')
    original.loop = false
    original.currentTime = segment?.start ?? 0
    void original.play().catch(failed)
  }
  useEffect(() => {
    stopComparison(); speech.stop()
    const original = player.current, recorded = mine.current
    return () => { stopComparison(); original?.pause(); recorded?.pause() }
  }, [index, whole, src, recording])
  async function record() {
    stopComparison(); speech.stop()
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
        if (bytes <= maxBytes) chunks.push(event.data)
        else if (capture.state === 'recording') capture.stop()
      }
      capture.onerror = () => { input.getTracks().forEach(track => track.stop()); if (alive.current) { setRecordingNow(false); setError(t('listeningMicFailed')) } }
      capture.onstop = () => {
        clearTimeout(timer.current)
        input.getTracks().forEach(track => track.stop())
        if (!alive.current) return
        setRecordingNow(false)
        if (bytes > maxBytes) { setError(t('listeningFileFailed')); return }
        void readRecording(new Blob(chunks, { type: capture.mimeType })).then(value => { if (alive.current) { replaceRecording(value); setLostRecording(false); setSent(false); receipt.current = undefined } }).catch(() => { if (alive.current) setError(t('listeningFileFailed')) })
      }
      player.current?.pause()
      capture.start(1000); setRecordingNow(true); setSent(false); receipt.current = undefined
      timer.current = setTimeout(() => { if (capture.state === 'recording') capture.stop() }, 120000)
    } catch {
      stream.current?.getTracks().forEach(track => track.stop())
      if (alive.current) setError(t('listeningMicFailed'))
    } finally { acquiring.current = false; if (alive.current) setAsking(false) }
  }
  const exercise = useActiveExercise(sessionId, !sent)
  useRecordingPriority(asking || recordingNow)
  const locked = checking || pending || asking || recordingNow || !hydrated || stale
  return <section data-study-practice="" {...exercise} className={css.card} aria-label={t('listeningPractice')}>
    <div className={css.listeningHeader}><strong>{segment ? t('listeningProgress').replace('{n}', String(index + 1)).replace('{total}', String(segments.length)) : t('listeningWholeMode')}</strong>{title && <small>{title}</small>}<small>{t('listeningCompleted').replace('{n}', String(completed.length))}</small>{wholeCount > 0 && <small>{t('listeningWholeCount').replace('{n}', String(wholeCount))}</small>}</div>
    <p className={css.listeningMeta}>{t('listeningAnyMethod')}</p>
    {draftError && <p role="alert">{t('listeningDraftFailed')}</p>}
    {lostRecording && !sent && <p role="status">{t('listeningRecordingLost')}</p>}
    {stale && <div role="alert"><p>{t('listeningDraftStale')}</p>{!!segments.length && <select aria-label={t('learningChoose')} value={whole ? -1 : index} onChange={event => { const value = Number(event.target.value); setIndex(Math.max(0, value)); setWhole(value < 0) }}><option value={-1}>{t('listeningWholeMode')}</option>{segments.map((item, number) => <option key={item.id} value={number}>{number + 1} · {item.text}</option>)}</select>}<Button size="sm" onClick={() => { setPracticing(true); setStale(false); request.current = undefined; receipt.current = undefined; setSent(false) }}>{t('listeningChooseAgain')}</Button></div>}
    {!segments.length && <div className={css.actions}><p>{t('listeningWhole')}</p>{openReview && <Button size="sm" variant="outline" onClick={openReview}>{t('listeningReviewSentences')}</Button>}</div>}
    {!!segments.length && <div className={css.actions} role="group" aria-label={t('listeningMode')}>
      <Button size="sm" variant={whole ? 'outline' : 'primary'} disabled={locked} aria-pressed={!whole} onClick={() => chooseWhole(false)}>{t('listeningSentenceMode')}</Button>
      <Button size="sm" variant={whole ? 'primary' : 'outline'} disabled={locked} aria-pressed={whole} onClick={() => chooseWhole(true)}>{t('listeningWholeMode')}</Button>
    </div>}
    <audio ref={player} className={css.tutoringAudio} controls src={src} preload="metadata" aria-label={t('learningRecording')} loop={loop && !segment && !comparison} onPlay={event => { setPracticing(true); if (segment && (event.currentTarget.currentTime < segment.start || event.currentTarget.currentTime >= segment.end)) event.currentTarget.currentTime = segment.start }} onTimeUpdate={event => {
      if (!hidden && segment?.words?.length) setTime(event.currentTarget.currentTime)
      if (comparisonPhase.current) return
      if (!segment || event.currentTarget.currentTime < segment.end) return
      if (!loop) event.currentTarget.pause()
      event.currentTarget.currentTime = segment.start
    }} />
    <div className={css.actions + ' ' + css.listeningControls}>
      <label>{t('listeningSpeed')}<select value={speed} onChange={event => { const rate = Number(event.target.value); setSpeed(rate); if (player.current) player.current.playbackRate = rate }}>{[0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label>
      <Button size="sm" variant="outline" aria-pressed={speed === 0.75} onClick={() => { const rate = speed === 0.75 ? 1 : 0.75; setSpeed(rate); if (player.current) player.current.playbackRate = rate }}>{t('listeningSlow')}</Button>
      <label><input type="checkbox" checked={loop} onChange={event => setLoop(event.target.checked)} />{t('listeningLoop')}</label>
      {!!segments.length && !whole && <><Button size="sm" variant="outline" disabled={locked || index === 0} onClick={() => chooseSentence(index - 1)}>{t('listeningPrevious')}</Button><label>{t('listeningSentence')}<select value={index} disabled={locked || (!!answer || !!recording) && !sent} onChange={event => chooseSentence(Number(event.target.value))}>{segments.map((item, number) => <option key={item.id} value={number}>{number + 1} · {item.start}–{item.end}s{completed.includes(item.id) ? ' ✓' : ''}</option>)}</select></label><Button size="sm" variant="outline" onClick={() => setHidden(value => !value)}>{t(hidden ? 'listeningShow' : 'listeningHide')}</Button></>}
    </div>
    {pendingSwitch && <div className={css.switchNotice} role="alert"><p>{t('listeningSwitchWarn')}</p><div className={css.actions}><Button size="sm" variant="outline" onClick={() => pendingSwitch.kind === 'whole' ? applyWhole(pendingSwitch.next) : applySentence(pendingSwitch.next)}>{t('listeningSwitchConfirm')}</Button><Button size="sm" variant="ghost" onClick={() => setPendingSwitch(undefined)}>{t('listeningSwitchStay')}</Button></div></div>}
    {segment && !hidden && !segment.words?.length && <>
      <div className={css.actions + ' ' + css.listeningControls} role="group" aria-label={t('reciteMaskGroup')}>
        {(['full', 'keywords', 'clue', 'blind'] as const).map(mode => <Button key={mode} size="sm" variant={maskMode === mode ? 'primary' : 'outline'} aria-pressed={maskMode === mode} onClick={() => setMaskMode(mode)}>{t(mode === 'full' ? 'reciteMaskFull' : mode === 'keywords' ? 'reciteMaskKeywords' : mode === 'clue' ? 'reciteMaskClue' : 'reciteMaskBlind')}</Button>)}
      </div>
      <p>{hasChineseText(segment.text)
        ? (maskMode === 'full'
          ? segment.text.split(/([，。！？；：、\n]+)/u).map((clause, number) => hasChineseText(clause)
            ? <button key={number} type="button" className={css.word} aria-pressed={speech.playingKey === segment.id + ':zh:' + number} onClick={() => { stopComparison(); player.current?.pause(); void speech.speak(segment.id + ':zh:' + number, clause.trim(), { language: 'zh' }) }}>{clause}</button>
            : clause)
          : maskChineseRecitation(segment.text, maskMode))
        : (maskMode === 'full'
          ? segment.text.split(/([A-Za-z]+(?:['’][A-Za-z]+)*)/u).map((word, number) => /[a-z]/iu.test(word)
            ? <button key={number} type="button" className={css.word} aria-pressed={speech.playingKey === segment.id + ':' + number} onClick={() => { stopComparison(); player.current?.pause(); setPickedWord(word); setWordStatus(''); void speech.speak(segment.id + ':' + number, word, { language: 'en' }) }}>{word}</button>
            : word)
          : maskRecitationText(segment.text, maskMode, 'english'))}</p>
      {!hasChineseText(segment.text) && addVocabularyWord && pickedWord && validVocabularyTerm(pickedWord) && <div className={css.actions + ' ' + css.listeningControls}>
        <strong>{pickedWord}</strong>
        <Button size="sm" variant="outline" disabled={wordBusy} onClick={() => {
          setWordBusy(true); setWordStatus('')
          void addVocabularyWord(pickedWord, segment.text)
            .then(() => setWordStatus(t('listeningWordAdded').replace('{word}', pickedWord)))
            .catch(() => setWordStatus(t('listeningWordFailed')))
            .finally(() => setWordBusy(false))
        }}>{t('listeningAddWord')}</Button>
        {wordStatus && <small role="status">{wordStatus}</small>}
      </div>}
    </>}
    {speech.error && <p role="alert">{t('speechFailed')}</p>}
    {segment?.words?.length && !hidden ? <p className={css.words} aria-label={t('listeningReference')}>{segment.words.map((word, number) => <button key={number} type="button" className={time >= word.start && time < word.end ? css.wordActive : css.word} onClick={() => { if (player.current) { player.current.currentTime = word.start; void player.current.play().catch(() => {}) } }}>{word.text}</button>)}</p> : null}
    <div className={css.listeningGroup}>
      <h3>{t('listeningStepListen')}</h3>
      <label className={css.editor}>{t('listeningHeard')}<textarea maxLength={8000} disabled={pending || !hydrated} value={answer} onChange={event => { setPendingSwitch(undefined); setPracticing(true); setAnswer(event.target.value); setSent(false); receipt.current = undefined }} /></label>
    </div>
    <div className={css.listeningGroup}>
      <h3>{t('listeningStepRead')}</h3>
      <div className={css.actions + ' ' + css.listeningControls}>
        <Button size="sm" variant={recordingNow ? 'primary' : 'outline'} disabled={checking || pending || asking || !hydrated || stale} onClick={() => { void record() }}>{recordingNow && <span className={css.recordingDot} aria-hidden="true" />}{recordingNow ? t('listeningRecordingActive').replace('{time}', formatClock(recordingSeconds)) : t(asking ? 'listeningRequesting' : 'listeningRecord')}</Button>
        <label>{t('listeningUpload')}<input type="file" accept="audio/webm,audio/ogg,audio/mp4,audio/wav,audio/mpeg,.m4a" disabled={locked} onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          setError(''); setAsking(true); setPendingSwitch(undefined)
          void readRecording(file).then(value => { if (alive.current) { replaceRecording(value); setLostRecording(false); setSent(false); receipt.current = undefined } }).catch(() => { if (alive.current) setError(t('listeningFileFailed')) }).finally(() => { if (alive.current) setAsking(false) })
        }} /></label>
        {segment && checkReading && <label><input type="checkbox" checked={autoCheck} onChange={event => setAutoCheck(event.target.checked)} />{t('listeningAutoCheck')}</label>}
      </div>
      {recording && <><audio ref={mine} className={css.tutoringAudio} controls src={`data:${recording.mediaType};base64,${recording.data}`} aria-label={t('listeningReplay')} /><Button size="sm" variant="ghost" disabled={locked} onClick={() => { replaceRecording(undefined); setSent(false); receipt.current = undefined }}>{t('listeningDiscard')}</Button><Button size="sm" variant="outline" disabled={locked && !comparison} onClick={compareRecording}>{t(comparison ? 'listeningABStop' : 'listeningAB')}</Button>{comparison && <p role="status">{t(comparison === 'original' ? 'listeningABOriginal' : 'listeningABMine')}</p>}</>}
      {previous && <audio className={css.tutoringAudio} controls src={`data:${previous.mediaType};base64,${previous.data}`} aria-label={t('rrPrevious')} />}
      {recording && segment && checkReading && <ReadingReview key={recordingVersion} input={{ source: { kind: 'listening', requestId, segmentId: segment.id, transcriptRevision: transcript!.revision }, answer: '', recording }} check={checkReading} checking={setChecking} auto={autoCheck} confirm={value => { setReview(value); setSent(false); receipt.current = undefined }} disabled={locked || sent} t={t} />}
    </div>
    <div className={css.actions}><Button size="sm" variant={sent ? 'outline' : 'primary'} disabled={locked || sent || (!answer.trim() && !recording)} onClick={() => {
      if (busy.current) return
      setPracticing(true)
      const input: TutoringAnswer = { source: { kind: 'listening', requestId, segmentId: segment?.id ?? '', transcriptRevision: transcript?.revision ?? 0 }, answer: answer.trim(), ...(recording ? { recording } : {}), ...(review ? { readingReview: review } : {}) }
      const payload = JSON.stringify(input)
      if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() }
      receipt.current = request.current.id
      if (storageKey) {
        try { saveListeningDraft(storageKey, { revision: transcript?.revision ?? 0, index, scope, answer, completed, wholeCount, countedReceipt: counted.current, hadRecording: !!recording, receipt: request.current.id, ...(!recording ? { request: request.current } : {}) }) }
        catch { setDraftError(true) }
      }
      busy.current = true; setPending(true); setError('')
      void submit(input, request.current.id).then(() => { if (alive.current) { setSent(true); markSubmitted(receipt.current!); onSubmitted?.() } }).catch(reason => { if (alive.current) setError(reason instanceof Error ? reason.message : t('tutoringFailed')) }).finally(() => { busy.current = false; if (alive.current) setPending(false) })
    }}>{t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend')}</Button>
      {segment && index < segments.length - 1 && <Button size="sm" variant={sent ? 'primary' : 'outline'} disabled={!sent || locked} onClick={() => chooseSentence(index + 1)}>{t('listeningNext')}</Button>}
    </div>
    {sent && <p role="status">{t('tutoringSaved')}</p>}
    {sent && <section className={css.compare} aria-label={t('listeningCompare')}><h3>{t('listeningCompareTitle')}</h3><p>{t(hasChineseText(reference) ? 'reciteDisclaimer' : 'listeningCompareHelp')}</p>
      {reference ? <><div className={css.actions + ' ' + css.listeningControls}><label><input type="checkbox" checked={ignorePunctuation} onChange={event => setIgnorePunctuation(event.target.checked)} />{t('reciteIgnorePunct')}</label></div><label>{t('listeningReference')}<p>{reference}</p></label><label>{t('listeningMyAnswer')}<p>{answer || (recording ? t('recentRecording') : '')}</p></label><p aria-label={t('listeningCompare')}>{diffLearnerText(reference, answer, { ignorePunctuation }).map((part, number) => part.added ? <ins key={number}>{part.value}</ins> : part.removed ? <del key={number}>{part.value}</del> : <span key={number}>{part.value}</span>)}</p></> : <p>{t('listeningNoReference')}</p>}
    </section>}
    {storageKey && <p className={css.listeningMeta}>{t('listeningDraftLocal')}</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
