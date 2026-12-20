/** Zero-wait local deterministic practice runner for Tier A (listening/recitation) and Tier B (notebooks/mistakes). */
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudentSessionId } from '../types.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import type { RewardTheme } from '../rewards/schema.ts'
import type {
  PersistedPracticeAttempt,
  PracticePrepared,
  PracticePreparedItem,
  PracticeRecordInput,
  PrefetchedVariant,
} from '../practice/schema.ts'
import { parseColumnArithmetic } from '../exams/column-calc.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import { useTextSpeaker } from './english-speech.ts'
import { ListeningPractice } from './listening-practice.tsx'
import { RecitationPractice } from './recitation-practice.tsx'
import { MathColumnCalcInput } from './math-column-calc.tsx'
import { MathDiagramSvg } from './math-diagram-svg.tsx'
import { MathSymbolBar } from './math-symbol-bar.tsx'
import { MathWorkAttachment, type WorkImageAttachment } from './math-scratchpad.tsx'
import { PhonicsChips } from './phonics-chips.tsx'
import { ChineseRadicalWorkshop, PhonicsTrackBuilder, canUsePhonicsTrack, canUseRadicalWorkshop } from './practice-play-skins.tsx'
import { readListeningResume, saveListeningResume } from './listening-resume.ts'
import { readRecitationResume, saveRecitationResume } from './recitation-resume.ts'
import { isCompanionExamQuiet, reportCompanionListening, reportCompanionSignal, subscribeCompanionBus } from './companion/companion-bus.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'
import learnCss from './learning.module.css'

const ADVENTURE_MODE_KEY = 'study-practice-adventure-mode:v1'
const LazyMicroAdventureBanner = lazy(() => import('./micro-adventure.tsx').then(mod => ({ default: mod.MicroAdventureBanner })))

function readAdventureMode(): 'standard' | 'adventure' {
  try {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem(ADVENTURE_MODE_KEY)
      if (stored === 'standard' || stored === 'adventure') return stored
    }
  } catch {
    // Local preference storage is best-effort.
  }
  return 'adventure'
}

/** Host RPC adapters injected into PracticeRunner. */
export interface PracticeActions {
  prepare(sessionId: StudentSessionId, selection: TutoringSelection, signal: AbortSignal): Promise<PracticePrepared>
  record(sessionId: StudentSessionId, input: PracticeRecordInput, signal: AbortSignal): Promise<{ attempt: PersistedPracticeAttempt; duplicated: boolean }>
  prefetchVariant(sessionId: StudentSessionId, mistakeId: string, revision: number, signal: AbortSignal): Promise<{ variant: PrefetchedVariant | null; cached: boolean }>
  checkReading(sessionId: StudentSessionId, req: { selection: TutoringSelection; segmentId: string; contentSha256?: string; transcriptRevision?: number; recording: { mediaType: 'audio/webm' | 'audio/ogg' | 'audio/mp4' | 'audio/wav' | 'audio/mpeg'; data: string } }, signal: AbortSignal): Promise<{ reference: string; text: string }>
  loadMistakeImage?(sessionId: StudentSessionId, batchId: string, pageId: string, signal: AbortSignal): Promise<{ data: string; mediaType: string }>
}

interface ItemState {
  status: 'idle' | 'correct' | 'incorrect' | 'revealed' | 'escalated'
  answer: string
  usedHint: boolean
  hintCount: number
  attempts: number
  feedback: string
  pendingSubmission: PracticeRecordInput | undefined
}

/** Local zero-wait practice view hosted inside the learning workbench. */
export function PracticeRunner({
  sessionId,
  workspace,
  selection,
  actions,
  escalateToTutor,
  synthesizeSpeech,
  openKnowledgeLesson,
  onDone,
  onRecorded,
  notify,
  rewardTheme,
  onOpenRewards,
  t,
}: {
  sessionId: StudentSessionId
  workspace?: string | undefined
  selection: TutoringSelection
  actions: PracticeActions
  escalateToTutor(selection: TutoringSelection): Promise<void>
  synthesizeSpeech?: ((sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  openKnowledgeLesson?: ((sessionId: StudentSessionId, bookId: string, lessonId: string) => void) | undefined
  onDone(): void
  onRecorded?: (() => void) | undefined
  notify(message: string, success: boolean): void
  rewardTheme?: RewardTheme | null | undefined
  onOpenRewards?: (() => void) | undefined
  t: Translate
}) {
  const [prepared, setPrepared] = useState<PracticePrepared | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const selectionKey = JSON.stringify(selection)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    setPrepared(undefined)
    void actions.prepare(sessionId, selection, controller.signal)
      .then(result => { if (!controller.signal.aborted) setPrepared(result) })
      .catch(reason => { if (!controller.signal.aborted) setLoadError(reason instanceof Error ? reason.message : t('menuUnavailable')) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [sessionId, selectionKey])

  if (loading) {
    return <div className={css.stack} data-study-practice-runner="">
      <div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>
    </div>
  }
  if (loadError || !prepared) {
    return <div className={css.stack} data-study-practice-runner="">
      <p role="alert">{loadError || t('menuUnavailable')}</p>
      <div className={css.between}>
        <Button size="sm" variant="outline" onClick={onDone}>{t('wbBack')}</Button>
        <Button size="sm" variant="primary" onClick={() => void escalateToTutor(selection)}>{t('practiceOpenChat')}</Button>
      </div>
    </div>
  }

  if (prepared.kind === 'audio' && prepared.audio) {
    const audio = prepared.audio
    const saved = readListeningResume(sessionId, workspace)
    const matching = saved && saved.bookId === audio.bookId && saved.audioId === audio.audioId && saved.sha256 === audio.sha256 && saved.revision === (audio.transcript?.revision ?? 0) ? saved : undefined
    return <div className={css.stack} data-study-practice-runner="audio">
      <div className={css.between}>
        <strong>{prepared.title}</strong>
        <Button size="sm" variant="ghost" onClick={() => void escalateToTutor(prepared.selection)}>{t('practiceAskTutor')}</Button>
      </div>
      <ListeningPractice
        sessionId={sessionId}
        title={prepared.title}
        src={`data:${audio.mediaType};base64,${audio.data}`}
        transcript={audio.transcript}
        requestId={`local-audio-${audio.audioId}`}
        storageKey={`study-local-listening:${sessionId}:${audio.audioId}:${audio.sha256}`}
        resumeIndex={matching?.index}
        resumeCompleted={matching?.completed}
        synthesize={synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined}
        openReview={openKnowledgeLesson ? () => openKnowledgeLesson(sessionId, audio.bookId, audio.lessonId) : undefined}
        onRecordingChange={active => reportCompanionListening(sessionId, active)}
        onSubmitted={() => { reportCompanionSignal(sessionId, 'encouraging'); onRecorded?.() }}
        onResume={(index, meta) => saveListeningResume({
          sessionId,
          workspace,
          bookId: audio.bookId,
          lessonId: audio.lessonId,
          indexSha256: audio.indexSha256,
          audioId: audio.audioId,
          sha256: audio.sha256,
          title: prepared.title,
          revision: audio.transcript?.revision ?? 0,
          index,
          ...meta,
          updatedAt: Date.now(),
        })}
        checkReading={async (answer, signal) => {
          if (answer.source.kind !== 'listening' || !answer.recording) throw new Error('请先选择分句并录制跟读')
          return actions.checkReading(sessionId, {
            selection: prepared.selection,
            segmentId: answer.source.segmentId,
            transcriptRevision: answer.source.transcriptRevision,
            recording: answer.recording,
          }, signal)
        }}
        submit={async (answer, requestId) => {
          const src = answer.source
          if (src.kind !== 'listening') throw new Error(t('practiceSelectListeningSegment'))
          await actions.record(sessionId, {
            requestId,
            source: {
              kind: 'reading',
              selection: prepared.selection,
              segmentId: src.segmentId,
              transcriptRevision: src.transcriptRevision,
            },
            answer: answer.answer.trim(),
            recording: Boolean(answer.recording),
            usedHint: false,
          }, new AbortController().signal)
        }}
        t={t}
      />
    </div>
  }

  if (prepared.kind === 'recitation' && prepared.recitation) {
    const rec = prepared.recitation
    const saved = readRecitationResume(sessionId, workspace)
    const matching = saved && saved.bookId === rec.bookId && saved.lessonId === rec.lessonId && saved.contentSha256 === rec.contentSha256 ? saved : undefined
    return <div className={css.stack} data-study-practice-runner="recitation">
      <div className={css.between}>
        <strong>{prepared.title}</strong>
        <Button size="sm" variant="ghost" onClick={() => void escalateToTutor(prepared.selection)}>{t('practiceAskTutor')}</Button>
      </div>
      <RecitationPractice
        sessionId={sessionId}
        title={rec.title}
        subject={rec.subject}
        segments={rec.segments}
        requestId={`local-recite-${rec.lessonId}`}
        contentSha256={rec.contentSha256}
        learnerGrade={prepared.learnerGrade}
        resumeIndex={matching?.index}
        resumeCompleted={matching?.completed}
        resumeMaskMode={matching?.maskMode}
        synthesize={synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined}
        onRecordingChange={active => reportCompanionListening(sessionId, active)}
        onSubmitted={() => { reportCompanionSignal(sessionId, 'encouraging'); onRecorded?.() }}
        onResume={state => saveRecitationResume({
          sessionId,
          workspace,
          bookId: rec.bookId,
          lessonId: rec.lessonId,
          indexSha256: rec.indexSha256,
          contentSha256: rec.contentSha256,
          title: rec.title,
          index: state.index,
          maskMode: state.maskMode,
          total: state.total,
          completed: state.completed,
          completedCount: state.completedCount,
          updatedAt: Date.now(),
        })}
        checkReading={async (answer, signal) => {
          if (answer.source.kind !== 'recitation' || !answer.recording) throw new Error('请先录制跟读')
          return actions.checkReading(sessionId, {
            selection: prepared.selection,
            segmentId: answer.source.segmentId,
            contentSha256: answer.source.contentSha256,
            recording: answer.recording,
          }, signal)
        }}
        submit={async (answer, requestId) => {
          const src = answer.source
          if (src.kind !== 'recitation') throw new Error(t('practiceSelectRecitationSegment'))
          await actions.record(sessionId, {
            requestId,
            source: {
              kind: 'reading',
              selection: prepared.selection,
              segmentId: src.segmentId,
              contentSha256: src.contentSha256,
            },
            answer: answer.answer.trim(),
            recording: Boolean(answer.recording),
            usedHint: false,
          }, new AbortController().signal)
        }}
        t={t}
      />
    </div>
  }

  return <ItemsRunner
    sessionId={sessionId}
    prepared={prepared}
    actions={actions}
    escalateToTutor={escalateToTutor}
    synthesizeSpeech={synthesizeSpeech}
    onDone={onDone}
    onRecorded={onRecorded}
    notify={notify}
    rewardTheme={rewardTheme}
    onOpenRewards={onOpenRewards}
    t={t}
  />
}

function ItemsRunner({
  sessionId,
  prepared,
  actions,
  escalateToTutor,
  synthesizeSpeech,
  onDone,
  onRecorded,
  notify,
  rewardTheme,
  onOpenRewards,
  t,
}: {
  sessionId: StudentSessionId
  prepared: PracticePrepared
  actions: PracticeActions
  escalateToTutor(selection: TutoringSelection): Promise<void>
  synthesizeSpeech?: ((sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  onDone(): void
  onRecorded?: (() => void) | undefined
  notify(message: string, success: boolean): void
  rewardTheme?: RewardTheme | null | undefined
  onOpenRewards?: (() => void) | undefined
  t: Translate
}) {
  const items = prepared.items ?? []
  const [index, setIndex] = useState(0)
  const [finished, setFinished] = useState(false)
  const [draft, setDraft] = useState('')
  const [workImage, setWorkImage] = useState<WorkImageAttachment | undefined>(undefined)
  const [states, setStates] = useState<Record<string, ItemState>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [images, setImages] = useState<Record<string, { data: string; mediaType: string }>>({})
  const [loadingImage, setLoadingImage] = useState(false)
  const [variants, setVariants] = useState<Record<string, PrefetchedVariant | null>>({})
  const [activeVariant, setActiveVariant] = useState<PrefetchedVariant | undefined>(undefined)
  const [variantDraft, setVariantDraft] = useState('')
  const [variantHintCount, setVariantHintCount] = useState(0)
  const [variantStatus, setVariantStatus] = useState<'idle' | 'correct' | 'incorrect' | 'revealed'>('idle')
  const [variantFeedback, setVariantFeedback] = useState('')
  const [pendingVariant, setPendingVariant] = useState<PracticeRecordInput | undefined>(undefined)
  const busyRef = useRef(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const speaker = useTextSpeaker(synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined)
  const current: PracticePreparedItem | undefined = items[index]
  const [adventureMode, setAdventureMode] = useState<'standard' | 'adventure'>(readAdventureMode)
  const examQuiet = useSyncExternalStore(subscribeCompanionBus, isCompanionExamQuiet)
  const completedSteps = items.filter(item => {
    const status = states[item.id]?.status
    return status === 'correct' || status === 'incorrect' || status === 'revealed' || status === 'escalated'
  }).length

  function changeAdventureMode(next: 'standard' | 'adventure'): void {
    setAdventureMode(next)
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(ADVENTURE_MODE_KEY, next)
    } catch {
      // Local preference storage is best-effort.
    }
  }

  const adventureBanner = items.length > 0 && !examQuiet
    ? <Suspense fallback={null}><LazyMicroAdventureBanner
        theme={rewardTheme ?? 'ocean'}
        totalSteps={items.length}
        completedSteps={completedSteps}
        finished={finished}
        mode={adventureMode}
        onModeChange={changeAdventureMode}
        onOpenRewards={onOpenRewards}
        onRest={onDone}
        t={t}
      /></Suspense>
    : null

  useEffect(() => () => speaker.stop(), [])

  // Silently prefetch a transfer variant in the background while the learner redoes the original mistake.
  useEffect(() => {
    const src = current?.mistakeSource
    if (!src || src.mistakeId in variants) return
    const controller = new AbortController()
    void actions.prefetchVariant(sessionId, src.mistakeId, src.revision, controller.signal)
      .then(res => {
        if (!controller.signal.aborted) setVariants(prev => ({ ...prev, [src.mistakeId]: res.variant }))
      })
      .catch(() => { /* optional background prefetch */ })
    return () => controller.abort()
  }, [sessionId, current?.mistakeSource?.mistakeId, current?.mistakeSource?.revision])

  function getState(id: string): ItemState {
    return states[id] ?? { status: 'idle', answer: '', usedHint: false, hintCount: 0, attempts: 0, feedback: '', pendingSubmission: undefined }
  }

  function patchState(id: string, patch: Partial<ItemState>) {
    setStates(prev => ({ ...prev, [id]: { status: 'idle', answer: '', usedHint: false, hintCount: 0, attempts: 0, feedback: '', pendingSubmission: undefined, ...prev[id], ...patch } }))
  }

  function revealHint() {
    if (!current) return
    const st = getState(current.id)
    if (st.hintCount >= current.hints.length) return
    patchState(current.id, { hintCount: st.hintCount + 1, usedHint: true })
  }

  async function loadPhoto(item: PracticePreparedItem) {
    const src = item.mistakeSource
    const pageId = src?.regions[0]?.pageId
    if (!src || !pageId || !actions.loadMistakeImage || loadingImage || images[item.id]) return
    setLoadingImage(true)
    setError('')
    try {
      const img = await actions.loadMistakeImage(sessionId, src.batchId, pageId, new AbortController().signal)
      setImages(prev => ({ ...prev, [item.id]: img }))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('menuUnavailable'))
    } finally {
      setLoadingImage(false)
    }
  }

  async function submitObjective(answerText: string) {
    if (!current || busy || busyRef.current) return
    const trimmed = answerText.trim()
    const st = getState(current.id)
    if (!trimmed && !st.pendingSubmission) return
    const input = st.pendingSubmission ?? {
      requestId: `pr-${crypto.randomUUID()}`,
      source: { kind: 'prepared-item' as const, selection: prepared.selection, itemId: current.id },
      answer: trimmed,
      recording: false,
      usedHint: st.usedHint,
    }
    await persistSubmission(current.id, input)
  }

  async function persistSubmission(itemId: string, input: PracticeRecordInput) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    patchState(itemId, { answer: input.answer, pendingSubmission: input })
    const st = getState(itemId)
    try {
      const result = await actions.record(sessionId, input, new AbortController().signal)
      const attempt = result.attempt
      patchState(itemId, {
        status: attempt.outcome === 'correct' ? 'correct' : attempt.outcome === 'incorrect' ? 'incorrect' : 'revealed',
        answer: attempt.answer,
        attempts: st.attempts + 1,
        feedback: attempt.feedback,
        pendingSubmission: undefined,
      })
      if (attempt.outcome === 'correct') reportCompanionSignal(sessionId, 'encouraging')
      onRecorded?.()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('tutoringFailed'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function recordSelfCheck(outcome: 'correct' | 'incorrect') {
    if (!current || busy || busyRef.current) return
    const st = getState(current.id)
    const answerText = draft.trim() || st.answer.trim() || (outcome === 'correct' ? '[自查通过]' : '[自查待巩固]')
    const input = st.pendingSubmission ?? {
      requestId: `pr-${crypto.randomUUID()}`,
      source: { kind: 'prepared-item' as const, selection: prepared.selection, itemId: current.id },
      answer: answerText,
      recording: false,
      usedHint: st.usedHint,
      selfOutcome: outcome,
    }
    await persistSubmission(current.id, input)
  }

  async function escalateCurrent() {
    if (!current || busy) return
    const st = getState(current.id)
    const priorAnswer = draft.trim() || st.answer.trim()
    let targetSelection: TutoringSelection = current.escalationSelection ?? prepared.selection
    if (targetSelection.kind === 'mistake' && (priorAnswer || workImage)) {
      targetSelection = {
        ...targetSelection,
        priorAttempt: {
          answer: priorAnswer || '[附手写演算图，请老师诊断步骤]',
          ...(st.usedHint ? { usedHint: true } : {}),
        },
      }
    }
    setBusy(true)
    setError('')
    try {
      await escalateToTutor(targetSelection)
      patchState(current.id, { status: 'escalated' })
      notify(t('wbSent'), true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('tutoringFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function submitVariantAnswer() {
    const mistakeSource = current?.mistakeSource
    if (!activeVariant || !current || !mistakeSource || busy || busyRef.current) return
    const trimmed = variantDraft.trim()
    if (!trimmed && !pendingVariant) return
    const isObjective = activeVariant.checkKind !== 'self-check' && Boolean(activeVariant.acceptedAnswers?.length)
    if (!isObjective) {
      setVariantStatus('revealed')
      setVariantFeedback(activeVariant.explanation || activeVariant.displayAnswer || t('practiceSelfCheckHint'))
      return
    }
    const input = pendingVariant ?? {
      requestId: `prv-${crypto.randomUUID()}`,
      source: {
        kind: 'variant' as const,
        selection: prepared.selection,
        mistakeId: mistakeSource.mistakeId,
        revision: mistakeSource.revision,
        variantId: activeVariant.id,
      },
      answer: trimmed,
      recording: false,
      usedHint: variantHintCount > 0,
    }
    busyRef.current = true
    setBusy(true)
    setError('')
    setPendingVariant(input)
    setVariantStatus('idle')
    setVariantFeedback('')
    try {
      const result = await actions.record(sessionId, input, new AbortController().signal)
      setPendingVariant(undefined)
      setVariantStatus(result.attempt.outcome === 'correct' ? 'correct' : 'incorrect')
      setVariantFeedback(result.attempt.feedback + (result.attempt.outcome === 'correct' && activeVariant.explanation ? ` · ${activeVariant.explanation}` : ''))
      if (result.attempt.outcome === 'correct') reportCompanionSignal(sessionId, 'encouraging')
      onRecorded?.()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('tutoringFailed'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function advance() {
    speaker.stop()
    setActiveVariant(undefined)
    setVariantDraft('')
    setVariantHintCount(0)
    setVariantStatus('idle')
    setVariantFeedback('')
    setPendingVariant(undefined)
    setWorkImage(undefined)
    setError('')
    if (index + 1 < items.length) {
      setIndex(index + 1)
      setDraft('')
    } else {
      setFinished(true)
    }
  }

  if (finished || !current) {
    const independent = items.filter(item => getState(item.id).status === 'correct' && !getState(item.id).usedHint).length
    const assisted = items.filter(item => getState(item.id).status === 'correct' && getState(item.id).usedHint).length
    const missed = items.filter(item => getState(item.id).status === 'incorrect')
    async function escalateMissed() {
      if (!missed.length || busy) return
      setBusy(true)
      setError('')
      try {
        if (prepared.selection.kind === 'mistakes') {
          const missedSet = new Set(missed.map(item => item.targetId))
          const filtered = prepared.selection.questions.filter(q => missedSet.has(q.mistakeId)).map(q => {
            const matched = missed.find(item => item.targetId === q.mistakeId)
            const st = matched ? getState(matched.id) : undefined
            return st?.answer ? { ...q, priorAttempt: { answer: st.answer, ...(st.usedHint ? { usedHint: true } : {}) } } : q
          })
          if (filtered.length) await escalateToTutor({ ...prepared.selection, questions: filtered })
        } else if (missed.length === 1 && missed[0]?.escalationSelection) {
          await escalateToTutor(missed[0].escalationSelection)
        } else {
          await escalateToTutor(prepared.selection)
        }
        notify(t('wbSent'), true)
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : t('tutoringFailed'))
      } finally {
        setBusy(false)
      }
    }
    return <div className={css.stack} data-study-practice-summary="">
      {adventureBanner}
      <h3>{t('practiceSummaryTitle')}</h3>
      <p>{t('practiceSummaryStats')
        .replace('{total}', String(items.length))
        .replace('{ind}', String(independent))
        .replace('{ast}', String(assisted))
        .replace('{missed}', String(missed.length))}</p>
      {missed.length > 0 && <div className={css.card}>
        <strong>{t('practiceMissedHeading')}</strong>
        <ul>{missed.map(item => <li key={item.id}>{item.prompt.slice(0, 80)}</li>)}</ul>
        <Button size="sm" variant="primary" disabled={busy} onClick={() => void escalateMissed()}>
          {t('practiceEscalateMissed').replace('{n}', String(missed.length))}
        </Button>
      </div>}
      {error && <p role="alert">{error}</p>}
      <div className={css.between}>
        <Button size="sm" variant="outline" onClick={() => { setIndex(0); setFinished(false); setDraft(''); setStates({}) }}>{t('practiceRedoRound')}</Button>
        <Button size="sm" variant="primary" onClick={onDone}>{t('practiceDone')}</Button>
      </div>
    </div>
  }

  const st = getState(current.id)
  const isObjective = current.checkKind !== 'self-check' && Boolean(current.acceptedAnswers?.length)
  const playTarget = current.acceptedAnswers?.[0] ?? ''
  const playSkinsVisible = adventureMode === 'adventure' && !examQuiet && st.status !== 'correct' && st.status !== 'escalated'
  const showPhonicsTrack = playSkinsVisible && current.checkKind === 'english-spell' && canUsePhonicsTrack(playTarget)
  const showRadicalWorkshop = playSkinsVisible && current.checkKind === 'chinese-dictate' && canUseRadicalWorkshop(playTarget)
  const colProblem = prepared.subject === 'math' && /竖式/u.test(current.prompt) ? parseColumnArithmetic(current.prompt) : undefined
  const prefetched = current.mistakeSource ? variants[current.mistakeSource.mistakeId] : undefined

  if (activeVariant) {
    return <div className={css.stack} data-study-practice-variant="">
      <div className={css.between}>
        <strong>{t('practiceVariantTitle')}</strong>
        <Button size="sm" variant="ghost" disabled={busy || !!pendingVariant} onClick={() => setActiveVariant(undefined)}>{t('wbBack')}</Button>
      </div>
      <article className={css.card}>
        <p style={{ whiteSpace: 'pre-wrap' }}>{activeVariant.prompt}</p>
        {activeVariant.mathDiagram && <MathDiagramSvg diagram={activeVariant.mathDiagram} />}
        {variantHintCount > 0 && <div role="status">{activeVariant.hints.slice(0, variantHintCount).map((h, i) => <p key={i} className={css.muted}>{t('packHintPrefix').replace('{n}', String(i + 1))}{h}</p>)}</div>}
        {activeVariant.options?.length ? (
          <div className={css.filters}>
            {activeVariant.options.map((opt, idx) => (
              <Button key={`${idx}:${opt}`} size="sm" variant={variantDraft === opt ? 'primary' : 'outline'} disabled={busy || !!pendingVariant || variantStatus === 'correct'} onClick={() => setVariantDraft(opt)}>
                {String.fromCharCode(65 + idx)}. {opt}
              </Button>
            ))}
          </div>
        ) : (
          <textarea className={css.input} value={variantDraft} disabled={busy || !!pendingVariant || variantStatus === 'correct'} onChange={event => setVariantDraft(event.target.value)} placeholder={t('tutoringAnswer')} />
        )}
        <div className={css.filters}>
          <Button size="sm" variant="primary" disabled={busy || (!variantDraft.trim() && !pendingVariant) || variantStatus === 'correct'} onClick={() => void submitVariantAnswer()}>{t('packCheckAnswer')}</Button>
          {variantHintCount < activeVariant.hints.length && variantStatus !== 'correct' && (
            <Button size="sm" variant="ghost" disabled={busy || !!pendingVariant} onClick={() => setVariantHintCount(c => c + 1)}>{t('packShowHint')} ({variantHintCount}/{activeVariant.hints.length})</Button>
          )}
          <Button size="sm" variant="outline" disabled={busy || !!pendingVariant} onClick={advance}>{index + 1 < items.length ? t('packNextItem') : t('practiceFinish')}</Button>
        </div>
        {variantFeedback && <p role="status">{variantFeedback}</p>}
        {error && <p role="alert">{error}</p>}
      </article>
    </div>
  }

  return <div className={css.stack} data-study-practice-runner="items">
    {adventureBanner}
    <div className={css.between}>
      <div><strong>{prepared.title}</strong></div>
      <small className={css.muted}>{index + 1} / {items.length}</small>
    </div>
    <article className={css.card}>
      {current.subtitle && <small className={css.muted}>{current.subtitle}</small>}
      <p style={{ whiteSpace: 'pre-wrap' }}>{current.prompt}</p>
      {current.mathDiagram && <MathDiagramSvg diagram={current.mathDiagram} />}
      {current.phonicsHint?.length && st.hintCount > 0 ? <PhonicsChips term={current.acceptedAnswers?.[0] ?? ''} t={t} /> : null}
      {current.speakText && (
        <div className={css.filters}>
          <Button size="sm" variant="outline" onClick={() => void speaker.speak(`item:${current.id}:normal`, current.speakText!, { language: current.speakLanguage ?? 'auto', slow: false })}>
            {t('practiceSpeak')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void speaker.speak(`item:${current.id}:slow`, current.speakText!, { language: current.speakLanguage ?? 'auto', slow: true })}>
            {t('practiceSpeakSlow')}
          </Button>
        </div>
      )}
      {current.mistakeSource?.regions.length && actions.loadMistakeImage ? (
        <div className={css.filters}>
          {!images[current.id]
            ? <Button size="sm" variant="ghost" disabled={loadingImage} onClick={() => void loadPhoto(current)}>{t(loadingImage ? 'menuLoading' : 'practiceShowPhoto')}</Button>
            : <img src={`data:${images[current.id]!.mediaType};base64,${images[current.id]!.data}`} alt={current.subtitle || prepared.title} style={{ maxWidth: '100%', borderRadius: 6 }} />}
        </div>
      ) : null}
      {current.typingNotice && <small className={css.muted}>{t('practiceTypingNotice')}</small>}
      {st.hintCount > 0 && <div role="status">
        {current.hints.slice(0, st.hintCount).map((hint, idx) => (
          <p key={idx} className={css.muted}>{t('packHintPrefix').replace('{n}', String(idx + 1))}{hint}</p>
        ))}
      </div>}
      {showPhonicsTrack && <PhonicsTrackBuilder
        key={`phonics:${current.id}`}
        itemId={current.id}
        term={playTarget}
        onUseScaffold={() => patchState(current.id, { usedHint: true })}
        onChangeDraft={value => setDraft(value)}
        onSpeakChunk={text => void speaker.speak(`phonics:${current.id}:${text}`, text, { language: 'en', slow: false })}
        t={t}
      />}
      {showRadicalWorkshop && <ChineseRadicalWorkshop
        key={`radical:${current.id}`}
        itemId={current.id}
        term={playTarget}
        onUseScaffold={() => patchState(current.id, { usedHint: true })}
        onChangeDraft={value => setDraft(value)}
        t={t}
      />}
      {colProblem && <MathColumnCalcInput problem={colProblem} value={draft} onChange={setDraft} disabled={busy || !!st.pendingSubmission || st.status === 'correct'} markHint={t('mathColumnCalcHint')} />}
      <form className={learnCss.editor} onSubmit={event => {
        event.preventDefault()
        if (isObjective) void submitObjective(draft)
        else patchState(current.id, { status: 'revealed', answer: draft.trim() })
      }}>
        <label>
          {t('tutoringAnswer')}
          <textarea
            ref={inputRef}
            maxLength={4000}
            value={draft}
            disabled={busy || !!st.pendingSubmission || st.status === 'correct'}
            onChange={event => setDraft(event.target.value)}
          />
        </label>
        {prepared.subject === 'math' && <MathSymbolBar targetRef={inputRef} value={draft} onChange={setDraft} toggleLabel={t('mathSymbolsToggle')} toolbarLabel={t('mathSymbolsLabel')} disabled={busy || !!st.pendingSubmission || st.status === 'correct'} />}
        {prepared.subject === 'math' && current.mistakeSource && (
          <MathWorkAttachment
            value={workImage}
            onChange={setWorkImage}
            onError={setError}
            disabled={busy || !!st.pendingSubmission || st.status === 'correct'}
            labels={{ openScratchpad: t('mathScratchpadOpen'), closeScratchpad: t('mathScratchpadClose'), uploadPhoto: t('mathWorkPhotoUpload'), clearCanvas: t('mathScratchpadClear'), useDrawing: t('mathScratchpadUse'), discardImage: t('mathWorkPhotoDiscard'), previewAlt: t('mathWorkPhotoPreview'), canvasTitle: t('mathScratchpadTitle') }}
          />
        )}
        <div className={css.filters}>
          {isObjective ? (
            <Button type="submit" size="sm" variant="primary" disabled={busy || (!draft.trim() && !st.pendingSubmission) || st.status === 'correct'}>
              {t('packCheckAnswer')}
            </Button>
          ) : (
            <Button type="submit" size="sm" variant="primary" disabled={busy || st.status === 'correct' || st.status === 'revealed'}>
              {t('practiceRevealReference')}
            </Button>
          )}
          {current.hints.length > st.hintCount && st.status !== 'correct' && (
            <Button type="button" size="sm" variant="ghost" disabled={busy || !!st.pendingSubmission} onClick={revealHint}>
              {t('packShowHint')} ({st.hintCount}/{current.hints.length})
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" disabled={busy || !!st.pendingSubmission} onClick={() => void escalateCurrent()}>
            {t('practiceAskTutor')}
          </Button>
        </div>
      </form>

      {!isObjective && st.status === 'revealed' && (
        <div className={css.stack} role="status">
          {current.displayAnswer && <p><strong>{t('practiceReferenceLabel')}</strong>{current.displayAnswer}</p>}
          <div className={css.filters}>
            <Button size="sm" variant="primary" disabled={busy || st.pendingSubmission?.selfOutcome === 'incorrect'} onClick={() => void recordSelfCheck('correct')}>{t('practiceSelfCorrect')}</Button>
            <Button size="sm" variant="outline" disabled={busy || st.pendingSubmission?.selfOutcome === 'correct'} onClick={() => void recordSelfCheck('incorrect')}>{t('practiceSelfIncorrect')}</Button>
          </div>
        </div>
      )}

      {st.feedback && <p role="status">{st.feedback}{st.status === 'correct' && current.displayAnswer ? ` · ${current.displayAnswer}` : ''}</p>}
      {error && <p role="alert">{error}</p>}

      <div className={css.between}>
        {st.status === 'correct' && prefetched ? (
          <Button size="sm" variant="outline" onClick={() => { setActiveVariant(prefetched); setVariantDraft(''); setVariantHintCount(0); setVariantStatus('idle'); setVariantFeedback('') }}>
            {t('practiceChallengeVariant')}
          </Button>
        ) : <span />}
        {(st.status === 'correct' || st.status === 'incorrect' || st.status === 'escalated') && (
          <Button size="sm" variant="primary" disabled={busy} onClick={advance}>
            {index + 1 < items.length ? t('packNextItem') : t('practiceFinish')}
          </Button>
        )}
      </div>
    </article>
  </div>
}
