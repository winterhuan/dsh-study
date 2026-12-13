/** Review a timestamp transcript next to its original audio; edits always create a new draft. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AudioTranscript, TranscriptCommand } from '../knowledge/transcript.ts'
import type { LessonAudio, StudentSessionId } from '../types.ts'
import type { Translate } from './knowledge/copy.ts'
import css from './learning.module.css'

export function TranscriptEditor({ recording, sessionId, transcript, onChange, t, src, defaultOpen = false, focusSequence }: {
  focusSequence?: number | undefined
  src?: string | undefined
  recording: LessonAudio
  sessionId: StudentSessionId
  transcript(sessionId: StudentSessionId, command: TranscriptCommand, signal?: AbortSignal): Promise<AudioTranscript | null>
  onChange(value: AudioTranscript | null): void
  t: Translate
  defaultOpen?: boolean | undefined
}) {
  const [open, setOpen] = useState(false), [value, setValue] = useState<AudioTranscript | null>(null), [body, setBody] = useState(''), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [checked, setChecked] = useState<number[]>([])
  const player = useRef<HTMLAudioElement | null>(null), boundary = useRef<number | undefined>(undefined), controller = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => { controller.current?.abort(); controller.current = undefined }, [])
  useEffect(() => { const audio = player.current; return () => { audio?.pause(); boundary.current = undefined } }, [open, src])
  const request = useRef<{ key: string; id: string } | undefined>(undefined)
  const binding = { bookId: recording.bookId, audioId: recording.id, sha256: recording.sha256 }
  useEffect(() => {
    if (defaultOpen && !open) void run({ ...binding, action: 'read' })
  }, [defaultOpen, focusSequence])
  async function run(command: TranscriptCommand) {
    if (controller.current) return
    setBusy(true); setError('')
    const task = new AbortController(); controller.current = task
    try {
      const result = await transcript(sessionId, command, task.signal)
      if (task.signal.aborted) return
      onChange(result)
      setValue(result)
      const text = result?.segments.map(s => `${s.start} | ${s.end} | ${s.text}`).join('\n') ?? ''
      setBody(text); setSaved(text); setChecked([]); setOpen(true); request.current = undefined
    } catch (reason) { if (!task.signal.aborted) setError(reason instanceof Error ? reason.message : t('audioTranscriptInvalid')) }
    finally { if (controller.current === task) { controller.current = undefined; setBusy(false) } }
  }
  function save(review: boolean) {
    const key = JSON.stringify([review, body, value?.revision ?? 0])
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    if (review) { void run({ ...binding, action: 'review', revision: value!.revision, requestId: request.current.id }); return }
    try {
      const segments = body.split('\n').filter(line => line.trim()).map((line, i) => {
        const match = /^\s*(\d+(?:\.\d+)?)\s*\|\s*(\d+(?:\.\d+)?)\s*\|\s*(.+)$/u.exec(line)
        if (!match) throw new Error(t('audioTranscriptInvalid'))
        return { id: value?.segments[i]?.id ?? `sentence-${i + 1}`, start: Number(match[1]), end: Number(match[2]), text: match[3]!.trim() }
      })
      void run({ ...binding, action: 'save', revision: value?.revision ?? 0, requestId: request.current.id, segments })
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('audioTranscriptInvalid')) }
  }
  const rows = body.split('\n').filter(line => line.trim())
  function timing(index: number, field: 'start' | 'end') {
    if (!player.current) return
    const cells = rows[index]!.split('|').map(cell => cell.trim())
    if (cells.length < 3) return
    cells[field === 'start' ? 0 : 1] = String(Math.round(player.current.currentTime * 100) / 100)
    setChecked(previous => previous.filter(number => number !== index))
    setBody(rows.map((row, i) => i === index ? cells.join(' | ') : row).join('\n'))
  }
  function preview(index: number) {
    const cells = rows[index]?.split('|') ?? [], start = Number(cells[0]), end = Number(cells[1])
    if (!player.current || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > recording.duration) { setError(t('audioTranscriptInvalid')); return }
    player.current.currentTime = start; boundary.current = end
    void player.current.play().catch(() => setError(t('audioPlaybackFailed')))
  }
  return <div className={css.editor}>
    <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (open) { player.current?.pause(); boundary.current = undefined; setOpen(false) } else void run({ ...binding, action: 'read' }) }}>{t(open ? 'audioCancel' : 'audioTranscript')}</Button>
    {open && <>
      <p>{t('audioGenerateHelp')}</p>
      <div className={css.actions}><Button size="sm" disabled={busy || body !== saved} onClick={() => {
        const key = JSON.stringify(['generate', value?.revision ?? 0])
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
        void run({ ...binding, action: 'generate', revision: value?.revision ?? 0, requestId: request.current.id })
      }}>{t('audioGenerate')}</Button>{busy && <Button size="sm" variant="outline" onClick={() => controller.current?.abort()}>{t('audioAbort')}</Button>}</div>
      {src && <audio ref={player} controls src={src} aria-label={t('audioPreview')} onTimeUpdate={event => { if (boundary.current !== undefined && event.currentTarget.currentTime >= boundary.current) { event.currentTarget.pause(); boundary.current = undefined } }} />}
      <p role="status">{t('audioCheckProgress').replace('{m}', String(checked.length)).replace('{n}', String(rows.length))}</p>
      {src && rows.map((row, i) => <div className={css.actions} key={i}><span>{i + 1}{checked.includes(i) ? ' ✓' : ''}</span><label>{t('audioQuickText')} {i + 1}<input value={row.split('|').slice(2).join('|').replace(/^\s+/u, '')} disabled={busy} onChange={event => {
        const cells = row.split('|')
        setBody(rows.map((old, number) => number === i ? cells.slice(0, 2).map(cell => cell.trim()).join(' | ') + ' | ' + event.target.value : old).join('\n'))
        setChecked(previous => previous.filter(number => number !== i))
      }} /></label><Button size="sm" variant="outline" disabled={busy} onClick={() => preview(i)}>{t('audioPreview')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => timing(i, 'start')}>{t('audioMarkStart')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => timing(i, 'end')}>{t('audioMarkEnd')}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => { setChecked(previous => previous.includes(i) ? previous : [...previous, i]); if (i + 1 < rows.length) preview(i + 1) }}>{t('audioCheckNext')}</Button>{value?.segments[i]?.note && <p>{value.segments[i]!.note}</p>}</div>)}
      <label>{t('audioTranscriptFormat')}<textarea rows={8} value={body} disabled={busy} maxLength={100000} onChange={e => { setBody(e.target.value); setChecked([]) }} /></label><div className={css.actions}><Button size="sm" disabled={busy || !body.trim() || (body === saved && value?.state !== 'reviewed')} onClick={() => save(false)}>{t('audioTranscriptSave')}</Button><Button size="sm" variant="outline" disabled={busy || !value || value.state !== 'draft' || body !== saved} onClick={() => save(true)}>{t('audioTranscriptReview')}</Button></div>{value?.state === 'reviewed' && body === saved && <p role="status">{t('audioTranscriptReviewed')}</p>}</>}
    {error && <p role="alert">{error}</p>}
  </div>
}
