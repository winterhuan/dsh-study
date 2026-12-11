import { ReadingReview, type CheckReading } from './reading-review.tsx'
import { readListeningDraft, saveListeningDraft } from './listening-draft.ts'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AudioTranscript } from '../knowledge/transcript.ts'
import type { TutoringAnswer } from '../tutoring/answer.ts'
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx'
import type { Translate } from './locales.ts'
import css from './learning.module.css'

type Recording = NonNullable<TutoringAnswer['recording']>
const mediaTypes = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg'] as const
const maxBytes = 6 * 1024 * 1024
async function readRecording(blob: Blob): Promise<Recording> {
  const mediaType = mediaTypes.find(type => blob.type.split(';')[0] === type)
  if (!mediaType || !blob.size || blob.size > maxBytes) throw new Error('recording')
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result.slice(reader.result.indexOf(',') + 1)) : reject(reader.error)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
  return { mediaType, data }
}

/** Listen to reviewed segments and submit actual text or audio to the owning conversation.
 * @param props - Original recording, reviewed timing, native message identity and admission.
 * @returns Sequential listening controls with explicit microphone use and upload fallback.
 */
export function ListeningPractice({ src, transcript, requestId, submit, t, storageKey, confirmReceipt, checkReading }: { checkReading?: CheckReading; storageKey?: string; confirmReceipt?(id: string): Promise<boolean>; src: string; transcript: AudioTranscript | null; requestId: string; submit: SubmitTutoringAnswer; t: Translate }) {
  const segments = transcript?.state === 'reviewed' ? transcript.segments : []
  const [restored] = useState(() => { try { return { draft: storageKey ? readListeningDraft(storageKey) : undefined, failed: false } } catch { return { draft: undefined, failed: true } } })
  const staleDraft = !!restored.draft && restored.draft.revision !== (transcript?.revision ?? 0)
  const [stale, setStale] = useState(staleDraft), [hydrated, setHydrated] = useState(!restored.draft?.receipt)
  const [draftError, setDraftError] = useState(restored.failed), [lostRecording, setLostRecording] = useState(!!restored.draft?.hadRecording)
  const receipt = useRef(restored.draft?.receipt)
  const [index, setIndex] = useState(!staleDraft ? Math.min(restored.draft?.index ?? 0, Math.max(0, segments.length - 1)) : 0), [hidden, setHidden] = useState(true), [loop, setLoop] = useState(false)
  const segment = segments[index]
  const [checking, setChecking] = useState(false)
  const [review, setReview] = useState<TutoringAnswer['readingReview'] | undefined>(undefined), [recordingVersion, setRecordingVersion] = useState(0), [previous, setPrevious] = useState<Recording | undefined>(undefined)
  const [answer, setAnswer] = useState(restored.draft?.answer ?? ''), [recording, setRecording] = useState<Recording | undefined>(undefined)
  const [recordingNow, setRecordingNow] = useState(false), [asking, setAsking] = useState(false), [pending, setPending] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState('')
  const player = useRef<HTMLAudioElement | null>(null), recorder = useRef<MediaRecorder | undefined>(undefined), stream = useRef<MediaStream | undefined>(undefined)
  const alive = useRef(true), busy = useRef(false), acquiring = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const request = useRef<{ payload: string; id: string } | undefined>(!staleDraft ? restored.draft?.request : undefined)
  function replaceRecording(value: Recording | undefined) {
    setChecking(false); setPrevious(value ? recording : undefined); setRecording(value); setReview(undefined); setRecordingVersion(version => version + 1)
  }
  useEffect(() => {
    let active = true
    const id = restored.draft?.receipt
    if (!id || !confirmReceipt || staleDraft) { setHydrated(true); return }
    void confirmReceipt(id).then(accepted => { if (active) { setSent(accepted); if (accepted) setLostRecording(false) } }).catch(() => { if (active) setDraftError(true) }).finally(() => { if (active) setHydrated(true) })
    return () => { active = false }
  }, [storageKey])
  useEffect(() => {
    if (!storageKey || !hydrated || stale) return
    try { saveListeningDraft(storageKey, { revision: transcript?.revision ?? 0, index, answer, hadRecording: !!recording || lostRecording, ...(request.current && !recording && !lostRecording ? { request: request.current } : {}), ...(receipt.current ? { receipt: receipt.current } : {}) }) }
    catch { setDraftError(true) }
  }, [storageKey, hydrated, stale, index, answer, recording, sent, pending, lostRecording, transcript?.revision])
  useEffect(() => {
    if ((!recording || sent) && !recordingNow) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [recording, sent, recordingNow])
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      clearTimeout(timer.current)
      if (recorder.current?.state === 'recording') recorder.current.stop()
      stream.current?.getTracks().forEach(track => track.stop())
    }
  }, [])
  async function record() {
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
  const locked = checking || pending || asking || recordingNow || !hydrated || stale
  return <section className={css.card} aria-label={t('listeningPractice')}>
    <p>{t('listeningHelp')}</p>
    {storageKey && <p>{t('listeningDraftLocal')}</p>}
    {draftError && <p role="alert">{t('listeningDraftFailed')}</p>}
    {lostRecording && !sent && <p role="status">{t('listeningRecordingLost')}</p>}
    {stale && <div role="alert"><p>{t('listeningDraftStale')}</p>{!!segments.length && <select aria-label={t('learningChoose')} value={index} onChange={event => setIndex(Number(event.target.value))}>{segments.map((segment, number) => <option key={segment.id} value={number}>{number + 1} · {segment.text}</option>)}</select>}<Button size="sm" onClick={() => { setStale(false); request.current = undefined; receipt.current = undefined; setSent(false) }}>{t('listeningChooseAgain')}</Button></div>}
    {!segments.length && <p>{t('listeningWhole')}</p>}
    <audio ref={player} className={css.tutoringAudio} controls src={src} preload="metadata" aria-label={t('learningRecording')} loop={loop && !segment} onPlay={event => { if (segment && (event.currentTarget.currentTime < segment.start || event.currentTarget.currentTime >= segment.end)) event.currentTarget.currentTime = segment.start }} onTimeUpdate={event => {
      if (!segment || event.currentTarget.currentTime < segment.end) return
      if (!loop) event.currentTarget.pause()
      event.currentTarget.currentTime = segment.start
    }} />
    <div className={css.actions}>
      <label>{t('listeningSpeed')}<select defaultValue="1" onChange={event => { if (player.current) player.current.playbackRate = Number(event.target.value) }}>{[0.5, 0.75, 1, 1.25].map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label>
      <label><input type="checkbox" checked={loop} onChange={event => setLoop(event.target.checked)} />{t('listeningLoop')}</label>
      {!!segments.length && <><label>{t('listeningSentence')}<select value={index} disabled={locked || (!!answer || !!recording) && !sent} onChange={event => { const next = Number(event.target.value); setIndex(next); setAnswer(''); replaceRecording(undefined); setSent(false); receipt.current = undefined; if (player.current) { player.current.pause(); player.current.currentTime = segments[next]!.start } }}>{segments.map((item, number) => <option key={item.id} value={number}>{number + 1} · {item.start}–{item.end}s</option>)}</select></label><Button size="sm" variant="outline" onClick={() => setHidden(value => !value)}>{t(hidden ? 'listeningShow' : 'listeningHide')}</Button></>}
    </div>
    {segment && !hidden && <p>{segment.text}</p>}
    <label className={css.editor}>{t('listeningHeard')}<textarea maxLength={8000} disabled={pending || !hydrated} value={answer} onChange={event => { setAnswer(event.target.value); setSent(false); receipt.current = undefined }} /></label>
    <div className={css.actions}>
      <Button size="sm" variant="outline" disabled={checking || pending || asking || !hydrated || stale} onClick={() => { void record() }}>{t(recordingNow ? 'listeningStop' : asking ? 'listeningRequesting' : 'listeningRecord')}</Button>
      <label>{t('listeningUpload')}<input type="file" accept="audio/webm,audio/ogg,audio/mp4,audio/wav,audio/mpeg,.m4a" disabled={locked} onChange={event => {
        const file = event.target.files?.[0]
        if (!file) return
        setError(''); setAsking(true)
        void readRecording(file).then(value => { if (alive.current) { replaceRecording(value); setLostRecording(false); setSent(false); receipt.current = undefined } }).catch(() => { if (alive.current) setError(t('listeningFileFailed')) }).finally(() => { if (alive.current) setAsking(false) })
      }} /></label>
    </div>
    {recording && <><audio className={css.tutoringAudio} controls src={`data:${recording.mediaType};base64,${recording.data}`} aria-label={t('listeningReplay')} /><Button size="sm" variant="ghost" disabled={locked} onClick={() => { replaceRecording(undefined); setSent(false); receipt.current = undefined }}>{t('listeningDiscard')}</Button></>}
    {previous && <audio className={css.tutoringAudio} controls src={`data:${previous.mediaType};base64,${previous.data}`} aria-label={t('rrPrevious')} />}
    {recording && segment && checkReading && <ReadingReview key={recordingVersion} input={{ source: { kind: 'listening', requestId, segmentId: segment.id, transcriptRevision: transcript!.revision }, answer: '', recording }} check={checkReading} checking={setChecking} confirm={value => { setReview(value); setSent(false); receipt.current = undefined }} disabled={locked || sent} t={t} />}
    <div className={css.actions}><Button size="sm" disabled={locked || sent || (!answer.trim() && !recording)} onClick={() => {
      if (busy.current) return
      const input: TutoringAnswer = { source: { kind: 'listening', requestId, segmentId: segment?.id ?? '', transcriptRevision: transcript?.revision ?? 0 }, answer: answer.trim(), ...(recording ? { recording } : {}), ...(review ? { readingReview: review } : {}) }
      const payload = JSON.stringify(input)
      if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() }
      receipt.current = request.current.id
      if (storageKey) {
        try { saveListeningDraft(storageKey, { revision: transcript?.revision ?? 0, index, answer, hadRecording: !!recording, receipt: request.current.id, ...(!recording ? { request: request.current } : {}) }) }
        catch { setDraftError(true) }
      }
      busy.current = true; setPending(true); setError('')
      void submit(input, request.current.id).then(() => { if (alive.current) setSent(true) }).catch(reason => { if (alive.current) setError(reason instanceof Error ? reason.message : t('tutoringFailed')) }).finally(() => { busy.current = false; if (alive.current) setPending(false) })
    }}>{t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend')}</Button>
      {segment && index < segments.length - 1 && <Button size="sm" variant="outline" disabled={!sent || locked} onClick={() => { setIndex(index + 1); setAnswer(''); replaceRecording(undefined); setSent(false); receipt.current = undefined; setHidden(true); if (player.current) { player.current.pause(); player.current.currentTime = segments[index + 1]!.start } }}>{t('listeningNext')}</Button>}
    </div>
    {sent && <p role="status">{t('tutoringSaved')}</p>}{error && <p role="alert">{error}</p>}
  </section>
}
