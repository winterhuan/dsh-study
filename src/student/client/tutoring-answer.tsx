import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TutoringAnswer } from '../tutoring/answer.ts'
import type { Translate } from './locales.ts'
import css from './learning.module.css'

/** Authorized admission supplied by the slot registration. */
export type SubmitTutoringAnswer = (answer: TutoringAnswer, requestId: string) => Promise<void>

/** Keep the draft on failure and reuse the request identity for unchanged retries.
 * @param props - Teaching source, localized labels and native admission callback.
 * @returns An answer form beside its teaching aid.
 */
export function TutoringAnswerForm({ callId, children, submit, t, defaultCollapsed = false }: { callId: string; children: ReactNode; submit?: SubmitTutoringAnswer; t: Translate; defaultCollapsed?: boolean }) {
  const container = useRef<HTMLDivElement>(null)
  const [answer, setAnswer] = useState(''), [question, setQuestion] = useState('')
  const [open, setOpen] = useState(!defaultCollapsed)
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false)
  const request = useRef<{ payload: string; id: string } | undefined>(undefined), busy = useRef(false)
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (busy.current || !Array.from(document.querySelectorAll('iframe')).some(frame => frame.dataset.openmaicCall === callId && frame.contentWindow === event.source)) return
      const data: unknown = event.data
      if (!data || typeof data !== 'object' || !('type' in data) || data.type !== 'dsh-openmaic:answer' || !('token' in data) || data.token !== callId || !('answer' in data) || typeof data.answer !== 'string' || !data.answer.trim() || data.answer.length > 8000 || !('question' in data) || typeof data.question !== 'string' || data.question.length > 2000) return
      setAnswer(data.answer); setQuestion(data.question); setOpen(true); setSent(false); setError('')
    }
    addEventListener('message', receive)
    return () => removeEventListener('message', receive)
  }, [callId])
  return <div ref={container}>{children}{submit && (open ? <form className={css.editor} onSubmit={event => {
    event.preventDefault()
    if (busy.current || !answer.trim()) return
    const input: TutoringAnswer = { source: { kind: 'aid', callId, question }, answer: answer.trim() }
    const payload = JSON.stringify(input)
    if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() }
    busy.current = true; setPending(true); setError('')
    void submit(input, request.current.id).then(() => setSent(true)).catch(reason => setError(reason instanceof Error ? reason.message : t('tutoringFailed'))).finally(() => { busy.current = false; setPending(false) })
  }}>
    {question && <p>{question}</p>}
    <label>{t('tutoringAnswer')}<textarea maxLength={8000} value={answer} disabled={pending} onChange={event => { setAnswer(event.target.value); setSent(false) }} /></label>
    <div className={css.actions}><Button type="submit" size="sm" disabled={pending || sent || !answer.trim()}>{t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend')}</Button>{defaultCollapsed && !answer.trim() && <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>{t('tutoringHideAnswer')}</Button>}</div>
    {sent && <p role="status">{t('tutoringSaved')}</p>}{error && <p role="alert">{error}</p>}
  </form> : <div className={css.actions} style={{ marginTop: 8 }}><Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>{t('tutoringOpenAnswer')}</Button></div>)}</div>
}
