/** Suggestions remain editor choices until the existing human-confirmation save. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { mistakeLinkKey, type Mistake, type MistakeLink } from '../mistakes/schema.ts'
import type { LinkSuggestion } from '../mistakes/suggestions.ts'
import type { Translate } from './mistakes-copy.ts'

/** Display bounded, cancellable suggestions beside the current association editor.
 * @param props - Unsaved question, source reader, choice callback and locale.
 * @returns Evidence excerpts and explicit selection controls.
 */
export function MistakeSuggestions({ question, revision, suggest, choose, preview, t }: {
  question: Mistake; revision: number
  suggest(question: Mistake, revision: number, signal: AbortSignal): Promise<LinkSuggestion[]>
  choose(link: MistakeLink): void
  preview(link: MistakeLink): React.ReactNode
  t: Translate
}) {
  const [rows, setRows] = useState<LinkSuggestion[] | undefined>(undefined), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const controller = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => controller.current?.abort(), [])
  return <section>
    <p>{t('suggestHelp')}</p>
    <Button size="sm" variant="outline" disabled={busy || !question.stem.trim()} onClick={() => {
      if (controller.current && !controller.current.signal.aborted) return
      const task = new AbortController(); controller.current = task; setBusy(true); setError('')
      void suggest(question, revision, task.signal).then(value => { if (!task.signal.aborted) setRows(value) }).catch(reason => { if (!task.signal.aborted) setError(reason instanceof Error ? reason.message : t('readFailed')) }).finally(() => { if (!task.signal.aborted) setBusy(false); task.abort() })
    }}>{t('suggestLinks')}</Button>
    {busy && <Button size="sm" variant="ghost" onClick={() => { controller.current?.abort(); setBusy(false) }}>{t('cancel')}</Button>}
    {error && <p role="alert">{error}</p>}
    {rows && !rows.length && <p>{t('suggestEmpty')}</p>}
    {rows?.map((row, i) => <article key={i}>
      {preview(row.link)}
      <blockquote>{row.quote}</blockquote><p>{row.reason}</p>
      <Button size="sm" disabled={question.links.length >= 20 || question.links.some(link => mistakeLinkKey(link) === mistakeLinkKey(row.link))} onClick={() => choose(row.link)}>{t('link')}</Button>
    </article>)}
  </section>
}
