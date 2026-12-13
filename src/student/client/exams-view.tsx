/** Study paper authoring, attempts and parent review inside DSH's existing main panel. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { StudentSessionId } from '../types.ts'
import { knowledgeAddress } from './resource.ts'
import { examAddress } from './exams-resource.ts'
import { useLibraryWorkspace } from './knowledge/library.tsx'
import { ExamDraftEditor, ExamSetup, questionAnswerRules } from './exams-setup.tsx'
import { ExamMathText, ExamPaper, QuestionAnswerArea, printExam } from './exams-paper.tsx'
import { MathSymbolBar } from './math-symbol-bar.tsx'
import { MathDiagramSvg } from './math-diagram-svg.tsx'
import { MathColumnCalcInput } from './math-column-calc.tsx'
import { diagnoseColumnWork, parseColumnArithmetic, parseColumnWorkAnswer } from '../exams/column-calc.ts'
import { examQuestionCropRect, type ExamQuestionCrop } from '../exams/crop.ts'
import { examQuestionPage } from '../exams/schema.ts'
import type { ChineseDictationPaperRequest, ChineseWordEntry, EnglishDictationPaperRequest, ExamCommand, ExamCommandResult, ExamGenerationRequest, ExamAttemptView, ExamPaperCard, ExamVersion, ExamVersionReceipt, ExamQuestion, RecitationSegment, ReviewedAnswer, TextbookPairing, VocabularyEntry } from '../types.ts'
import { EXAM_NS, type ExamTranslate } from './exams-copy.ts'
import { setCompanionExamQuiet } from './companion/companion-bus.ts'
import { ExamListeningPrompt } from './exams-audio.tsx'
import { DictationPlayer } from './dictation-player.tsx'
import { diffEnglishSpelling, diffLearnerText } from './text-diff.ts'
import { profileAddress } from './profile-resource.ts'
import type { AudioActions } from './knowledge/audio.tsx'
import css from './exams.module.css'

import type { SpeakEnglish } from './english-speech.ts'

export interface ExamActions {
  synthesizeSpeech?: SpeakEnglish
  transcript?: AudioActions['transcript']
  command(sessionId: StudentSessionId, request: ExamCommand): Promise<ExamCommandResult>
  generate(sessionId: StudentSessionId, request: ExamGenerationRequest): Promise<ExamVersionReceipt>
  createChineseSheet?(sessionId: StudentSessionId, request: ChineseDictationPaperRequest): Promise<ExamVersionReceipt>
  listChineseWordbook?(sessionId: StudentSessionId, bookId: string): Promise<ChineseWordEntry[]>
  listChinesePassages?(sessionId: StudentSessionId, bookId: string, lessonId: string): Promise<RecitationSegment[]>
  listChineseMistakes?(sessionId: StudentSessionId): Promise<import('../types.ts').Mistake[]>
  createEnglishSheet?(sessionId: StudentSessionId, request: EnglishDictationPaperRequest): Promise<ExamVersionReceipt>
  listEnglishWordbook?(sessionId: StudentSessionId, bookId: string): Promise<VocabularyEntry[]>
  listEnglishMistakes?(sessionId: StudentSessionId): Promise<import('../types.ts').Mistake[]>
  pair(sessionId: StudentSessionId): Promise<TextbookPairing>
  image(sessionId: StudentSessionId, attemptId: string, photoId: string): Promise<{ data: string; mediaType: string }>
  recognize(sessionId: StudentSessionId, attemptId: string, requestId: string, revision: number, allowRetry: boolean): Promise<ExamAttemptView>
}
type Translate = ExamTranslate
type ExamNavigation = { sequence: number; sessionId?: StudentSessionId; attemptId?: string; versionId?: string }
type ExamNavigationFace = { hooks: { navigation: SnapshotStore<ExamNavigation> } }
type Props = PropsRuntime<'main'> & PropsLocale<typeof EXAM_NS> & InjectFace<ExamNavigationFace> & { examActions: ExamActions; initialAttemptId?: string; notify?: (message: string, success: boolean) => void; onProfile(): void; onMistakes(): void; onManageBooks?: () => void }
type Model = { papers: ExamPaperCard[]; attempts: ExamAttemptView[]; workspaceId?: string }
type View = 'list' | 'setup' | 'paper' | 'attempt' | 'review' | 'result' | 'print'

function isVersion(value: ExamCommandResult): value is ExamVersionReceipt { return 'version' in value }
function isAttempt(value: ExamCommandResult): value is ExamAttemptView { return 'id' in value }
function emptyReview(version: ExamVersion): ReviewedAnswer[] { return version.questions.map(question => ({ questionId: question.id, response: '', status: 'pending', score: null, reason: '' })) }
function pendingCount(rows: ReviewedAnswer[]) { return rows.filter(row => row.score === null || row.status === 'pending' || row.status === 'unreadable').length }
function resultPoints(rows: ReviewedAnswer[]) { return rows.reduce((sum, row) => sum + (row.score ?? 0), 0) }
function subjectName(value: string, t: Translate) { return t(value as 'chinese' | 'math' | 'english' | 'other') }
function trueFalseOptions(question: ExamQuestion, t: Translate): [string, string] {
  const accepted = question.acceptedAnswers.map(item => item.trim().toLowerCase())
  if (accepted.some(item => item === '正确' || item === '错误')) return ['正确', '错误']
  if (accepted.some(item => item === '对' || item === '错')) return ['对', '错']
  if (accepted.some(item => item === 'true' || item === 'false')) return ['True', 'False']
  if (accepted.some(item => item === '√' || item === '×')) return ['√', '×']
  return [t('trueOption'), t('falseOption')]
}
function formatElapsed(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

/** Select one workspace Session and keep it stable while exam records refresh. */
export function ExamsPage(props: Props) {
  const navigation = props.useNavigation(value => value)
  const sessions = props.useSessions(state => state.ids.map(id => state.byId[id]!).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student')), (a, b) => a.length === b.length && a.every((item, index) => item === b[index]))
  const source = navigation.sessionId ?? (props.initialAttemptId ? sessions[0]?.id : undefined)
  const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions, source)
  const initialAttemptId = navigation.attemptId ?? props.initialAttemptId
  const initialVersionId = navigation.versionId
  return session ? <ExamsWorkspace key={session.id} props={props} session={session} workspaces={workspaces} selectWorkspace={selectWorkspace} {...(initialAttemptId ? { initialAttemptId } : {})} {...(initialVersionId ? { initialVersionId } : {})} navigationSequence={navigation.sequence} /> : <main className={css.root}><div className={css.page}><h1>{props.t('title')}</h1><p>{props.t('empty')}</p></div></main>
}

function ExamsWorkspace({ props, session, workspaces, selectWorkspace, initialAttemptId, initialVersionId, navigationSequence }: { props: Props; session: { id: StudentSessionId; cwd?: string }; workspaces: { id: StudentSessionId; cwd?: string }[]; selectWorkspace(cwd: string): void; initialAttemptId?: string; initialVersionId?: string; navigationSequence: number }) {
  const { examActions, t, useResource } = props
  const [view, setView] = useState<View>('list')
  const [version, setVersion] = useState<ExamVersion | undefined>(undefined), [versionId, setVersionId] = useState(''), [versionRevision, setVersionRevision] = useState(0), [sealed, setSealed] = useState(false)
  const [attempt, setAttempt] = useState<ExamAttemptView | undefined>(undefined), [review, setReview] = useState<ReviewedAnswer[]>([])
  const [corrections, setCorrections] = useState(false)
  const [refresh, setRefresh] = useState(0), [catalogRefresh] = useState(0)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false)
  const [retryGeneration, setRetryGeneration] = useState(false)
  const [tab, setTab] = useState<'student' | 'rubric'>('student'), [pairing, setPairing] = useState<TextbookPairing | undefined>(undefined)
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({}), [hints, setHints] = useState<Record<string, string>>({})
  const [dateDraft, setDateDraft] = useState(''), [durationDraft, setDurationDraft] = useState('')
  const [retryTranscription, setRetryTranscription] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const profileResource = useResource<'student-profile'>(profileAddress(session.id, {}, catalogRefresh))
  const learnerGrade = profileResource.value?.profile?.fields?.grade
  const [pendingStart, setPendingStart] = useState<{ paperId: string; versionId: string; mode: 'online' | 'paper' }>()
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const requestIds = useRef(new Map<string, string>())
  const transcriptionRequests = useRef(new Map<string, string>())
  const answerRequests = useRef(new Map<string, { requestId: string; answer: { questionId: string; response: string; hintCount: number; updatedAt: number } }>())
  const answerTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const answerQueue = useRef<Promise<void>>(Promise.resolve())
  const printRef = useRef<HTMLDivElement>(null)
  const catalog = useResource<'student-knowledge'>(knowledgeAddress(session.id, { kind: 'catalog' }, catalogRefresh))
  const records = useResource<'student-exams'>(examAddress(session.id, { kind: 'list' }, refresh))
  const model: Model = records.value?.papers && records.value.attempts ? { papers: records.value.papers, attempts: records.value.attempts, ...(records.value.workspaceId ? { workspaceId: records.value.workspaceId } : {}) } : { papers: [], attempts: [] }
  const books = catalog.value?.kind === 'catalog' ? catalog.value.books.filter(book => book.index && book.indexState === 'current' && book.book.enabled !== false) : []
  const answers = new Map((attempt?.answers ?? []).map(row => [row.questionId, row.response]))
  const photoByPage = useMemo(() => new Map((attempt?.photos ?? []).filter(photo => photo.state === 'selected').map(photo => [photo.pageNumber, photo])), [attempt?.photos])

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    if (lock.current) return false
    lock.current = true; setBusy(true); setError('')
    try { await action(); return true } catch (reason) { setError(reason instanceof Error ? reason.message : t('failed')); return false }
    finally { lock.current = false; setBusy(false) }
  }
  function requestId(key: string) { if (!requestIds.current.has(key)) requestIds.current.set(key, crypto.randomUUID()); return requestIds.current.get(key)! }
  function startSetup() {
    setPendingStart(undefined); setVersion(undefined); setVersionId(''); setVersionRevision(0); setSealed(false); setAttempt(undefined); setReview([]); setAnswerDrafts({}); setTab('rubric'); setView('setup')
  }
  async function saveDraft(announce = false): Promise<ExamVersionReceipt> {
    if (!session || !version) throw new Error(t('failed'))
    const key = `draft:${version.paperId}:${versionId}:${versionRevision}:${JSON.stringify(version)}`
    const result = await examActions.command(session.id, { action: 'save-draft', requestId: requestId(key), version, ...(versionId ? { versionId, revision: versionRevision } : {}) })
    if (!isVersion(result)) throw new Error(t('failed'))
    requestIds.current.delete(key)
    setVersion(result.version); setVersionId(result.versionId); setVersionRevision(result.revision); setSealed(false); setRefresh(value => value + 1)
    if (announce) props.notify?.(t('savedDraftNotice'), true)
    return result
  }
  async function seal(revision: number): Promise<void> {
    if (!session || !versionId || !version) return
    const result = await examActions.command(session.id, { action: 'seal', requestId: requestId(`seal:${versionId}:${revision}`), paperId: version.paperId, versionId, revision })
    if (!isVersion(result)) throw new Error(t('failed'))
    setVersion(result.version); setVersionRevision(result.revision); setSealed(true); setRefresh(value => value + 1)
    props.notify?.(t('sealedNotice'), true)
  }
  function requestStart(paperId: string, selectedVersionId: string, mode: 'online' | 'paper') {
    setPendingStart({ paperId, versionId: selectedVersionId, mode })
  }
  async function begin(paperId: string, selectedVersionId: string, selectedMode: 'online' | 'paper') {
    if (!session) return
    const key = `start:${selectedVersionId}:${selectedMode}`
    const result = await examActions.command(session.id, { action: 'start', requestId: requestId(key), paperId, versionId: selectedVersionId, mode: selectedMode })
    if (!isAttempt(result)) throw new Error(t('failed'))
    requestIds.current.delete(key)
    setPendingStart(undefined)
    setAttempt(result); setConfirmSubmit(false); setAnswerDrafts(Object.fromEntries(result.answers.map(answer => [answer.questionId, answer.response]))); setReview(result.review.length ? result.review : version ? emptyReview(version) : []); setView(selectedMode === 'online' ? 'attempt' : 'print'); setRefresh(value => value + 1)
    setDateDraft(result.actualDate ?? ''); setDurationDraft(result.durationMinutes?.toString() ?? '')
  }
  async function loadVersion(card: ExamPaperCard) {
    if (!session) return
    const result = await examActions.command(session.id, { action: 'get-version', versionId: card.versionId })
    if (!isVersion(result)) throw new Error(t('failed'))
    setPendingStart(undefined); setVersion(result.version); setVersionId(result.versionId); setVersionRevision(result.revision); setSealed(result.sealed); setTab(result.sealed ? 'student' : 'rubric'); setView('paper')
  }
  async function loadAttempt(id: string) {
    if (!session) return
    const value = await examActions.command(session.id, { action: 'get-attempt', attemptId: id })
    if (!isAttempt(value)) throw new Error(t('failed'))
    setPendingStart(undefined)
    const versionReply = await examActions.command(session.id, { action: 'get-version', versionId: value.versionId })
    if (!isVersion(versionReply)) throw new Error(t('failed'))
    setVersion(versionReply.version); setVersionId(value.versionId); setVersionRevision(versionReply.revision); setSealed(versionReply.sealed)
    setAttempt(value); setAnswerDrafts(Object.fromEntries(value.answers.map(answer => [answer.questionId, answer.response]))); setReview(value.review.length ? value.review : emptyReview(versionReply.version))
    setDateDraft(value.actualDate ?? ''); setDurationDraft(value.durationMinutes?.toString() ?? '')
    setView(value.state === 'confirmed' ? 'result' : value.mode === 'paper' && value.state === 'in-progress' ? 'print' : value.state === 'review' || value.state === 'submitted' || value.mode === 'paper' ? 'review' : 'attempt')
  }
  const loadedNavigation = useRef(-1)
  const attemptRef = useRef(attempt)
  attemptRef.current = attempt
  const answerDraftsRef = useRef(answerDrafts)
  answerDraftsRef.current = answerDrafts
  const dirtyQuestions = useRef(new Set<string>())
  useEffect(() => { dirtyQuestions.current.clear() }, [attempt?.id])
  useEffect(() => {
    if ((!initialAttemptId && !initialVersionId) || loadedNavigation.current === navigationSequence) return
    loadedNavigation.current = navigationSequence
    if (initialAttemptId) { void run(() => loadAttempt(initialAttemptId)); return }
    if (initialVersionId) {
      void run(async () => {
        const result = await examActions.command(session.id, { action: 'get-version', versionId: initialVersionId })
        if (!isVersion(result)) throw new Error(t('failed'))
        setPendingStart(undefined); setVersion(result.version); setVersionId(result.versionId); setVersionRevision(result.revision); setSealed(result.sealed); setTab(result.sealed ? 'student' : 'rubric'); setView('paper')
      })
    }
  }, [initialAttemptId, initialVersionId, navigationSequence, session.id])
  async function submitAnswer(question: ExamQuestion, response = answerDraftsRef.current[question.id] ?? '') {
    const currentAttempt = attemptRef.current
    if (!currentAttempt) return
    const key = `answer:${currentAttempt.id}:${question.id}:${response}`
    let receipt = answerRequests.current.get(key)
    if (!receipt) {
      receipt = { requestId: crypto.randomUUID(), answer: { questionId: question.id, response, hintCount: currentAttempt.answers.find(answer => answer.questionId === question.id)?.hintCount ?? 0, updatedAt: Date.now() } }
      answerRequests.current.set(key, receipt)
    }
    const result = await examActions.command(session.id, { action: 'answer', requestId: receipt.requestId, attemptId: currentAttempt.id, answer: receipt.answer })
    if (!isAttempt(result)) throw new Error(t('failed'))
    answerRequests.current.delete(key)
    attemptRef.current = result
    if ((answerDraftsRef.current[question.id] ?? '') === response) dirtyQuestions.current.delete(question.id)
    setAttempt(result)
  }
  async function submitAttempt() {
    if (!session || !attemptRef.current) return
    for (const timer of answerTimers.current.values()) clearTimeout(timer)
    answerTimers.current.clear()
    await answerQueue.current
    const currentAttempt = attemptRef.current
    const saved = new Map(currentAttempt.answers.map(item => [item.questionId, item.response]))
    for (const question of version?.questions ?? []) {
      const response = answerDraftsRef.current[question.id] ?? ''
      if ((saved.get(question.id) ?? '') !== response) await submitAnswer(question, response)
    }
    const key = `submit:${currentAttempt.id}`
    const result = await examActions.command(session.id, { action: 'submit', requestId: requestId(key), attemptId: currentAttempt.id })
    if (!isAttempt(result)) throw new Error(t('failed'))
    requestIds.current.delete(key)
    setAttempt(result); setReview(result.review); setView('review')
  }
  async function saveReview(announce = false): Promise<ExamAttemptView> {
    if (!session || !attempt) throw new Error(t('failed'))
    const duration = durationDraft === '' ? null : Number(durationDraft)
    const key = `review:${attempt.id}:${attempt.rowRevision}:${JSON.stringify(review)}:${dateDraft}:${durationDraft}`
    const result = await examActions.command(session.id, { action: 'review', requestId: requestId(key), attemptId: attempt.id, revision: attempt.rowRevision, actualDate: dateDraft || null, durationMinutes: duration, answers: review })
    if (!isAttempt(result)) throw new Error(t('failed'))
    requestIds.current.delete(key)
    setAttempt(result); setReview(result.review); setDateDraft(result.actualDate ?? ''); setDurationDraft(result.durationMinutes?.toString() ?? '')
    if (announce) props.notify?.(t('reviewSavedNotice'), true)
    return result
  }
  async function confirmResult() {
    if (!session || !attempt) return
    let current = attempt
    if (JSON.stringify(review) !== JSON.stringify(attempt.review) || dateDraft !== (attempt.actualDate ?? '') || durationDraft !== (attempt.durationMinutes?.toString() ?? '')) {
      current = await saveReview()
    }
    const confirmKey = `confirm:${current.id}:${current.rowRevision}`
    const result = await examActions.command(session.id, { action: 'confirm', requestId: requestId(confirmKey), attemptId: current.id, revision: current.rowRevision })
    if (!isAttempt(result)) throw new Error(t('failed'))
    requestIds.current.delete(confirmKey)
    setAttempt(result); setReview(result.review); setView('result'); setRefresh(value => value + 1)
    props.notify?.(t('resultSaved'), true)
  }
  async function transcribeAttempt() {
    if (!attempt) return
    const key = `transcription:${attempt.id}:${attempt.rowRevision}`
    let request = transcriptionRequests.current.get(key)
    if (!request) { request = crypto.randomUUID(); transcriptionRequests.current.set(key, request) }
    try {
      const result = await examActions.recognize(session.id, attempt.id, request, attempt.rowRevision, retryTranscription)
      transcriptionRequests.current.delete(key); setRetryTranscription(false); setAttempt(result); setReview(result.review)
    } catch (error) { transcriptionRequests.current.delete(key); setRetryTranscription(true); throw error }
  }
  useEffect(() => {
    if (view !== 'attempt' || !attempt || !version) return
    for (const question of version.questions) {
      if (!Object.hasOwn(answerDrafts, question.id)) continue
      const response = answerDrafts[question.id] ?? ''
      if (attempt.answers.find(answer => answer.questionId === question.id)?.response === response) continue
      const key = `${attempt.id}:${question.id}`
      const old = answerTimers.current.get(key)
      if (old) clearTimeout(old)
      answerTimers.current.set(key, setTimeout(() => {
        answerTimers.current.delete(key)
        answerQueue.current = answerQueue.current.then(() => submitAnswer(question, response)).catch(reason => { setError(reason instanceof Error ? reason.message : t('failed')) })
      }, 500))
    }
    return () => { for (const timer of answerTimers.current.values()) clearTimeout(timer); answerTimers.current.clear() }
  }, [answerDrafts, attempt?.id, attempt?.answers, version?.questions, view])
  useEffect(() => {
    if (!attempt || !records.value?.attempts) return
    const latest = records.value.attempts.find(item => item.id === attempt.id)
    if (!latest || latest.rowRevision <= attempt.rowRevision) return
    const dirty = view === 'review' && (JSON.stringify(review) !== JSON.stringify(attempt.review) || dateDraft !== (attempt.actualDate ?? '') || durationDraft !== (attempt.durationMinutes?.toString() ?? ''))
    if (dirty) { setError(t('conflict')); return }
    setAttempt(latest)
    if (view === 'review') { setReview(latest.review); setDateDraft(latest.actualDate ?? ''); setDurationDraft(latest.durationMinutes?.toString() ?? '') }
    if (view === 'attempt') {
      const prevSaved = new Map(attempt.answers.map(answer => [answer.questionId, answer.response]))
      setAnswerDrafts(current => {
        const next: Record<string, string> = {}
        for (const answer of latest.answers) next[answer.questionId] = answer.response
        // Preserve in-progress local edits (including reverting back to an earlier value) until flushed.
        for (const [questionId, value] of Object.entries(current)) {
          if (dirtyQuestions.current.has(questionId) || value !== (prevSaved.get(questionId) ?? '')) next[questionId] = value
        }
        return next
      })
    }
    if (latest.state === 'confirmed') setView('result')
  }, [records.value?.attempts, attempt?.id])
  useEffect(() => {
    if (!pairing) return
    const wait = pairing.expiresAt - Date.now()
    if (wait <= 0) { setPairing(undefined); return }
    const timer = window.setTimeout(() => setPairing(undefined), wait)
    return () => window.clearTimeout(timer)
  }, [pairing])
  useEffect(() => {
    setCompanionExamQuiet(view === 'attempt' && version?.rules.kind === 'exam')
    return () => setCompanionExamQuiet(false)
  }, [view, version?.rules.kind])
  useEffect(() => {
    if (view !== 'attempt' || !attempt) { setElapsedSeconds(0); return }
    const startAt = attempt.startedAt || Date.now()
    const sync = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startAt) / 1000)))
    sync()
    const timer = window.setInterval(sync, 1000)
    return () => window.clearInterval(timer)
  }, [view, attempt?.id, attempt?.startedAt])
  async function backToList() {
    setConfirmSubmit(false)
    if (view === 'attempt' && version && attempt) {
      for (const timer of answerTimers.current.values()) clearTimeout(timer)
      answerTimers.current.clear()
      await answerQueue.current
      const latestAttempt = attemptRef.current ?? attempt
      const saved = new Map(latestAttempt.answers.map(item => [item.questionId, item.response]))
      for (const question of version.questions) {
        const response = answerDraftsRef.current[question.id] ?? ''
        if ((saved.get(question.id) ?? '') !== response) await submitAnswer(question, response)
      }
    } else if (view === 'review' && attempt && version && (JSON.stringify(review) !== JSON.stringify(attempt.review) || dateDraft !== (attempt.actualDate ?? '') || durationDraft !== (attempt.durationMinutes?.toString() ?? ''))) await saveReview()
    else if (view === 'paper' && version && !sealed) await saveDraft()
    setPendingStart(undefined); setRefresh(value => value + 1); setView('list')
  }
  const answeredCount = version ? version.questions.filter(question => (answerDrafts[question.id] ?? answers.get(question.id) ?? '').trim().length > 0).length : 0
  const unansweredCount = version ? version.questions.length - answeredCount : 0
  const titleBar = <header className={css.header}><div><h1>{t('title')}</h1><p>{view === 'attempt' ? t('focusExitHint') : t('intro')}</p></div><div className={css.actions}>{view !== 'list' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(backToList)}>{t('back')}</Button>}{view !== 'attempt' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRefresh(value => value + 1)}>{t('refresh')}</Button>}{view === 'list' && <Button variant="primary" onClick={startSetup}>{t('create')}</Button>}</div></header>

  return <main className={css.root}><div className={css.page}>
    {titleBar}
    {pendingStart && <section className={css.confirmBox} role="alert">
      <p>{t('retakeHelp')}</p><p>{t(pendingStart.mode)}</p>
      <div className={css.actions}>
        {model.attempts.filter(item => item.versionId === pendingStart.versionId && item.mode === pendingStart.mode && item.state === 'in-progress').slice(0, 1).map(item => <Button key={item.id} variant="outline" disabled={busy} onClick={() => void run(async () => { await loadAttempt(item.id); setPendingStart(undefined) })}>{t('continueAnswering')} · {item.code}</Button>)}
        <Button autoFocus variant="primary" disabled={busy} onClick={() => void run(() => begin(pendingStart.paperId, pendingStart.versionId, pendingStart.mode))}>{t('confirmStart')}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => setPendingStart(undefined)}>{t('cancel')}</Button>
      </div>
    </section>}
    {workspaces.length > 1 && view !== 'attempt' && <label className={css.workspace}>{t('workspace')}<select value={session.cwd} onChange={event => selectWorkspace(event.target.value)}>{workspaces.map(item => <option key={item.id} value={item.cwd}>{item.cwd}</option>)}</select></label>}
    {error && <p className={css.error} role="alert">{error}</p>}
    {records.status === 'failed' && <p className={css.error} role="alert">{records.failure?.message ?? t('failed')}</p>}
    {view === 'list' && <section className={css.stack}>
      <section><span className={css.roleTag}>{t('studentSection')}</span><h2>{t('attempts')}</h2>{records.status !== 'failed' && !model.attempts.length && <p className={css.note}>{t('none')}</p>}
        {model.attempts.map(item => <article className={css.row} key={item.id}><div><strong>{item.title}</strong><small>{item.code} · v{item.versionNumber} · {t(item.mode)}</small></div><span className={css.state}>{t(({ 'in-progress': 'inProgress', 'awaiting-pages': 'awaitingPages', review: 'review', confirmed: 'confirmed', submitted: 'submitted' } as const)[item.state])}</span>{item.result && <b>{item.result.score} / {item.result.totalPoints}</b>}<Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => loadAttempt(item.id))}>{t(item.state === 'confirmed' ? 'result' : item.state === 'in-progress' ? item.mode === 'online' ? 'continueAnswering' : 'reprint' : item.state === 'awaiting-pages' ? 'viewUploads' : 'manualReview')}</Button>{item.mode === 'paper' && item.state !== 'in-progress' && <Button size="sm" variant="ghost" onClick={() => void run(async () => { await loadAttempt(item.id); setView('print') })}>{t('reprint')}</Button>}</article>)}
      </section>
      <section><span className={css.roleTag}>{t('parentSection')}</span><h2>{t('papers')}</h2>{records.status !== 'failed' && !model.papers.length && <p className={css.note}>{t('empty')}</p>}
        {model.papers.map(card => <article key={card.id} className={css.row}><div><strong>{card.title}</strong><small>{subjectName(card.subject, t)} · v{card.versionNumber} · {t('paperStats').replace('{n}', String(card.questionCount)).replace('{p}', String(card.totalPoints))}</small></div><span className={css.state}>{t(card.sealed ? 'sealed' : 'draft')}</span><div className={css.actions}>{card.latestAttemptId && <Button size="sm" variant="ghost" onClick={() => void run(() => loadAttempt(card.latestAttemptId!))}>{t('attempts')}</Button>}<Button size="sm" variant="outline" onClick={() => void run(() => loadVersion(card))}>{t(card.sealed ? 'preview' : 'edit')}</Button></div></article>)}
      </section>
    </section>}

    {view === 'setup' && <ExamSetup
      books={books}
      busy={busy}
      retryGeneration={retryGeneration}
      {...(props.onManageBooks ? { onManageBooks: props.onManageBooks } : {})}
      {...(examActions.createChineseSheet ? { createChineseSheet: request => { void run(async () => { const saved = await examActions.createChineseSheet!(session.id, request); setVersion(saved.version); setVersionId(saved.versionId); setVersionRevision(saved.revision); setSealed(false); setTab('rubric'); setView('paper'); setRefresh(value => value + 1) }) } } : {})}
      {...(examActions.listChineseWordbook ? { listChineseWordbook: bookId => examActions.listChineseWordbook!(session.id, bookId) } : {})}
      {...(examActions.listChinesePassages ? { listChinesePassages: (bookId, lessonId) => examActions.listChinesePassages!(session.id, bookId, lessonId) } : {})}
      {...(examActions.listChineseMistakes ? { listChineseMistakes: () => examActions.listChineseMistakes!(session.id) } : {})}
      {...(examActions.createEnglishSheet ? { createEnglishSheet: request => { void run(async () => { const saved = await examActions.createEnglishSheet!(session.id, request); setVersion(saved.version); setVersionId(saved.versionId); setVersionRevision(saved.revision); setSealed(false); setTab('rubric'); setView('paper'); setRefresh(value => value + 1) }) } } : {})}
      {...(examActions.listEnglishWordbook ? { listEnglishWordbook: bookId => examActions.listEnglishWordbook!(session.id, bookId) } : {})}
      {...(examActions.listEnglishMistakes ? { listEnglishMistakes: () => examActions.listEnglishMistakes!(session.id) } : {})}
      learnerGrade={learnerGrade}
      createMentalMathDraft={draft => { void run(async () => { const result = await examActions.command(session.id, { action: 'save-draft', requestId: crypto.randomUUID(), version: draft }); if (!isVersion(result)) throw new Error(t('failed')); setVersion(result.version); setVersionId(result.versionId); setVersionRevision(result.revision); setSealed(false); setTab('rubric'); setView('paper'); setRefresh(value => value + 1) }) }}
      t={t}
      generate={request => { setRetryGeneration(false); void run(async () => { const saved = await examActions.generate(session.id, request); setVersion(saved.version); setVersionId(saved.versionId); setVersionRevision(saved.revision); setSealed(false); setView('paper'); setRefresh(value => value + 1) }).then(success => { if (!success) setRetryGeneration(true) }) }}
    />}

    {version && view === 'paper' && <section className={css.stack}>
      <div className={css.between}><div><h2>{version.title}</h2><p>{version.scopeTitle} · {t('paperStats').replace('{n}', String(version.questions.length)).replace('{p}', String(version.totalPoints))} · v{versionRevision ? model.papers.find(card => card.id === version.paperId)?.versionNumber ?? '' : ''}</p></div><SegmentedControl id="exam-preview" label={t('preview')} value={tab} onChange={setTab} options={[{ value: 'student', label: t('studentPaper') }, { value: 'rubric', label: t('answerGuide') }]} /></div>
      {tab === 'student' ? <><div className={css.paperPreview}><h2>{version.title}</h2><p>{version.scopeTitle} · {t('paperStats').replace('{n}', String(version.questions.length)).replace('{p}', String(version.totalPoints))}</p>{version.questions.map((question, index) => {
        const passage = question.passageId ? version.passages?.find(item => item.id === question.passageId) : undefined
        const prev = index > 0 ? version.questions[index - 1] : undefined
        const showPassage = !!passage && prev?.passageId !== passage.id
        return <article className={css.question} key={question.id}>{showPassage && <section className={css.passageBox}><strong>{t('sheetPassageTitle')}：{passage.title}</strong><ExamMathText text={passage.content} t={t} /></section>}<h3>{index + 1}.</h3><ExamMathText text={question.prompt} t={t} />{question.mathDiagram && <MathDiagramSvg diagram={question.mathDiagram} />}<ExamListeningPrompt question={question} bookId={version.bookId} sessionId={session.id} useResource={useResource<'student-knowledge'>} synthesizeSpeech={examActions.synthesizeSpeech} t={t} /><small>{question.maxPoints} {t('points')}</small>{question.options.map((option, optionIndex) => <div key={`${optionIndex}:${option}`}><span>{String.fromCharCode(65 + optionIndex)}. </span><ExamMathText text={option} t={t} /></div>)}<QuestionAnswerArea question={question} t={t} /></article>
      })}</div><p className={css.note}>{t('studentPrint')}</p></>
        : <ExamDraftEditor sessionId={session.id} transcript={examActions.transcript} version={version} disabled={sealed} {...(books.find(book => book.book.id === version.bookId) ? { book: books.find(book => book.book.id === version.bookId)! } : {})} change={setVersion} t={t} />}
      <div className={css.actions}>{sealed ? <><Button variant="primary" disabled={busy} onClick={() => requestStart(version.paperId, versionId, version.firstMode)}>{t(version.firstMode === 'online' ? 'startOnline' : 'startPaper')}</Button><Button variant="outline" disabled={busy} onClick={() => requestStart(version.paperId, versionId, version.firstMode === 'online' ? 'paper' : 'online')}>{t(version.firstMode === 'online' ? 'startPaper' : 'startOnline')}</Button><Button variant="ghost" disabled={busy} onClick={() => void run(async () => { const key = `new-version:${version.paperId}:${versionId}`; const next = await examActions.command(session.id, { action: 'new-version', requestId: requestId(key), paperId: version.paperId, versionId }); if (!isVersion(next)) throw new Error(t('failed')); requestIds.current.delete(key); setVersion(next.version); setVersionId(next.versionId); setVersionRevision(next.revision); setSealed(false); setTab('rubric') })}>{t('newVersion')}</Button></> : <><Button variant="outline" disabled={busy} onClick={() => void run(() => saveDraft(true))}>{t('save')}</Button><Button variant="primary" disabled={busy || tab !== 'rubric'} onClick={() => void run(async () => { const saved = await saveDraft(); await seal(saved.revision) })}>{t('seal')}</Button></>}</div>
    </section>}

    {view === 'attempt' && version && attempt && <section className={css.stack}>
      <div className={css.attemptBar}>
        <div><h2>{version.title}</h2><p>{attempt.code} · v{attempt.versionNumber} · {t('online')}</p></div>
        <div className={css.actions}>
          <span className={css.state}>{t('answeredProgress').replace('{done}', String(answeredCount)).replace('{total}', String(version.questions.length))}</span>
          <span className={css.state}>{t('elapsedTime').replace('{time}', formatElapsed(elapsedSeconds))}</span>
          {version.rules.timeLimitMinutes !== null && version.rules.timeLimitMinutes > 0 && <span className={css.state}>{t('timeLimitHint').replace('{n}', String(version.rules.timeLimitMinutes))}</span>}
        </div>
        <div className={css.progressTrack} role="progressbar" aria-label={t('answeredProgress').replace('{done}', String(answeredCount)).replace('{total}', String(version.questions.length))} aria-valuemin={0} aria-valuemax={version.questions.length} aria-valuenow={answeredCount}><span style={{ width: `${version.questions.length ? Math.round(answeredCount / version.questions.length * 100) : 0}%` }} /></div>
      </div>
      {(version.subject === 'chinese' || version.subject === 'english') && version.questions.some(q => q.kind === 'dictation' || q.kind === 'recitation') && <DictationPlayer subject={version.subject} questions={version.questions} sessionId={session.id} synthesizeSpeech={examActions.synthesizeSpeech} learnerGrade={learnerGrade} t={t} />}
      {version.questions.map((question, index) => {
        const passage = question.passageId ? version.passages?.find(item => item.id === question.passageId) : undefined
        const prev = index > 0 ? version.questions[index - 1] : undefined
        const showPassage = !!passage && prev?.passageId !== passage.id
        return <article className={css.question} key={question.id}>
          {showPassage && <section className={css.passageBox} aria-label={passage.title}><strong>{t('sheetPassageTitle')}：{passage.title}</strong><ExamMathText text={passage.content} t={t} /></section>}
          <div className={css.between}><div><h3>{index + 1}.</h3><ExamMathText text={question.prompt} t={t} />{question.mathDiagram && <MathDiagramSvg diagram={question.mathDiagram} />}</div><ExamListeningPrompt question={question} bookId={version.bookId} sessionId={session.id} useResource={useResource<'student-knowledge'>} synthesizeSpeech={examActions.synthesizeSpeech} t={t} /><small>{question.maxPoints} {t('points')}</small></div>
        {question.kind === 'single-choice' || question.kind === 'true-false' ? <div className={css.choice}>{(question.kind === 'single-choice' ? question.options : trueFalseOptions(question, t)).map((option, optionIndex) => <label key={`${optionIndex}:${option}`}><input type="radio" name={question.id} checked={(answerDrafts[question.id] ?? answers.get(question.id) ?? '') === option} onChange={() => { setConfirmSubmit(false); dirtyQuestions.current.add(question.id); setAnswerDrafts(value => ({ ...value, [question.id]: option })) }} /><ExamMathText text={option} t={t} /></label>)}</div> : <ExamTextAnswerInput subject={version.subject} question={question} value={answerDrafts[question.id] ?? answers.get(question.id) ?? ''} onChange={next => { setConfirmSubmit(false); dirtyQuestions.current.add(question.id); setAnswerDrafts(value => ({ ...value, [question.id]: next })) }} onBlur={() => { const response = answerDraftsRef.current[question.id] ?? ''; answerQueue.current = answerQueue.current.then(() => submitAnswer(question, response)).catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))) }} t={t} />}
        {version.rules.hintsAllowed && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { const key = `hint:${attempt.id}:${question.id}:${attempt.rowRevision}`; const result = await examActions.command(session.id, { action: 'hint', requestId: requestId(key), attemptId: attempt.id, questionId: question.id }); if (!('hint' in result)) throw new Error(t('failed')); requestIds.current.delete(key); setHints(value => ({ ...value, [question.id]: result.hint })); setRefresh(value => value + 1) })}>{t('useHint')}</Button>}{hints[question.id] && <div className={css.note}><ExamMathText text={hints[question.id]!} t={t} /></div>}
        {attempt.feedback?.find(item => item.questionId === question.id) && <p className={css.note}>{t(attempt.feedback.find(item => item.questionId === question.id)!.status)} · {attempt.feedback.find(item => item.questionId === question.id)!.reason}</p>}
      </article>})}
      {confirmSubmit && unansweredCount > 0 ? <div className={css.confirmBox} role="alert"><p>{t('unansweredWarn').replace('{n}', String(unansweredCount))}</p><div className={css.actions}><Button variant="primary" disabled={busy} onClick={() => { setConfirmSubmit(false); void run(submitAttempt) }}>{t('submitConfirm')}</Button><Button variant="outline" disabled={busy} onClick={() => setConfirmSubmit(false)}>{t('continueAnswering')}</Button></div></div> : <Button variant="primary" disabled={busy} onClick={() => { if (unansweredCount > 0) setConfirmSubmit(true); else void run(submitAttempt) }}>{t('submit')}</Button>}
    </section>}

    {view === 'print' && version && attempt && <section className={css.stack}>
      {(version.subject === 'chinese' || version.subject === 'english') && version.questions.some(q => q.kind === 'dictation' || q.kind === 'recitation') && <DictationPlayer subject={version.subject} questions={version.questions} sessionId={session.id} synthesizeSpeech={examActions.synthesizeSpeech} learnerGrade={learnerGrade} t={t} />}
      <p className={css.note}>{t('printHelp')}</p>{!model.workspaceId && <p className={css.error} role="status">{t('workspaceQrPending')}</p>}<div ref={printRef}><ExamPaper version={version} attempt={attempt} {...(model.workspaceId ? { workspaceId: model.workspaceId } : {})} t={t} /></div>
      <div className={css.screenOnly + ' ' + css.actions}><Button disabled={!model.workspaceId} onClick={() => void run(async () => { if (!printRef.current) throw new Error(t('failed')); await printExam(printRef.current, t) })}>{t('print')}</Button><Button variant="outline" disabled={busy} onClick={() => void run(async () => { setPairing(await examActions.pair(session.id)) })}>{t('phoneGrant')}</Button><Button variant="ghost" disabled={busy} onClick={() => void run(backToList)}>{t('back')}</Button></div>
      {pairing && <section className={css.qr}><QRCodeSVG title={t('phoneGrant')} size={200} value={JSON.stringify(pairing)} /><p>{t('phoneGrantHelp')}</p><textarea readOnly value={JSON.stringify(pairing)} /></section>}
    </section>}

    {attempt && version && view === 'review' && <section className={css.stack}><div><h2>{t('reviewTitle')}</h2><p>{attempt.code} · {attempt.title}</p></div>
      {attempt.mode === 'paper' && <section className={css.section}><div className={css.between}><h3>{t('uploadState')}</h3><Button size="sm" variant="outline" disabled={busy || attempt.state !== 'awaiting-pages' || new Set(attempt.photos.filter(photo => photo.state === 'selected').map(photo => photo.pageNumber)).size < attempt.expectedPageCount} onClick={() => void run(async () => { const key = `prepare-review:${attempt.id}`; const result = await examActions.command(session.id, { action: 'recognize', requestId: requestId(key), attemptId: attempt.id }); if (!isAttempt(result)) throw new Error(t('failed')); requestIds.current.delete(key); setAttempt(result); setReview(result.review) })}>{t('prepareReview')}</Button>{attempt.state === 'review' && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(transcribeAttempt)}>{t(retryTranscription ? 'retryTranscription' : 'transcribe')}</Button>}</div>
        {Array.from({ length: attempt.expectedPageCount }, (_, index) => index + 1).map(page => { const photo = photoByPage.get(page); return <article className={css.row} key={page}><strong>{t('page')} {page}</strong>{photo ? <>{photo.id} · {photo.state}<Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { const key = `select-photo:${attempt.id}:${attempt.rowRevision}:${page}:${photo.id}`; const result = await examActions.command(session.id, { action: 'select-photo', requestId: requestId(key), attemptId: attempt.id, pageNumber: page, photoId: photo.id, revision: attempt.rowRevision }); if (!isAttempt(result)) throw new Error(t('failed')); requestIds.current.delete(key); setAttempt(result); setReview(result.review) })}>{t('selectPhoto')}</Button><ExamImage actions={examActions} sessionId={session.id} attemptId={attempt.id} photoId={photo.id} t={t} /></> : <small>{t('noPhoto')}</small>}</article>})}
        {attempt.photos.filter(photo => photo.state !== 'selected').map(photo => <article key={photo.id} className={css.row}>{t('page')} {photo.pageNumber} · {photo.id}<Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { const key = `select-photo:${attempt.id}:${attempt.rowRevision}:${photo.pageNumber}:${photo.id}`; const result = await examActions.command(session.id, { action: 'select-photo', requestId: requestId(key), attemptId: attempt.id, pageNumber: photo.pageNumber, photoId: photo.id, revision: attempt.rowRevision }); if (!isAttempt(result)) throw new Error(t('failed')); requestIds.current.delete(key); setAttempt(result); setReview(result.review) })}>{t('selectPhoto')}</Button></article>)}
        {attempt.photos.filter(photo => photo.state === 'selected').length < attempt.expectedPageCount && <p className={css.note}>{t('missingPages').replace('{n}', String(attempt.expectedPageCount - new Set(attempt.photos.filter(photo => photo.state === 'selected').map(photo => photo.pageNumber)).size))}</p>}
      </section>}
      <div className={css.fields}><label>{t('date')}<input type="date" value={dateDraft} onChange={event => setDateDraft(event.target.value)} /></label>{attempt.mode === 'paper' && <label>{t('duration')}<input type="number" min={0} max={600} value={durationDraft} onChange={event => setDurationDraft(event.target.value)} /></label>}</div>
      {version.questions.map((question, index) => {
        const answer = review.find(row => row.questionId === question.id) ?? { questionId: question.id, response: '', status: 'pending' as const, score: null, reason: '' }
        const photoPage = examQuestionPage(version, index)
        const cropRect = attempt.mode === 'paper' ? examQuestionCropRect(version, index) : undefined
        const expected = question.acceptedAnswers[0] ?? ''
        const showChineseDiff = version.subject === 'chinese' && (question.kind === 'dictation' || question.kind === 'recitation') && !!expected && !!answer.response.trim()
        const showEnglishDiff = version.subject === 'english' && (question.kind === 'dictation' || question.kind === 'recitation') && !!expected && !!answer.response.trim()
        const columnProblem = version.subject === 'math' && question.kind === 'written-calculation' ? parseColumnArithmetic(question.prompt) : undefined
        const columnDiag = columnProblem && answer.response.trim() ? diagnoseColumnWork(columnProblem, parseColumnWorkAnswer(columnProblem, answer.response)) : undefined
        const passage = question.passageId ? version.passages?.find(item => item.id === question.passageId) : undefined
        const prevReview = index > 0 ? version.questions[index - 1] : undefined
        const showPassage = !!passage && prevReview?.passageId !== passage.id
        return <article className={css.question} key={question.id}>
          {showPassage && <section className={css.passageBox} aria-label={passage.title}><strong>{t('sheetPassageTitle')}：{passage.title}</strong><ExamMathText text={passage.content} t={t} /></section>}
          <div className={css.between}><div><h3>{index + 1}.</h3><ExamMathText text={question.prompt} t={t} />{question.mathDiagram && <MathDiagramSvg diagram={question.mathDiagram} />}</div><ExamListeningPrompt question={question} bookId={version.bookId} sessionId={session.id} useResource={useResource<'student-knowledge'>} synthesizeSpeech={examActions.synthesizeSpeech} parent t={t} /><small>{question.maxPoints} {t('points')}</small></div><ConceptLine question={question} t={t} />{/[$\\]/u.test(question.acceptedAnswers.join(' / ')) ? <div><strong>{t('answer')}:</strong><ExamMathText text={question.acceptedAnswers.join(' / ')} t={t} /></div> : <p>{t('answer')}: {question.acceptedAnswers.join(' / ')}</p>}{/[$\\]/u.test(question.rubric) ? <div><strong>{t('rubric')}:</strong><ExamMathText text={question.rubric} t={t} /></div> : <p>{t('rubric')}: {question.rubric}</p>}<AnswerRulesLine question={question} t={t} />
        {columnDiag && !columnDiag.isCorrect && <div className={css.mathWarn}><strong>{t('columnDiagnosisLabel')}</strong>：{columnDiag.notes.join('；')}</div>}
        {question.rubricSteps && <RubricStepChecklist question={question} t={t} onApply={(score, status) => setReview(value => value.map(row => row.questionId === question.id ? { ...row, score, status } : row))} />}
        {(question.kind === 'dictation' || question.kind === 'recitation') && <small className={css.note}>{t('sheetSuggestedTag').replace('{tag}', t(version.subject === 'english' ? 'enSheetTagSpelling' : question.kind === 'dictation' ? 'sheetTagTypo' : 'sheetTagRecitation'))}</small>}
        {showChineseDiff && <div className={css.reviewDiff} aria-label={t('sheetReviewDiff')}><small className={css.note}>{t('sheetReviewDiff')}</small><div>{diffLearnerText(expected, answer.response, { ignorePunctuation: questionAnswerRules(question).ignorePunctuation }).map((part, partIndex) => part.added ? <ins key={partIndex}>{part.value}</ins> : part.removed ? <del key={partIndex}>{part.value}</del> : <span key={partIndex}>{part.value}</span>)}</div></div>}
        {showEnglishDiff && <div className={css.reviewDiff} aria-label={t('enSheetReviewDiff')}><small className={css.note}>{t('enSheetReviewDiff')}</small><div>{diffEnglishSpelling(expected, answer.response, { caseSensitive: questionAnswerRules(question).caseSensitive }).map((part, partIndex) => part.added ? <ins key={partIndex}>{part.value}</ins> : part.removed ? <del key={partIndex}>{part.value}</del> : <span key={partIndex}>{part.value}</span>)}</div></div>}
        {attempt.mode === 'paper' && photoByPage.get(photoPage) && <ExamImage actions={examActions} sessionId={session.id} attemptId={attempt.id} photoId={photoByPage.get(photoPage)!.id} {...(cropRect ? { cropRect } : {})} t={t} />}
        <div className={css.fields}><label>{t('response')}<textarea rows={2} value={answer.response} onChange={event => setReview(value => value.map(row => row.questionId === question.id ? { ...row, response: event.target.value, status: 'pending', score: null } : row))} /></label><label>{t('status')}<select value={answer.status} onChange={event => { const status = event.target.value as ReviewedAnswer['status']; setReview(value => value.map(row => row.questionId === question.id ? { ...row, status, score: status === 'correct' ? question.maxPoints : status === 'incorrect' || status === 'blank' ? 0 : null, response: status === 'blank' ? '' : row.response } : row)) }}>{(['pending', 'unreadable', 'correct', 'incorrect', 'partial', 'blank'] as const).map(status => <option key={status} value={status}>{t(status)}</option>)}</select></label><label>{t('score')}<input type="number" min={0} max={question.maxPoints} step={0.5} value={answer.score ?? ''} onChange={event => setReview(value => value.map(row => row.questionId === question.id ? { ...row, score: event.target.value === '' ? null : Number(event.target.value) } : row))} /></label></div>
        <label>{t('reason')}<textarea rows={2} value={answer.reason} onChange={event => setReview(value => value.map(row => row.questionId === question.id ? { ...row, reason: event.target.value } : row))} /></label>
      </article>})}
      <div className={css.footer}><strong>{t('verifiedScore')}: {resultPoints(review)} / {version.totalPoints}</strong><span>{pendingCount(review) ? t('unresolved').replace('{n}', String(pendingCount(review))) : ''}</span><div className={css.actions}>{attempt.mode === 'paper' && <Button variant="ghost" disabled={busy || !model.workspaceId} onClick={() => setView('print')}>{t('reprint')}</Button>}<Button variant="outline" disabled={busy} onClick={() => void run(() => saveReview(true))}>{t('saveReview')}</Button><Button variant="primary" disabled={busy || pendingCount(review) > 0} onClick={() => void run(confirmResult)}>{t('confirm')}</Button></div></div>
    </section>}

    {attempt && view === 'result' && <section className={css.stack}><h2>{t('finalScore')}: {attempt.result?.score} / {attempt.result?.totalPoints}</h2><p>{attempt.title} · {attempt.code} · v{attempt.versionNumber}</p>{attempt.review.map((answer, index) => <article className={css.row} key={answer.questionId}><span>{index + 1}. {t(answer.status)}</span><span>{answer.score} {t('points')}</span><small>{answer.reason}</small>{version?.questions.find(question => question.id === answer.questionId) && <ExamListeningPrompt question={version.questions.find(question => question.id === answer.questionId)!} bookId={version.bookId} parent synthesizeSpeech={examActions.synthesizeSpeech} sessionId={session.id} useResource={useResource<'student-knowledge'>} t={t} />}{corrections && <CorrectionEditor answer={answer} question={version?.questions.find(question => question.id === answer.questionId)} t={t} save={async value => { const key = `correct:${attempt.id}:${attempt.rowRevision}:${JSON.stringify(value)}`; const result = await examActions.command(session.id, { action: 'correct', requestId: requestId(key), attemptId: attempt.id, question: value, revision: attempt.rowRevision }); if (!isAttempt(result)) throw new Error(t('failed')); requestIds.current.delete(key); setAttempt(result); setReview(result.review); setRefresh(n => n + 1); props.notify?.(t('corrected'), true) }} />}</article>)}<div className={css.actions}><Button variant="outline" onClick={() => setCorrections(!corrections)}>{t(corrections ? 'close' : 'correction')}</Button><Button variant="primary" onClick={props.onMistakes}>{t('openMistakes')}</Button><Button variant="outline" onClick={props.onProfile}>{t('openProfile')}</Button>{attempt.mode === 'paper' && <Button variant="ghost" disabled={!model.workspaceId} onClick={() => setView('print')}>{t('reprint')}</Button>}{version && <Button variant="ghost" disabled={busy} onClick={() => requestStart(attempt.paperId, attempt.versionId, attempt.mode)}>{t('retake')}</Button>}<Button variant="ghost" onClick={() => void run(backToList)}>{t('back')}</Button></div></section>}
  </div></main>
}

function ExamTextAnswerInput({ subject, question, value, onChange, onBlur, t }: { subject: ExamVersion['subject']; question: ExamQuestion; value: string; onChange(next: string): void; onBlur(): void; t: Translate }) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const columnProblem = subject === 'math' && question.kind === 'written-calculation' ? parseColumnArithmetic(question.prompt) : undefined
  const multiline = question.kind === 'word-problem' || question.kind === 'written-calculation' || question.kind === 'short-answer' || (question.kind === 'mental-math' && !!question.subItems?.length)
  return <div className={css.stack}>
    {columnProblem && <MathColumnCalcInput problem={columnProblem} value={value} onChange={onChange} onBlur={onBlur} markHint={t('columnCalcHint')} />}
    <label>{t('answerInput')}{multiline
      ? <textarea ref={inputRef as React.RefObject<HTMLTextAreaElement | null>} rows={3} value={value} onChange={event => onChange(event.target.value)} onBlur={onBlur} />
      : <input ref={inputRef as React.RefObject<HTMLInputElement | null>} value={value} onChange={event => onChange(event.target.value)} onBlur={onBlur} />}</label>
    {subject === 'math' && <MathSymbolBar targetRef={inputRef} value={value} onChange={onChange} toggleLabel={t('mathSymbolsToggle')} toolbarLabel={t('mathSymbolsLabel')} />}
  </div>
}
function RubricStepChecklist({ question, t, onApply }: { question: ExamQuestion; t: Translate; onApply(score: number, status: ReviewedAnswer['status']): void }) {
  const [checked, setChecked] = useState<number[]>([])
  const steps = question.rubricSteps ?? []
  return <fieldset><legend>{t('rubricStepCheck')}</legend><div className={css.choice}>
    {steps.map((step, idx) => <label key={`${idx}:${step.label}`}><input type="checkbox" checked={checked.includes(idx)} onChange={event => {
      const next = event.target.checked ? [...checked, idx] : checked.filter(item => item !== idx)
      setChecked(next)
      const score = Math.round(steps.reduce((acc, item, i) => acc + (next.includes(i) ? item.points : 0), 0) * 100) / 100
      const status: ReviewedAnswer['status'] = score >= question.maxPoints ? 'correct' : score > 0 ? 'partial' : 'incorrect'
      onApply(score, status)
    }} />{step.label}（{step.points} {t('points')}）</label>)}
  </div></fieldset>
}
function ConceptLine({ question, t }: { question: ExamQuestion; t: Translate }) { return <small className={css.note}>{t('concept')}: {question.concepts.map(item => item.conceptTitle).join(' · ')}</small> }
function AnswerRulesLine({ question, t }: { question: ExamQuestion; t: Translate }) {
  const rules = questionAnswerRules(question)
  const active = [
    !rules.caseSensitive && t('ruleIgnoreCase'),
    rules.ignoreSpaces && t('ruleIgnoreSpaces'),
    rules.ignorePunctuation && t('ruleIgnorePunctuation'),
    rules.ignoreHyphen && t('ruleIgnoreHyphen'),
    rules.contractionInsensitive && t('ruleIgnoreContractions'),
    rules.normalizeMathOperators && t('ruleMathOperators'),
    rules.normalizeTrailingZeros && t('ruleTrailingZeros'),
    rules.normalizeRemainder && t('ruleRemainder'),
    rules.equivalentFractionDecimal && t('ruleFractionDecimal'),
    rules.normalizeUnitAlias && t('ruleUnitAlias'),
  ].filter(Boolean)
  return <small className={css.note}>{t('answerRules')}: {active.length ? active.join(' · ') : t('none')}</small>
}
function ExamImage({ actions, sessionId, attemptId, photoId, cropRect, t }: { actions: ExamActions; sessionId: StudentSessionId; attemptId: string; photoId: string; cropRect?: ExamQuestionCrop; t: Translate }) {
  const [image, setImage] = useState<{ data: string; mediaType: string } | undefined>(undefined), [failure, setFailure] = useState('')
  const [cropped, setCropped] = useState(!!cropRect)
  const [croppedUrl, setCroppedUrl] = useState('')
  useEffect(() => { let active = true; setImage(undefined); setFailure(''); setCroppedUrl(''); void actions.image(sessionId, attemptId, photoId).then(value => { if (active) setImage(value) }).catch(reason => { if (active) setFailure(reason instanceof Error ? reason.message : t('failed')) }); return () => { active = false } }, [actions, sessionId, attemptId, photoId, t])
  useEffect(() => {
    if (!image || !cropRect || !cropped) { setCroppedUrl(''); return }
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled || !img.naturalWidth || !img.naturalHeight) return
      const sx = Math.floor(cropRect.x * img.naturalWidth), sy = Math.floor(cropRect.y * img.naturalHeight)
      const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.ceil(cropRect.width * img.naturalWidth)))
      const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.ceil(cropRect.height * img.naturalHeight)))
      const canvas = document.createElement('canvas')
      canvas.width = sw; canvas.height = sh
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
      try { setCroppedUrl(canvas.toDataURL('image/jpeg', 0.9)) } catch { setCroppedUrl('') }
    }
    img.src = `data:${image.mediaType};base64,${image.data}`
    return () => { cancelled = true }
  }, [image, cropRect?.x, cropRect?.y, cropRect?.width, cropRect?.height, cropped])
  if (!image) return <p role={failure ? 'alert' : 'status'} className={css.note}>{failure || t('loading')}</p>
  const src = cropped && croppedUrl ? croppedUrl : `data:${image.mediaType};base64,${image.data}`
  return <div className={css.stack}>
    {cropRect && <div className={css.actions}>
      <Button type="button" size="sm" variant={cropped ? 'primary' : 'outline'} onClick={() => setCropped(true)}>{t('cropView')}</Button>
      <Button type="button" size="sm" variant={!cropped ? 'primary' : 'outline'} onClick={() => setCropped(false)}>{t('fullPageView')}</Button>
    </div>}
    <img className={css.sourceImage} alt={t('sourceImage')} data-exam-cropped={cropped && !!cropRect ? 'true' : 'false'} src={src} />
  </div>
}
function CorrectionEditor({ answer, question, t, save }: { answer: ReviewedAnswer; question: ExamQuestion | undefined; t: Translate; save(value: ReviewedAnswer): Promise<void> }) {
  const [value, setValue] = useState(answer), [busy, setBusy] = useState(false), [error, setError] = useState('')
  useEffect(() => { setValue(answer) }, [answer.questionId, answer.status, answer.score, answer.reason, answer.response])
  if (!question) return null
  return <section className={css.stack}><label>{t('status')}<select value={value.status} onChange={event => setValue(current => ({ ...current, status: event.target.value as ReviewedAnswer['status'] }))}>{(['correct', 'incorrect', 'partial', 'blank'] as const).map(status => <option key={status} value={status}>{t(status)}</option>)}</select></label><label>{t('score')}<input type="number" min={0} max={question.maxPoints} step={0.5} value={value.score ?? ''} onChange={event => setValue(current => ({ ...current, score: event.target.value ? Number(event.target.value) : null }))} /></label><label>{t('reason')}<textarea value={value.reason} onChange={event => setValue(current => ({ ...current, reason: event.target.value }))} /></label><Button disabled={busy} onClick={() => { setBusy(true); setError(''); void save(value).catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))).finally(() => setBusy(false)) }}>{t('regrade')}</Button>{error && <p role="alert">{error}</p>}</section>
}
