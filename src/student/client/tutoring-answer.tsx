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
export function TutoringAnswerForm({ callId, children, submit, t, defaultCollapsed = false, autoSubmitFromFrame = false }: { callId: string; children: ReactNode; submit?: SubmitTutoringAnswer; t: Translate; defaultCollapsed?: boolean; autoSubmitFromFrame?: boolean }) {
  const container = useRef<HTMLDivElement>(null)
  const submitButton = useRef<HTMLButtonElement>(null)
  const [answer, setAnswer] = useState(''), [question, setQuestion] = useState('')
  const [open, setOpen] = useState(!defaultCollapsed)
  const [captured, setCaptured] = useState(false)
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false)
  const request = useRef<{ payload: string; id: string } | undefined>(undefined), busy = useRef(false)
  const submitRef = useRef(submit)
  submitRef.current = submit

  function sendAnswer(nextQuestion: string, nextAnswer: string, expandOnError = false) {
    const fn = submitRef.current
    if (!fn || busy.current || !nextAnswer.trim()) return
    const input: TutoringAnswer = { source: { kind: 'aid', callId, question: nextQuestion }, answer: nextAnswer.trim() }
    const payload = JSON.stringify(input)
    if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() }
    busy.current = true; setPending(true); setError('')
    void fn(input, request.current.id)
      .then(() => { setSent(true); if (autoSubmitFromFrame && defaultCollapsed) setOpen(false) })
      .catch(reason => {
        setError(reason instanceof Error ? reason.message : t('tutoringFailed'))
        if (expandOnError) setOpen(true)
      })
      .finally(() => { busy.current = false; setPending(false) })
  }

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (busy.current || !Array.from(document.querySelectorAll('iframe')).some(frame => frame.dataset.openmaicCall === callId && frame.contentWindow === event.source)) return
      const data: unknown = event.data
      if (!data || typeof data !== 'object' || !('type' in data) || data.type !== 'dsh-openmaic:answer' || !('token' in data) || data.token !== callId || !('answer' in data) || typeof data.answer !== 'string' || !data.answer.trim() || data.answer.length > 8000 || !('question' in data) || typeof data.question !== 'string' || data.question.length > 2000) return
      setAnswer(data.answer); setQuestion(data.question); setCaptured(true); setSent(false); setError('')
      if (autoSubmitFromFrame && submitRef.current) {
        sendAnswer(data.question, data.answer, true)
        return
      }
      setOpen(true)
      requestAnimationFrame(() => submitButton.current?.focus())
    }
    addEventListener('message', receive)
    return () => removeEventListener('message', receive)
  }, [callId, autoSubmitFromFrame])

  return <div ref={container}>{children}{submit && (open ? <form className={css.editor + (captured && !sent ? ' ' + css.editorReady : '')} onSubmit={event => {
    event.preventDefault()
    sendAnswer(question, answer)
  }}>
    {question && <p className={css.listeningMeta}>{question}</p>}
    <label>{t('tutoringAnswer')}<textarea maxLength={8000} value={answer} disabled={pending} onChange={event => { setAnswer(event.target.value); setSent(false) }} /></label>
    <div className={css.actions}><Button ref={submitButton} type="submit" size="sm" variant={sent ? 'outline' : 'primary'} disabled={pending || sent || !answer.trim()}>{t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend')}</Button>{defaultCollapsed && !answer.trim() && <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>{t('tutoringHideAnswer')}</Button>}</div>
    {sent && <p role="status">{t('tutoringSaved')}</p>}{error && <p role="alert">{error}</p>}
  </form> : <div className={css.actions} style={{ marginTop: 8 }}>
    {pending && <span className={css.listeningMeta} role="status">{t('tutoringSending')}</span>}
    {sent && <span className={css.listeningMeta} role="status">{t('tutoringSaved')}</span>}
    {error && <span role="alert">{error}</span>}
    <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(true)}>{t('tutoringOpenAnswer')}</Button>
  </div>)}</div>
}
