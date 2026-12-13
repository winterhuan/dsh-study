/** Explicit local recognition stays separate from the learner's listening answer. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TutoringAnswer } from '../tutoring/answer.ts'
import type { Translate } from './locales.ts'
import { diffLearnerText } from './text-diff.ts'
import css from './learning.module.css'
import workbench from './workbench.module.css'

/** Local recognition callback accepts an exact listening source and cancellation. */
export type CheckReading = (answer: TutoringAnswer, signal: AbortSignal) => Promise<{ reference: string; text: string }>

/** Keep recognition local to this recording; unmount cancels work and discards its draft. */
export function ReadingReview({ input, check, confirm, checking, disabled, auto = false, t }: { input: TutoringAnswer; check: CheckReading; confirm(value: TutoringAnswer['readingReview']): void; checking(value: boolean): void; disabled: boolean; auto?: boolean; t: Translate }) {
  const [draft, setDraft] = useState<{ reference: string; text: string } | undefined>(undefined), [text, setText] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const request = useRef<AbortController | undefined>(undefined), started = useRef(false)
  useEffect(() => () => { request.current?.abort() }, [])
  async function start() {
    if (request.current) return
    const controller = new AbortController(); request.current = controller
    setBusy(true); checking(true); setError('')
    try {
      const result = await check(input, controller.signal)
      if (controller.signal.aborted) return
      setDraft(result); setText(result.text); setConfirmed(false); confirm(undefined)
    } catch (reason) { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : t('rrFailed')) }
    finally { if (request.current === controller) { request.current = undefined; setBusy(false); checking(false) } }
  }
  useEffect(() => {
    if (!auto || started.current || disabled) return
    started.current = true
    void start()
  }, [auto, disabled])
  return <section className={css.card} aria-label={t('rrTitle')}>
    <p>{t('rrHelp')}</p>
    <div className={css.actions}><Button size="sm" variant="outline" disabled={disabled || busy} onClick={() => { void start() }}>{t('rrCheck')}</Button>
      {busy && <Button size="sm" variant="ghost" onClick={() => { request.current?.abort(); request.current = undefined; setBusy(false); checking(false) }}>{t('rrCancel')}</Button>}
    </div>
    {busy && <div className={workbench.loading} aria-busy="true" aria-label={t('rrCheck')}><span /></div>}
    {error && <p role="alert">{error}</p>}
    {draft && <>
      <label className={css.editor}>{t('rrReference')}<p>{draft.reference}</p></label>
      <details><summary>{t('rrRaw')}</summary><p>{draft.text}</p></details>
      <label className={css.editor}>{t('rrDraft')}<textarea value={text} maxLength={2000} disabled={disabled || busy} onChange={event => { setText(event.target.value); setConfirmed(false); confirm(undefined) }} /></label>
      <p>{t('rrDifference')}</p><p className={css.diffText} aria-label={t('rrDifference')}>{diffLearnerText(draft.reference, text).map((part, index) => part.added ? <ins key={index}>{part.value}</ins> : part.removed ? <del key={index}>{part.value}</del> : <span key={index}>{part.value}</span>)}</p>
      <p>{t('rrLegend')}</p>
      <Button size="sm" variant="outline" disabled={disabled || busy || confirmed || !text.trim()} onClick={() => { confirm({ recognized: draft.text, text: text.trim() }); setConfirmed(true) }}>{t(confirmed ? 'rrConfirmed' : 'rrConfirm')}</Button>
    </>}
  </section>
}
