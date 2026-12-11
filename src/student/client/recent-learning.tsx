/** Recent native evidence is loaded on demand and never interpreted as a grade. */
import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudentSessionId } from '../types.ts'
import type { RecentEntry } from '../tutoring/recent.ts'
import type { Translate } from './locales.ts'
import css from './learning.module.css'

/** Application callbacks keep session navigation and cancellation outside presentation. */
export interface RecentActions {
  read(sessionId: StudentSessionId, signal: AbortSignal): Promise<{ rows: (RecentEntry & { sessionId: StudentSessionId })[]; partial: boolean }>
  open(sessionId: StudentSessionId): Promise<void>
}
/** Show excerpts with a link to complete original messages and audio.
 * @param props - Authorized reader, current session and locale.
 * @returns Bounded list preserving loaded content during a refresh failure.
 */
export function RecentLearning({ sessionId, active, actions, t }: { sessionId: StudentSessionId; active: boolean; actions: RecentActions; t: Translate }) {
  const [open, setOpen] = useState(false), [refresh, setRefresh] = useState(0)
  const [data, setData] = useState<Awaited<ReturnType<RecentActions['read']>> | undefined>(undefined), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open || !active) return
    const controller = new AbortController()
    setBusy(true); setError('')
    void actions.read(sessionId, controller.signal).then(value => { if (!controller.signal.aborted) setData(value) }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : t('recentFailed')) }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [open, active, refresh, sessionId, actions, t])
  return <section className={css.panel}>
    <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(value => !value)}>{t('recentTitle')}</Button>
    {open && <><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRefresh(value => value + 1)}>{t('learningRefresh')}</Button>
      {busy && <div aria-busy="true" aria-label={t('recentTitle')}>…</div>}
      {error && <p role="alert">{error}</p>}{data?.partial && <p role="status">{t('recentPartial')}</p>}
      {!busy && data && !data.rows.length && <p>{t('recentEmpty')}</p>}
      {data?.rows.map(row => <details className={css.card} key={row.sessionId + '/' + row.id}>
        <summary>{row.title || t('recentLegacy')} · {new Date(row.at).toLocaleString()}</summary>
        {row.question && <p>{t('tutorQuestion')}: {row.question}</p>}
        {row.answer && <p>{t('contentAnswer')}: {row.answer}</p>}
        {row.recording && <p>{t('recentRecording')}</p>}
        {row.feedback && <p>{t('recentFeedback')}: {row.feedback}</p>}
        {!row.id && <p>{t('recentLegacy')}</p>}
        <Button size="sm" onClick={() => { void actions.open(row.sessionId).catch(reason => setError(reason instanceof Error ? reason.message : t('recentFailed'))) }}>{t('recentOpen')}</Button>
      </details>)}</>}
  </section>
}
