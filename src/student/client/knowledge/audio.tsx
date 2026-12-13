import { TranscriptEditor } from '../learning-transcript.tsx'
/** Lesson recordings load only on request and share the library's authorized resource lifecycle. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import type { StudentSessionId } from '../../types.ts'
import type { KnowledgeBook, KnowledgeLesson, TranscriptSummary } from '../../knowledge/schema.ts'
import type { AudioTranscript, TranscriptCommand } from '../../knowledge/transcript.ts'
import type { TutoringSelection } from '../../tutoring/schema.ts'
import { audioBelongsToLesson, MAX_AUDIO_BYTES, type AudioUpload, type LessonAudio } from '../../knowledge/audio-schema.ts'
import { knowledgeAddress, type KnowledgeResource } from '../resource.ts'
import type { Translate } from './copy.ts'
import css from './library.module.css'

/** Authenticated mutations and application-owned feedback supplied by the client registration. */
export interface AudioActions {
  start?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  transcript?(sessionId: StudentSessionId, command: TranscriptCommand, signal?: AbortSignal): Promise<AudioTranscript | null>
  upload(sessionId: StudentSessionId, input: AudioUpload): Promise<void>
  remove(sessionId: StudentSessionId, bookId: string, audioId: string): Promise<void>
  notify(message: string, success: boolean): void
}
interface Props {
  book: KnowledgeBook; lesson: KnowledgeLesson; sessionId: StudentSessionId; t: Translate;
  useResource(address: string): ResourceSnapshot<KnowledgeResource>;
  actions?: AudioActions | undefined; refresh: number; retry(): void;
  focusAudioId?: string | undefined;
  focusSequence?: number | undefined;
}

function Recording({ recording, summary, managing, focused, ...props }: Props & { recording: LessonAudio; summary?: TranscriptSummary | undefined; managing: boolean; focused?: boolean }) {
  const { t, sessionId, actions, lesson } = props
  const [opened, setOpened] = useState(!!focused), [attempt, setAttempt] = useState(0), [removing, setRemoving] = useState(false), [confirmRemove, setConfirmRemove] = useState(false)
  useEffect(() => { if (focused) setOpened(true) }, [focused])
  const player = useRef<HTMLAudioElement>(null)
  const startRequest = useRef<string | undefined>(undefined), starting = useRef(false)
  const [pending, setPending] = useState(false)
  const [startError, setStartError] = useState('')
  const [transcript, setTranscript] = useState<AudioTranscript | null>(null)
  const [segmentId, setSegmentId] = useState(''), [loop, setLoop] = useState(false), [hideText, setHideText] = useState(false)
  const resource = props.useResource(opened ? knowledgeAddress(sessionId, { kind: 'audio', bookId: recording.bookId, audioId: recording.id, sha256: recording.sha256 }, props.refresh + attempt) : '')
  const src = resource.value?.kind === 'audio' ? `data:${resource.value.mediaType};base64,${resource.value.data}` : undefined
  const current = audioBelongsToLesson(recording, lesson)
  const readTranscript = actions?.transcript
  useEffect(() => {
    if (!opened || !readTranscript || focused) return
    const request = new AbortController()
    void readTranscript(sessionId, { action: 'read', bookId: recording.bookId, audioId: recording.id, sha256: recording.sha256 }, request.signal)
      .then(value => { if (!request.signal.aborted) setTranscript(previous => previous && previous.revision > (value?.revision ?? 0) ? previous : value) })
      .catch(() => {})
    return () => request.abort()
  }, [opened, readTranscript, sessionId, recording.bookId, recording.id, recording.sha256, focused])
  const segments = transcript?.state === 'reviewed' ? transcript.segments : []
  const selected = segments.find(segment => segment.id === segmentId)
  const summaryLabel = !summary || summary.state === 'none' ? t('audioTranscriptMissing') : summary.state === 'draft' ? t('audioTranscriptDraft') : summary.state === 'stale' ? t('audioTranscriptStale') : t('audioTranscriptReady').replace('{n}', String(summary.segments))
  return <div className={css.audioItem}>
    <div className={css.audioControls}><strong>{recording.title}</strong><small className={css.note}>{summaryLabel}</small><span className={css.note}>{Math.floor(recording.duration / 60)}:{String(Math.floor(recording.duration % 60)).padStart(2, '0')}</span>
      {actions && managing && (confirmRemove ? <><Button size="sm" variant="outline" disabled={removing} onClick={() => {
        setRemoving(true)
        void actions.remove(sessionId, recording.bookId, recording.id).then(() => { actions.notify(t('audioRemoved'), true); props.retry() }).catch(error => actions.notify(error instanceof Error ? error.message : t('audioFailed'), false)).finally(() => { setRemoving(false); setConfirmRemove(false) })
      }}>{t('audioRemoveConfirm')}</Button><Button size="sm" variant="ghost" disabled={removing} onClick={() => setConfirmRemove(false)}>{t('audioRemoveCancel')}</Button></>
        : <Button size="sm" variant="ghost" disabled={removing} onClick={() => setConfirmRemove(true)}>{t('audioRemove')}</Button>)}
    </div>
    {recording.description && <p className={css.audioDescription}>{recording.description}</p>}
    {!current && <p className={css.notice}>{t('audioStale')}</p>}
    <div className={css.audioControls}>
      {actions?.start && current && <Button size="sm" variant="outline" disabled={pending} onClick={() => {
        if (starting.current) return
        starting.current = true; startRequest.current ??= crypto.randomUUID(); setStartError(''); setPending(true)
        void actions.start!(sessionId, { kind: 'audio', bookId: recording.bookId, lessonId: lesson.id, indexSha256: props.book.index!.review.candidateSha256, audioId: recording.id, sha256: recording.sha256 }, startRequest.current).then(() => { startRequest.current = undefined }).catch(error => setStartError(error instanceof Error ? error.message : t('audioFailed'))).finally(() => { starting.current = false; setPending(false) })
      }}>{t('audioStart')}</Button>}
      {!opened && <Button size="sm" variant="outline" onClick={() => setOpened(true)}>{t('audioListen')}</Button>}
    </div>
    {startError && <p role="alert">{startError}</p>}
    {opened && <>
      {src && <><audio ref={player} controls preload="metadata" src={src} loop={loop && !selected} aria-label={recording.title} onError={() => actions?.notify(t('audioPlaybackFailed'), false)} onTimeUpdate={event => {
        const audio = event.currentTarget
        if (!selected || audio.currentTime < selected.end) return
        if (!loop) audio.pause()
        audio.currentTime = selected.start
      }} />
        <div className={css.audioControls}><label>{t('audioSpeed')}<select defaultValue="1" onChange={event => { if (player.current) player.current.playbackRate = Number(event.target.value) }}>{[0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label><label><input type="checkbox" checked={loop} onChange={event => setLoop(event.target.checked)} />{t('audioLoop')}</label></div>
        {!!segments.length && <div className={css.audioControls}>
          <label>{t('audioSentence')}<select value={selected?.id ?? ''} onChange={event => {
            const segment = segments.find(item => item.id === event.target.value)
            setSegmentId(segment?.id ?? '')
            if (!player.current) return
            player.current.pause()
            player.current.currentTime = segment?.start ?? 0
          }}><option value="">{t('audioWhole')}</option>{segments.map((segment, index) => <option key={segment.id} value={segment.id}>{hideText ? `${index + 1} · ${segment.start}–${segment.end}s` : segment.text}</option>)}</select></label>
          <label><input type="checkbox" checked={hideText} onChange={event => setHideText(event.target.checked)} />{t('audioHideText')}</label>
        </div>}
      </>}
      {resource.status === 'failed' ? <p role="alert">{resource.failure?.message ?? t('audioFailed')} <Button size="sm" variant="outline" onClick={() => setAttempt(value => value + 1)}>{t('retry')}</Button></p> : !src && <div className={css.loading} aria-label={t('audioLoading')} aria-busy="true"><span className={css.spinner} /></div>}
    </>}
    {opened && managing && readTranscript && <TranscriptEditor src={src} recording={recording} sessionId={sessionId} transcript={readTranscript} onChange={value => { setTranscript(value); setSegmentId('') }} t={t} defaultOpen={focused} focusSequence={props.focusSequence} />}
  </div>
}

/** Display recordings beside their lesson; importing does not create a course or assessment. */
export function LessonAudioPanel(props: Props) {
  const { book, lesson, t, actions, sessionId, focusAudioId } = props
  const recordings = book.audio?.filter(item => item.lessonId === lesson.id) ?? []
  const hasFocus = !!focusAudioId && recordings.some(item => item.id === focusAudioId)
  const [managing, setManaging] = useState(hasFocus)
  useEffect(() => { if (hasFocus) setManaging(true) }, [hasFocus, focusAudioId, props.focusSequence])
  const [editing, setEditing] = useState(false), [file, setFile] = useState<File | undefined>(undefined), [title, setTitle] = useState(''), [description, setDescription] = useState(''), [pending, setPending] = useState(false), [error, setError] = useState('')
  async function upload() {
    if (!actions || !file || !book.index || pending) return
    if (file.size > MAX_AUDIO_BYTES || !file.size) { setError(t('audioSize')); return }
    setPending(true); setError('')
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result.split(',')[1]!) : reject(new Error(t('audioFailed')))
        reader.onerror = () => reject(new Error(t('audioFailed')))
        reader.readAsDataURL(file)
      })
      await actions.upload(sessionId, { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256, filename: file.name, title: title.trim(), description: description.trim(), data })
      actions.notify(t('audioSaved'), true); setEditing(false); setFile(undefined); setTitle(''); setDescription(''); props.retry()
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('audioFailed')) }
    finally { setPending(false) }
  }
  return <section className={css.audioPanel} aria-label={t('audioTitle')}>
    <div className={css.audioControls}><h3>{t('audioTitle')}</h3>
      {actions && <Button size="sm" variant="ghost" aria-pressed={managing} onClick={() => { setManaging(value => { const next = !value; if (!next) setEditing(false); return next }) }} disabled={pending}>{t(managing ? 'audioManageDone' : 'audioManage')}</Button>}
      {actions && managing && <Button size="sm" variant="outline" onClick={() => setEditing(value => !value)} disabled={pending}>{t(editing ? 'audioCancel' : 'audioAdd')}</Button>}
    </div>
    <p className={css.note}>{t('audioHelp')}</p>
    {recordings.map(recording => <Recording key={recording.id} {...props} recording={recording} summary={book.transcripts?.[recording.id]} managing={managing} focused={focusAudioId === recording.id} />)}
    {managing && editing && <form className={css.audioForm} onSubmit={event => { event.preventDefault(); void upload() }}>
      <label>{t('audioFile')}<input type="file" accept=".m4a,.mp3,.wav" disabled={pending} onChange={event => { const selected = event.target.files?.[0]; setFile(selected); setTitle(selected?.name.replace(/\.[^.]+$/u, '') ?? ''); setError('') }} /></label>
      <label>{t('audioName')}<input maxLength={160} required value={title} disabled={pending} onChange={event => setTitle(event.target.value)} /></label>
      <label>{t('audioDescription')}<textarea maxLength={4000} value={description} disabled={pending} onChange={event => setDescription(event.target.value)} /></label>
      <Button type="submit" size="sm" disabled={pending || !file || !title.trim()}>{t(pending ? 'audioSaving' : 'audioSave')}</Button>
      {error && <p role="alert">{error}</p>}
    </form>}
  </section>
}
