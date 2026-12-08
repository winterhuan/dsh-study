/** Source, question and attempt cards extend the existing conversation without replacing its composer. */
import { useCallback, useMemo, useRef, useState } from 'react'
import { z } from 'zod'
import { Button, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentSessionId } from '../types.ts'
import { activitySchema, type ActivityCheckpoint, type ActivityQuestion, type LearningActivityView, type LearningCommand } from '../learning/activity-schema.ts'
import type { LearningActions } from './learning-actions.ts'
import type { Translate } from './locales.ts'
import { studentResourceAddress } from './resource.ts'
import { learningAssetAddress } from './learning-asset.ts'
import { LearningAudio } from './learning-audio.tsx'
import { answerDocument, frameAnswer } from './learning-frame.ts'
import css from './learning.module.css'

type Runtime = Pick<PropsRuntime<'student.desk'>, 'useResource'>
type Props = Runtime & { sessionId: StudentSessionId; id: string; questionId?: string | undefined; attemptId?: string | undefined; summary?: boolean | undefined; material?: boolean | undefined; api: LearningActions; t: Translate }
const viewSchema = z.object({ activity: activitySchema, sourceState: z.enum(['current', 'changed', 'missing']), delivery: z.array(z.object({ id: z.string(), state: z.enum(['pending', 'delivered']) })) })

export function LearningCard(props: Props) {
  const [refresh, setRefresh] = useState(0)
  const resource = props.useResource<'student'>(studentResourceAddress(props.sessionId, { kind: 'learning-activity', id: props.id }) + `&refresh=${refresh}`)
  const parsed = viewSchema.safeParse(resource.value?.data)
  if (!parsed.success) return <div className={css.card}>{resource.failure ? <p role="alert">{resource.failure.message}<Button onClick={() => setRefresh(v => v + 1)}>{props.t('learningRefresh')}</Button></p> : <div className={css.loading} aria-busy="true"><span /></div>}</div>
  return <CardEditor key={JSON.stringify([props.sessionId, parsed.data.activity.owner, props.id, props.questionId, props.attemptId])} {...props} incoming={parsed.data} failure={resource.failure?.message} reload={() => setRefresh(v => v + 1)} />
}
function Picture({ sessionId, id, hash, label, useResource, t }: Runtime & { sessionId: StudentSessionId; id: string; hash: string; label: string; t: Translate }) {
  const [open, setOpen] = useState(false)
  const value = useResource<'student-learning-asset'>(open ? learningAssetAddress(sessionId, id, hash) : '')
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>{label}</summary>{open && (value.value ? <img src={`data:${value.value.mediaType};base64,${value.value.data}`} alt={label} /> : <p>{value.failure?.message ?? t('menuLoading')}</p>)}</details>
}
function QuestionFrame({ question, checkpoint, submit, change, t }: { question: ActivityQuestion; checkpoint: ActivityCheckpoint; submit(answer: string | string[], requestId?: string): Promise<void>; change(answer: string | string[]): void; t: Translate }) {
  const callbacks = useRef({ submit, change, question }); callbacks.current = { submit, change, question }
  // The document identity is the Host-issued card instance, never its saving status.
  const initial = useRef(checkpoint)
  const document = useMemo(() => answerDocument(question, initial.current, t), [question.instance, t])
  const release = useRef<(() => void) | undefined>(undefined)
  const bind = useCallback((frame: HTMLIFrameElement | null) => {
    release.current?.()
    release.current = undefined
    if (!frame) return
    const receive = (event: MessageEvent) => {
      const message = frameAnswer(event, frame, callbacks.current.question)
      if (!message) return
      if (message.action === 'draft') { callbacks.current.change(message.answer); return }
      void callbacks.current.submit(message.answer, message.requestId).then(() => frame.contentWindow?.postMessage({ type: 'student-answer-result', instance: message.instance, nonce: message.nonce, saved: true }, '*'), () => frame.contentWindow?.postMessage({ type: 'student-answer-result', instance: message.instance, nonce: message.nonce, saved: false }, '*'))
    }
    window.addEventListener('message', receive)
    release.current = () => window.removeEventListener('message', receive)
  }, [])
  return <iframe key={question.instance} ref={bind} className={css.frame} title={question.prompt} srcDoc={document} sandbox="allow-scripts" referrerPolicy="no-referrer" />
}

function CardEditor({ incoming, failure, reload, ...props }: Props & { incoming: LearningActivityView; failure: string | undefined; reload(): void }) {
  const { sessionId, api, t, useResource } = props
  const [override, setOverride] = useState<LearningActivityView>()
  const view = override && override.activity.revision >= incoming.activity.revision ? override : incoming
  const activity = view.activity, cp = activity.checkpoint
  const [draft, setDraft] = useState<ActivityCheckpoint | undefined>(() => props.attemptId || props.summary ? undefined : api.recover(activity))
  const draftRef = useRef(draft); draftRef.current = draft
  const checkpoint = draft ?? cp, [busy, setBusy] = useState(false), [error, setError] = useState(''), [saving, setSaving] = useState(false)
  const locked = useRef(false), last = useRef<LearningCommand | undefined>(undefined)
  const question = activity.questions.find(q => q.id === (props.questionId ?? (props.material && activity.source.original ? activity.questions[0]?.id : undefined)))
  const attempt = activity.attempts.find(a => a.id === props.attemptId)
  const active = activity.state === 'active', editable = active && !!question && question.id === cp.questionId && question.accepting
  const saved = (value: LearningActivityView) => {
    setOverride(value); setSaving(false)
    if (JSON.stringify(draftRef.current) === JSON.stringify(value.activity.checkpoint)) { draftRef.current = undefined; setDraft(undefined) }
  }
  function change(value: ActivityCheckpoint) {
    if (!active) return
    draftRef.current = value; setDraft(value); setSaving(true); setError('')
    api.schedule(activity, value, saved, reason => { setSaving(false); setError(reason.message) })
  }
  async function run(command: LearningCommand, retry = false) {
    if (locked.current) throw new Error(t('learningSaving'))
    locked.current = true; setBusy(true); setError('')
    const request = retry && last.current ? last.current : command
    last.current = request
    try {
      const result = await api.command(sessionId, request)
      if ('activity' in result) saved(result)
      if (request.action === 'answer' || request.action === 'retry' || request.action === 'checkpoint') { setDraft(undefined); draftRef.current = undefined }
      last.current = undefined
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')); throw reason }
    finally { locked.current = false; setBusy(false) }
  }
  const act = (command: LearningCommand) => { void run(command).catch(() => {}) }
  const common = () => ({ id: activity.id, requestId: crypto.randomUUID(), revision: activity.revision })
  async function submit(answer: string | string[], requestId?: string, skipped = false) {
    if (!question) return
    await run({ ...common(), requestId: requestId ?? (last.current?.action === 'answer' ? last.current.requestId : crypto.randomUUID()), action: 'answer', questionId: question.id, questionRevision: question.revision, instance: question.instance, nonce: question.nonce, answer, skipped })
  }
  function answerChange(answer: string | string[]) { change({ ...checkpoint, ...(typeof answer === 'string' ? { draft: answer } : { choices: answer }) }) }
  const text = (value: string) => <MarkdownText text={value} omitHtml labels={{ code: { copyLabel: t('learningCopy'), copiedLabel: t('learningCopied') }, footnotes: t('learningSource') }} pathImages={{ resolve: () => undefined }} />
  return <section className={css.card} id={`learning-${props.attemptId ?? props.questionId ?? props.id}`} tabIndex={-1} aria-label={activity.source.title}>
    <header className={css.actions}><h3>{activity.source.title}</h3><span className={css.muted}>{t(activity.state === 'paused' ? 'learningPaused' : activity.state === 'ended' ? 'learningEnded' : 'learningActive')}</span></header>
    {failure && <p role="alert">{failure}</p>}
    {props.material && <>
      {view.sourceState !== 'current' && <p role="status">{t(view.sourceState === 'changed' ? 'learningSourceChanged' : 'learningSourceMissing')} <Button size="sm" onClick={api.openKnowledge}>{t('learningNewVersion')}</Button></p>}
      <details open={!activity.source.original}><summary>{t('learningMaterial')}</summary>{text(activity.source.text)}{activity.source.images.map(image => <Picture key={image.hash} {...{ sessionId, useResource, t }} id={activity.id} {...image} />)}</details>
      {activity.source.original && <details><summary>{t('learningOriginal')}</summary>{text([activity.source.original.answer, activity.source.original.reference, activity.source.original.note].filter(Boolean).join('\n\n'))}</details>}
      {activity.source.audio && <LearningAudio {...{ activity, checkpoint, sessionId, useResource, change, t }} event={(kind, segmentId) => act({ ...common(), action: 'event', kind, ...(segmentId ? { segmentId } : {}) })} />}
      {!question && !activity.questions.length && <p>{t('learningQuestionWait')}</p>}
    </>}
    {question && !props.summary && <>
      {text(question.prompt)}
      {editable ? question.presentation === 'card' ? <QuestionFrame {...{ question, checkpoint, t, submit }} change={answerChange} /> : <div className={css.field}>
        {question.type === 'text' ? <label>{t('learningAnswer')}<textarea value={checkpoint.draft} maxLength={12000} disabled={busy} onChange={e => answerChange(e.target.value)} /></label> : <fieldset className={css.choices} disabled={busy}><legend>{t('learningAnswer')}</legend>{question.options.map(option => <label key={option.id}><input type={question.type === 'single' ? 'radio' : 'checkbox'} name={question.instance} checked={checkpoint.choices.includes(option.id)} onChange={e => answerChange(question.type === 'single' ? [option.id] : e.target.checked ? [...checkpoint.choices, option.id] : checkpoint.choices.filter(id => id !== option.id))} />{option.text}</label>)}</fieldset>}
        <Button disabled={busy || (question.type === 'text' ? !checkpoint.draft.trim() : !checkpoint.choices.length)} onClick={() => { void submit(question.type === 'text' ? checkpoint.draft : checkpoint.choices).catch(() => {}) }}>{t('learningSubmit')}</Button>
      </div> : <p className={css.muted}>{t(activity.state === 'paused' ? 'learningPaused' : question.accepting ? 'learningEnded' : 'learningSaved')}</p>}
      {editable && <div className={css.actions}>{question.hints.map((hint, i) => checkpoint.hints.includes(i) ? <p key={hint}>{hint}</p> : <Button key={hint} size="sm" variant="outline" disabled={busy} onClick={() => act({ ...common(), action: 'hint', questionId: question.id, hint: i })}>{t('learningHint')} {i + 1}</Button>)}<Button variant="ghost" size="sm" disabled={busy} onClick={() => { void submit('', undefined, true).catch(() => {}) }}>{t('learningSkip')}</Button></div>}
      {!question.accepting && active && question.id === cp.questionId && <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ ...common(), action: 'retry', questionId: question.id })}>{t('learningRetry')}</Button>}
    </>}
    {attempt && <>
      {text(activity.questions.find(q => q.id === attempt.questionId)?.prompt ?? '')}
      <p>{attempt.skipped ? t('learningSkipped') : `${t('learningAnswer')}：${Array.isArray(attempt.answer) ? attempt.answer.map(id => activity.questions.find(q => q.id === attempt.questionId)?.options.find(o => o.id === id)?.text ?? id).join('、') : attempt.answer}`}</p>
      <p className={css.muted}>{t(attempt.hints.length ? 'learningHintUsed' : 'learningIndependent')}</p>
      {attempt.feedback.map(f => <section key={f.id}><h3>{t(f.source === 'parent' ? 'learningParent' : 'learningFeedback')}</h3>{text(f.text)}{f.judgment === 'unknown' && <p>{t('learningUnknown')}</p>}</section>)}
      {!attempt.feedback.length && !attempt.skipped && <p role="status">{t('learningPending')}</p>}
      {!attempt.skipped && <details><summary>{t('learningParent')}</summary><p className={css.muted}>{t('learningConfirmHelp')}</p><div className={css.actions}>{(['resolved', 'needs-help'] as const).map(judgment => <Button key={judgment} size="sm" variant="outline" disabled={busy} onClick={() => act({ ...common(), action: 'confirm', attemptId: attempt.id, judgment, text: t(judgment === 'resolved' ? 'learningConfirmed' : 'learningNeedsHelp') })}>{t(judgment === 'resolved' ? 'learningConfirmed' : 'learningNeedsHelp')}</Button>)}</div></details>}
    </>}
    {props.summary && <><p>{t('learningSummary')}</p><p>{t('learningAttempts')}：{activity.attempts.filter(a => !a.skipped).length} · {t('learningSkipped')}：{activity.attempts.filter(a => a.skipped).length}</p>{activity.attempts.map(a => <Button key={a.id} size="sm" variant="ghost" onClick={() => { void api.open(activity.sessionId, activity.id, a.id).catch(reason => setError(reason instanceof Error ? reason.message : t('menuUnavailable'))) }}>{t(a.hints.length ? 'learningHintUsed' : 'learningIndependent')} · {typeof a.answer === 'string' ? a.answer : a.answer.join(', ')}</Button>)}</>}
    {(props.material || props.questionId) && !props.summary && activity.state !== 'ended' && <div className={css.actions}><Button size="sm" variant="outline" disabled={busy} onClick={() => act({ ...common(), action: 'checkpoint', checkpoint, state: active ? 'paused' : 'active' })}>{t(active ? 'learningPause' : 'learningResume')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => act({ ...common(), action: 'checkpoint', checkpoint, state: 'ended' })}>{t('learningEnd')}</Button></div>}
    <p className={css.muted} role="status">{t(saving ? 'learningSaving' : draft || error ? 'learningUnsaved' : 'learningSaved')}</p>
    {view.delivery.some(d => d.state === 'pending') && <p role="status">{t('learningDeliveryPending')} <Button size="sm" onClick={() => act({ action: 'deliver', id: activity.id })}>{t('learningDeliver')}</Button></p>}
    {error && <div role="alert" className={css.error}><p>{error}</p><div className={css.actions}><Button size="sm" disabled={busy} onClick={() => { if (last.current) void run(last.current, true).catch(() => {}); else void api.flush(activity.id).catch(() => {}) }}>{t('learningRetrySave')}</Button><Button size="sm" variant="outline" disabled={busy} onClick={reload}>{t('learningRefresh')}</Button></div></div>}
    {draft && !saving && !error && <p>{t('learningDraftRecovered')}<Button size="sm" onClick={() => change(draft)}>{t('learningRetrySave')}</Button></p>}
  </section>
}
