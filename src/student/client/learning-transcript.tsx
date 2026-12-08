/** Review a timestamp transcript next to its original audio; edits always create a new draft. */
import { useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { AudioTranscript, TranscriptCommand } from '../learning/activity-schema.ts'
import type { LessonAudio, StudentSessionId } from '../types.ts'
import type { LearningActions } from './learning-actions.ts'
import type { Translate } from './knowledge/copy.ts'
import css from './learning.module.css'

export function TranscriptEditor({ recording, sessionId, transcript, t }: { recording: LessonAudio; sessionId: StudentSessionId; transcript: LearningActions['transcript']; t: Translate }) {
  const [open, setOpen] = useState(false), [value, setValue] = useState<AudioTranscript | null>(null), [body, setBody] = useState(''), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const request = useRef<{ key: string; id: string }>(), lock = useRef(false)
  const binding = { bookId: recording.bookId, audioId: recording.id, sha256: recording.sha256 }
  async function run(command: TranscriptCommand) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      const result = await transcript(sessionId, command)
      setValue(result)
      const text = result?.segments.map(s => `${s.start} | ${s.end} | ${s.text}`).join('\n') ?? ''
      setBody(text); setSaved(text); setOpen(true); request.current = undefined
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('learningTranscriptInvalid')) }
    finally { lock.current = false; setBusy(false) }
  }
  function save(review: boolean) {
    const key = JSON.stringify([review, body, value?.revision ?? 0])
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    if (review) { void run({ ...binding, action: 'review', revision: value!.revision, requestId: request.current.id }); return }
    try {
      const segments = body.split('\n').filter(line => line.trim()).map((line, i) => {
        const match = /^\s*(\d+(?:\.\d+)?)\s*\|\s*(\d+(?:\.\d+)?)\s*\|\s*(.+)$/u.exec(line)
        if (!match) throw new Error(t('learningTranscriptInvalid'))
        return { id: value?.segments[i]?.id ?? `sentence-${i + 1}`, start: Number(match[1]), end: Number(match[2]), text: match[3]!.trim() }
      })
      void run({ ...binding, action: 'save', revision: value?.revision ?? 0, requestId: request.current.id, segments })
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('learningTranscriptInvalid')) }
  }
  return <div className={css.editor}>
    <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (open) setOpen(false); else void run({ ...binding, action: 'read' }) }}>{t(open ? 'learningCancel' : 'learningTranscriptEdit')}</Button>
    {open && <><p>{t('learningTranscriptFormat')}</p><label>{t('learningSentence')}<textarea rows={8} value={body} disabled={busy} maxLength={100000} onChange={e => setBody(e.target.value)} /></label><div className={css.actions}><Button size="sm" disabled={busy || !body.trim() || (body === saved && value?.state !== 'reviewed')} onClick={() => save(false)}>{t('learningTranscriptSave')}</Button><Button size="sm" variant="outline" disabled={busy || !value || value.state !== 'draft' || body !== saved} onClick={() => save(true)}>{t('learningTranscriptReview')}</Button></div>{value?.state === 'reviewed' && body === saved && <p role="status">{t('learningTranscriptReviewed')}</p>}</>}
    {error && <p role="alert">{error}</p>}
  </div>
}
