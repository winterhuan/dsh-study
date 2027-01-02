/** Native multi-step practice pack card with sequential unlock, zero-wait local hints and deterministic checking. */
import { useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { practicePackMetaFrom, type PracticePackMeta } from '../practice-pack-meta.ts'
import { evaluatePracticeAnswer } from '../student/practice/evaluate.ts'
import type { PersistedPracticeAttempt, PracticeRecordInput } from '../student/practice/schema.ts'
import { parseColumnArithmetic } from '../student/exams/column-calc.ts'
import type { TutoringAnswer } from '../student/tutoring/answer.ts'
import type { NS, Translate } from '../student/client/locales.ts'
import { MathDiagramSvg } from '../student/client/math-diagram-svg.tsx'
import { MathColumnCalcInput } from '../student/client/math-column-calc.tsx'
import { MathSymbolBar } from '../student/client/math-symbol-bar.tsx'
import type { SubmitTutoringAnswer } from '../student/client/tutoring-answer.tsx'
import { resolveToolCard } from './card-frame.ts'
import css from '../student/client/learning.module.css'

/** Optional callbacks wired from TeachingAids in Student sessions. */
export interface PracticePackHandlers {
  submitToTutor?: SubmitTutoringAnswer
  recordPractice?: (input: PracticeRecordInput) => Promise<PersistedPracticeAttempt>
  onLocalCorrect?: () => void
}

interface PendingPracticeSubmission {
  answer: string
  payload: PracticeRecordInput
}

interface ItemProgress {
  status: 'idle' | 'correct' | 'incorrect' | 'unknown' | 'escalated'
  answer: string
  usedHint: boolean
  hintCount: number
  attempts: number
  feedback: string
  pendingSubmission: PendingPracticeSubmission | undefined
}

const EMPTY_PROGRESS: ItemProgress = {
  status: 'idle', answer: '', usedHint: false, hintCount: 0, attempts: 0, feedback: '', pendingSubmission: undefined,
}

function freezeSnapshot<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeSnapshot(child)
    Object.freeze(value)
  }
  return value
}

function PackRunner({ callId, meta, t, submitToTutor, recordPractice, onLocalCorrect }: { callId: string; meta: PracticePackMeta; t: Translate } & PracticePackHandlers) {
  const [index, setIndex] = useState(0)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<Record<string, ItemProgress>>({})
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const busyRef = useRef(false)
  const items = meta.items
  const current = items[index]
  const state: ItemProgress = (current && progress[current.id]) ?? EMPTY_PROGRESS
  const doneCount = items.filter(item => progress[item.id]?.status === 'correct' || progress[item.id]?.status === 'escalated').length
  const allDone = doneCount === items.length

  function updateItem(id: string, patch: Partial<ItemProgress> | ((cur: ItemProgress) => Partial<ItemProgress>)) {
    setProgress(prev => {
      const base = prev[id] ?? EMPTY_PROGRESS
      return { ...prev, [id]: { ...base, ...(typeof patch === 'function' ? patch(base) : patch) } }
    })
  }

  function revealNextHint() {
    if (!current || state.pendingSubmission || state.hintCount >= current.hints.length) return
    updateItem(current.id, { hintCount: state.hintCount + 1, usedHint: true })
  }

  async function persistPending(itemId: string, pending: PendingPracticeSubmission) {
    if (!recordPractice || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const attempt = await recordPractice(pending.payload)
      updateItem(itemId, cur => ({
        status: attempt.outcome,
        answer: pending.answer,
        attempts: cur.attempts + 1,
        feedback: attempt.feedback,
        pendingSubmission: undefined,
      }))
      if (attempt.outcome === 'correct') onLocalCorrect?.()
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : t('tutoringFailed'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function submitLocal(answerText: string) {
    if (!current || busyRef.current || busy) return
    if (state.pendingSubmission) { await persistPending(current.id, state.pendingSubmission); return }
    const trimmed = answerText.trim()
    if (!trimmed) return
    setError('')
    const hasObjective = current.checkKind !== 'self-check' && Boolean(current.acceptedAnswers?.length)
    if (!hasObjective) { await escalateItem(trimmed); return }
    if (recordPractice) {
      const pending: PendingPracticeSubmission = {
        answer: trimmed,
        payload: freezeSnapshot({
          requestId: crypto.randomUUID(),
          source: { kind: 'pack' as const, callId, itemId: current.id },
          answer: trimmed,
          recording: false,
          usedHint: state.usedHint,
        }),
      }
      updateItem(current.id, { status: 'idle', answer: trimmed, feedback: '', pendingSubmission: pending })
      await persistPending(current.id, pending)
      return
    }
    const evaluated = evaluatePracticeAnswer({
      answer: trimmed,
      checkKind: current.checkKind,
      ...(current.acceptedAnswers ? { acceptedAnswers: current.acceptedAnswers } : {}),
      ...(current.answerRules ? { answerRules: current.answerRules } : {}),
    })
    updateItem(current.id, {
      status: evaluated.outcome === 'correct' ? 'correct' : 'incorrect',
      answer: trimmed,
      attempts: state.attempts + 1,
      feedback: evaluated.feedback,
    })
    if (evaluated.outcome === 'correct') onLocalCorrect?.()
  }

  async function escalateItem(answerText: string) {
    if (!current || !submitToTutor || busy) return
    const trimmed = answerText.trim() || state.answer.trim() || '这道题我还不太确定，请老师给一个最小提示。'
    setBusy(true)
    setError('')
    try {
      const payload: TutoringAnswer = {
        source: { kind: 'aid', callId, question: current.prompt },
        ...(current.targetId ? { targetId: current.targetId } : {}),
        answer: trimmed,
      }
      await submitToTutor(payload, crypto.randomUUID())
      updateItem(current.id, { status: 'escalated', answer: trimmed, feedback: t('tutoringSaved') })
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : t('tutoringFailed'))
    } finally {
      setBusy(false)
    }
  }

  function goNext() {
    if (index + 1 < items.length) { setIndex(index + 1); setDraft(''); setError('') }
  }

  if (!current) return null
  const colProblem = meta.subject === 'math' && /竖式/u.test(current.prompt) ? parseColumnArithmetic(current.prompt) : undefined
  const hasPendingSubmission = state.pendingSubmission !== undefined
  const pendingOrBusy = busy || hasPendingSubmission
  const itemDone = state.status === 'correct' || state.status === 'escalated'
  const locked = pendingOrBusy || itemDone
  const isChoice = current.kind === 'choice' && Boolean(current.options?.length)

  const auxActions = (
    <>
      {current.hints.length > state.hintCount && state.status !== 'correct' && (
        <Button type="button" size="sm" variant="ghost" disabled={pendingOrBusy} onClick={revealNextHint}>
          {t('packShowHint')} ({state.hintCount}/{current.hints.length})
        </Button>
      )}
      {submitToTutor && !itemDone && (
        <Button type="button" size="sm" variant="outline" disabled={pendingOrBusy} onClick={() => void escalateItem(draft)}>
          {t('packAskTutor')}
        </Button>
      )}
    </>
  )

  return <section className={`${css.editor} study-surface`} data-study-practice-pack="" aria-label={meta.title}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <strong>{meta.title}</strong>
      <small className={css.listeningMeta}>{index + 1} / {items.length}</small>
    </div>
    <p style={{ margin: '6px 0', whiteSpace: 'pre-wrap' }}>{current.prompt}</p>
    {current.mathDiagram && <MathDiagramSvg diagram={current.mathDiagram} />}
    {state.hintCount > 0 && <div role="status" style={{ display: 'grid', gap: 4 }}>
      {current.hints.slice(0, state.hintCount).map((hint, idx) => (
        <small key={idx} className={css.listeningMeta}>{t('packHintPrefix').replace('{n}', String(idx + 1))}{hint}</small>
      ))}
    </div>}
    {isChoice ? (
      <>
        <div className={css.actions} role="group" aria-label={t('tutoringAnswer')}>
          {current.options!.map((opt, idx) => (
            <Button key={`${idx}:${opt}`} type="button" size="sm" variant={state.answer === opt ? 'primary' : 'outline'} disabled={locked} onClick={() => { setDraft(opt); void submitLocal(opt) }}>
              {String.fromCharCode(65 + idx)}. {opt}
            </Button>
          ))}
        </div>
        <div className={css.actions}>
          {hasPendingSubmission && (
            <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => void persistPending(current.id, state.pendingSubmission!)}>
              {t('packCheckAnswer')}
            </Button>
          )}
          {auxActions}
        </div>
      </>
    ) : (
      <form onSubmit={event => { event.preventDefault(); void submitLocal(draft) }} style={{ display: 'grid', gap: 6 }}>
        {colProblem && <MathColumnCalcInput problem={colProblem} value={draft} onChange={setDraft} disabled={locked} markHint={t('mathColumnCalcHint')} />}
        <label>
          {t('tutoringAnswer')}
          <textarea ref={inputRef} maxLength={4000} value={draft} disabled={locked} onChange={event => setDraft(event.target.value)} />
        </label>
        {meta.subject === 'math' && <MathSymbolBar targetRef={inputRef} value={draft} onChange={setDraft} toggleLabel={t('mathSymbolsToggle')} toolbarLabel={t('mathSymbolsLabel')} disabled={pendingOrBusy || state.status === 'correct'} />}
        <div className={css.actions}>
          <Button type="submit" size="sm" variant="primary" disabled={busy || (!hasPendingSubmission && (!draft.trim() || itemDone))}>
            {t('packCheckAnswer')}
          </Button>
          {auxActions}
        </div>
      </form>
    )}
    {state.feedback && <p role="status" className={css.listeningMeta}>{state.feedback}{state.status === 'correct' && current.explanation ? ` · ${current.explanation}` : ''}</p>}
    {error && <p role="alert">{error}</p>}
    <div className={css.actions}>
      {itemDone && index + 1 < items.length && <Button type="button" size="sm" variant="primary" onClick={goNext}>{t('packNextItem')}</Button>}
      {allDone && <span className={css.listeningMeta} role="status">{t('packCompleted').replace('{n}', String(items.length))}</span>}
    </div>
  </section>
}

/**
 * Keyed toolview for `study_practice_pack`.
 * @param props - Tool call identity, block state, translator, and optional practice/tutoring callbacks.
 * @returns The interactive practice pack or a status/error message.
 */
export function PracticePackCard({ callId, block, t, submitToTutor, recordPractice, onLocalCorrect }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS> & PracticePackHandlers) {
  const resolved = resolveToolCard(block, practicePackMetaFrom, {
    loading: t('openmaicRendering'),
    failed: t('openmaicRenderFailed'),
    rawFallback: true,
  })
  if (!resolved.ok) return <p className={css.listeningMeta}>{resolved.text}</p>
  return <PackRunner callId={callId} meta={resolved.meta} t={t} {...(submitToTutor ? { submitToTutor } : {})} {...(recordPractice ? { recordPractice } : {})} {...(onLocalCorrect ? { onLocalCorrect } : {})} />
}
