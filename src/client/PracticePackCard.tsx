/** Native multi-step practice pack card with sequential unlock, zero-wait local hints and deterministic checking. */
import { useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { practicePackMetaFrom, type PracticePackMeta } from '../practice-pack-meta.ts'
import { evaluatePracticeAnswer } from '../student/practice/evaluate.ts'
import type { PracticeRecordInput } from '../student/practice/schema.ts'
import { tutoringSelectionSchema } from '../student/tutoring/schema.ts'
import { parseColumnArithmetic } from '../student/exams/column-calc.ts'
import type { TutoringAnswer } from '../student/tutoring/answer.ts'
import type { NS, Translate } from '../student/client/locales.ts'
import { MathDiagramSvg } from '../student/client/math-diagram-svg.tsx'
import { MathColumnCalcInput } from '../student/client/math-column-calc.tsx'
import { MathSymbolBar } from '../student/client/math-symbol-bar.tsx'
import type { SubmitTutoringAnswer } from '../student/client/tutoring-answer.tsx'
import css from '../student/client/learning.module.css'

/** Optional callbacks wired from TeachingAids in Student sessions. */
export interface PracticePackHandlers {
  submitToTutor?: SubmitTutoringAnswer
  rawSelection?: unknown
  materialTitle?: string | undefined
  recordPractice?: (input: PracticeRecordInput) => Promise<void>
  onLocalCorrect?: () => void
}

interface ItemProgress {
  status: 'idle' | 'correct' | 'incorrect' | 'escalated'
  answer: string
  usedHint: boolean
  hintCount: number
  attempts: number
  feedback: string
}

function PackRunner({ callId, meta, t, submitToTutor, rawSelection, materialTitle, recordPractice, onLocalCorrect }: { callId: string; meta: PracticePackMeta; t: Translate } & PracticePackHandlers) {
  const [index, setIndex] = useState(0)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<Record<string, ItemProgress>>({})
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const items = meta.items
  const current = items[index]
  const parsedSelection = rawSelection ? tutoringSelectionSchema.safeParse(rawSelection).data : undefined
  const state: ItemProgress = (current && progress[current.id]) ?? {
    status: 'idle',
    answer: '',
    usedHint: false,
    hintCount: 0,
    attempts: 0,
    feedback: '',
  }
  const doneCount = items.filter(item => progress[item.id]?.status === 'correct' || progress[item.id]?.status === 'escalated').length
  const allDone = doneCount === items.length

  function updateItem(id: string, patch: Partial<ItemProgress>) {
    setProgress(prev => ({
      ...prev,
      [id]: {
        status: 'idle',
        answer: '',
        usedHint: false,
        hintCount: 0,
        attempts: 0,
        feedback: '',
        ...prev[id],
        ...patch,
      },
    }))
  }

  function revealNextHint() {
    if (!current || state.hintCount >= current.hints.length) return
    updateItem(current.id, { hintCount: state.hintCount + 1, usedHint: true })
  }

  async function submitLocal(answerText: string) {
    if (!current || busy) return
    const trimmed = answerText.trim()
    if (!trimmed) return
    setError('')
    const hasObjective = current.checkKind !== 'self-check' && Boolean(current.acceptedAnswers?.length)
    if (!hasObjective) {
      await escalateItem(trimmed)
      return
    }
    const evaluated = evaluatePracticeAnswer({
      answer: trimmed,
      checkKind: current.checkKind,
      ...(current.acceptedAnswers ? { acceptedAnswers: current.acceptedAnswers } : {}),
      ...(current.answerRules ? { answerRules: current.answerRules } : {}),
    })
    const nextAttempts = state.attempts + 1
    updateItem(current.id, {
      status: evaluated.outcome === 'correct' ? 'correct' : 'incorrect',
      answer: trimmed,
      attempts: nextAttempts,
      feedback: evaluated.feedback,
    })
    if (recordPractice && parsedSelection) {
      setBusy(true)
      try {
        await recordPractice({
          requestId: `pack-${callId}-${current.id}-${nextAttempts}`.slice(0, 150),
          selection: parsedSelection,
          title: materialTitle || meta.title,
          question: current.prompt,
          answer: trimmed,
          recording: false,
          usedHint: state.usedHint,
          ...(current.targetId ? { targetId: current.targetId } : {}),
          ...(current.conceptId ? { conceptId: current.conceptId } : {}),
          checkKind: current.checkKind,
          ...(current.acceptedAnswers ? { acceptedAnswers: current.acceptedAnswers } : {}),
          ...(current.answerRules ? { answerRules: current.answerRules } : {}),
          feedback: evaluated.feedback,
        })
        if (evaluated.outcome === 'correct') onLocalCorrect?.()
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : t('tutoringFailed'))
      } finally {
        setBusy(false)
      }
    }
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
      setError(reason instanceof Error ? reason.message : t('tutoringFailed'))
    } finally {
      setBusy(false)
    }
  }

  function goNext() {
    if (index + 1 < items.length) {
      setIndex(index + 1)
      setDraft('')
      setError('')
    }
  }

  if (!current) return null
  const colProblem = meta.subject === 'math' && /竖式/u.test(current.prompt) ? parseColumnArithmetic(current.prompt) : undefined

  return <section className={css.editor} data-study-practice-pack="" aria-label={meta.title}>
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
    {current.kind === 'choice' && current.options?.length ? (
      <div className={css.actions} role="group" aria-label={t('tutoringAnswer')}>
        {current.options.map((opt, idx) => (
          <Button
            key={`${idx}:${opt}`}
            type="button"
            size="sm"
            variant={state.answer === opt ? 'primary' : 'outline'}
            disabled={busy || state.status === 'correct' || state.status === 'escalated'}
            onClick={() => { setDraft(opt); void submitLocal(opt) }}
          >
            {String.fromCharCode(65 + idx)}. {opt}
          </Button>
        ))}
      </div>
    ) : (
      <form onSubmit={event => { event.preventDefault(); void submitLocal(draft) }} style={{ display: 'grid', gap: 6 }}>
        {colProblem && <MathColumnCalcInput problem={colProblem} value={draft} onChange={setDraft} disabled={busy || state.status === 'correct' || state.status === 'escalated'} markHint={t('mathColumnCalcHint')} />}
        <label>
          {t('tutoringAnswer')}
          <textarea
            ref={inputRef}
            maxLength={4000}
            value={draft}
            disabled={busy || state.status === 'correct' || state.status === 'escalated'}
            onChange={event => setDraft(event.target.value)}
          />
        </label>
        {meta.subject === 'math' && <MathSymbolBar targetRef={inputRef} value={draft} onChange={setDraft} toggleLabel={t('mathSymbolsToggle')} toolbarLabel={t('mathSymbolsLabel')} disabled={busy || state.status === 'correct'} />}
        <div className={css.actions}>
          <Button type="submit" size="sm" variant="primary" disabled={busy || !draft.trim() || state.status === 'correct' || state.status === 'escalated'}>
            {t('packCheckAnswer')}
          </Button>
          {current.hints.length > state.hintCount && state.status !== 'correct' && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={revealNextHint}>
              {t('packShowHint')} ({state.hintCount}/{current.hints.length})
            </Button>
          )}
          {submitToTutor && state.status !== 'correct' && state.status !== 'escalated' && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void escalateItem(draft)}>
              {t('packAskTutor')}
            </Button>
          )}
        </div>
      </form>
    )}
    {current.kind === 'choice' && current.options?.length ? (
      <div className={css.actions}>
        {current.hints.length > state.hintCount && state.status !== 'correct' && (
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={revealNextHint}>
            {t('packShowHint')} ({state.hintCount}/{current.hints.length})
          </Button>
        )}
        {submitToTutor && state.status !== 'correct' && state.status !== 'escalated' && (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void escalateItem(draft)}>
            {t('packAskTutor')}
          </Button>
        )}
      </div>
    ) : null}
    {state.feedback && <p role="status" className={css.listeningMeta}>{state.feedback}{state.status === 'correct' && current.explanation ? ` · ${current.explanation}` : ''}</p>}
    {error && <p role="alert">{error}</p>}
    <div className={css.actions}>
      {(state.status === 'correct' || state.status === 'escalated') && index + 1 < items.length && (
        <Button type="button" size="sm" variant="primary" onClick={goNext}>{t('packNextItem')}</Button>
      )}
      {allDone && <span className={css.listeningMeta} role="status">{t('packCompleted').replace('{n}', String(items.length))}</span>}
    </div>
  </section>
}

/** Keyed toolview for `study_practice_pack`. */
export function PracticePackCard({ callId, block, t, submitToTutor, rawSelection, materialTitle, recordPractice, onLocalCorrect }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS> & PracticePackHandlers) {
  if (!('kind' in block)) {
    return <p className={css.listeningMeta}>{t('openmaicRendering')}</p>
  }
  if (block.isError) {
    return <p className={css.listeningMeta}>{t('openmaicRenderFailed')}</p>
  }
  const meta = practicePackMetaFrom(block.meta)
  if (!meta) {
    return <p className={css.listeningMeta}>{t('openmaicRenderFailed')}</p>
  }
  return <PackRunner callId={callId} meta={meta} t={t} {...(submitToTutor ? { submitToTutor } : {})} {...(rawSelection ? { rawSelection } : {})} {...(materialTitle ? { materialTitle } : {})} {...(recordPractice ? { recordPractice } : {})} {...(onLocalCorrect ? { onLocalCorrect } : {})} />
}
