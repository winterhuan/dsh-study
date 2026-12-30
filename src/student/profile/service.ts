/** Authorized, read-only evidence aggregation and explicit personal-profile edits. */
import { historySummary } from './history.ts'
import { lessonSource } from '../notebooks/sources.ts'
import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { SessionId } from '@deepseek-ai/dsh-session'
import { z } from 'zod'
import type { StudentSessionId, StudentTransportConfig } from '../types.ts'
import type { StudentRecordStore } from '../records/store.ts'
import { profileCommandSchema, type ProfileCommand, type PersonalProfile, type LearningProfileView, type LearningEvidence, type RecentLearningActivity, type ExamPendingSummary, type PendingAudioSummary } from './schema.ts'
import { rewardCommandSchema, type RewardCommand, type RewardResult } from '../rewards/schema.ts'
import { placedLessons } from '../workbooks/scope.ts'
import { inWorkbookLesson, settled } from '../workbooks/schema.ts'
import { lessonSchema } from '../openmaic.ts'
import { courseEvidence, courseRequests } from '../records/courses.ts'
import { learningSessions } from '../learning-sessions.ts'
import { isStudentTaskSession } from '../task-session.ts'
import { practiceContext, weeklyReview } from './review.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import { ACTIVITY_KINDS, attributedMistake, topicIdForEvidence, lessonTopicKey, learningTopics, evidenceForTopic, mistakeConsolidationStates } from './derive.ts'
import { vocabularyReviewStates } from '../vocabulary/review-state.ts'
import { chineseWordReviewStates } from '../chinese-wordbook/review-state.ts'
import { deriveWritingPortfolio } from '../tutoring/writing-archive.ts'
import { mathNotebookReviewStates } from '../math-notebook/review-state.ts'
import { calendarWindows, deriveCadenceView } from '../cadence/derive.ts'
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, MATH_ERROR_TAGS, type ChineseErrorTag, type EnglishErrorTag, type MathErrorTag } from '../mistakes/schema.ts'
import { examEvidence } from '../exams/evidence.ts'
import { setTimeout } from 'node:timers/promises'

declare module '@deepseek-ai/cordis' { interface Context { studentProfile: StudentProfile } }
const querySchema = z.object({
  scope:z.object({pointId:z.string().uuid().optional(),subject:z.string().max(32).optional(),bookId:z.string().max(160).optional(),unit:z.string().max(500).optional(),lessonId:z.string().max(160).optional()}).strict().optional(),
  source: z.enum(['conversation', 'classroom', 'exam', 'school', 'standalone', 'workbook', 'practice']).optional(),
  outcome: z.enum(['correct', 'incorrect', 'unknown']).optional(), unassessedOnly: z.boolean().optional(),
  weekly: z.boolean().optional(), offset: z.number().int().nonnegative().max(1000000).optional(), topicId: z.string().max(1000).optional(), courseId: z.string().max(160).optional(), evidenceId: z.string().max(500).optional(), rewardOffset: z.number().int().nonnegative().max(1000000).optional(),
}).strict()
/** Evidence filters apply before pagination and leave historical aggregates unchanged. */
export type ProfileQuery = z.infer<typeof querySchema>

const needsAssessment = (row: LearningEvidence) => row.source === 'conversation' && !!row.selection && row.assessed === false
const isMainHeader = (header?: { cwd?: string | null; parentSession?: unknown; origin?: string }) =>
  !!header?.cwd && !header.parentSession && header.origin !== 'subagent'
const knownStates = <T extends string>(states: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(states).filter(([, state]) => state !== 'unknown')) as Record<string, T>
const DUE_STATES = new Set(['weak', 'assisted', 'review', 'uncertain', 'unknown'])
const countDueEntries = (entries: readonly { id: string }[], states: Record<string, string>) =>
  entries.filter(entry => DUE_STATES.has(states[entry.id] ?? 'unknown')).length
const selectionLessonCount = (rows: readonly LearningEvidence[]) =>
  new Set(rows.flatMap(row => row.exam ? [row.exam.lessonId] : row.selection && 'lessonId' in row.selection ? [row.selection.lessonId] : [])).size
const subjectPracticeRows = (rows: readonly LearningEvidence[], bookIds: ReadonlySet<string>, subject: string) =>
  rows.filter(row => row.subject ? row.subject === subject : (row.exam && bookIds.has(row.exam.bookId)) || (row.selection && 'bookId' in row.selection && bookIds.has(row.selection.bookId)) || (row.courseMaterial && bookIds.has(row.courseMaterial.bookId)))
function countSubjectErrorTags<Tag extends string>(
  batches: ReadonlyArray<{ id: string; subject: string }>,
  questions: ReadonlyArray<{ question: { confirmed: boolean; batchId: string; errorTags: readonly string[] } }>,
  subject: string,
  allowed: readonly Tag[],
): Partial<Record<Tag, number>> {
  const batchIds = new Set(batches.filter(b => b.subject === subject).map(b => b.id)), tagSet = new Set<string>(allowed)
  const counts: Partial<Record<Tag, number>> = {}
  for (const { question } of questions) {
    if (!question.confirmed || !batchIds.has(question.batchId)) continue
    for (const tag of question.errorTags) if (tagSet.has(tag)) counts[tag as Tag] = (counts[tag as Tag] ?? 0) + 1
  }
  return counts
}

/** Resolve only confirmed, revision-matched mistakes from already authorized evidence. */
export function attachMistakePoints(
  rows: LearningEvidence[], owner: string, catalog: Pick<StudentRecordStore['knowledgePoints'], 'get'>,
  questions: ReturnType<StudentRecordStore['mistakes']['questionsWithRevision']>,
  sources: ReturnType<StudentRecordStore['knowledgePoints']['sources']>,
): void {
  const byId = new Map(questions.map(item => [item.question.id, item]))
  for (const row of rows) {
    if (row.answerId || row.knowledgePoints?.length || row.mistakeRef?.mode === 'variant') continue
    const ref = attributedMistake(row)
    const item = ref && byId.get(ref.mistakeId)
    if (ref && (!item?.question.confirmed || item.revision !== ref.revision && !item.equivalentRevisions?.includes(ref.revision))) continue
    const origin = item?.question.workbookSource
    const ids = new Set(row.knowledgePointIds ?? origin?.points?.map(p => p.id))
    const linked = sources.get(topicIdForEvidence(row))
    if (linked) ids.add(linked.id)
    for (const link of item?.question.links ?? []) {
      if (!link.conceptId || !link.lessonId || !link.indexSha256) continue
      const point = sources.get(lessonTopicKey(link.bookId,link.indexSha256,link.lessonId,link.conceptId))
      if (point) ids.add(point.id)
    }
    const points = [...ids].flatMap(id => catalog.get(owner,id) ?? [])
    if (points.length) row.knowledgePoints = points
  }
}

/** Profile Remote owns evidence aggregation and explicit user edits independently of material actions. */
export class StudentProfile extends TypertRemoteService {
  static inject = ['typert', 'agents', 'sessions', 'sessionQuery', 'remoteAccess', 'studentRecords', 'studentRecent', 'student']
  private readonly sessionEventTicks = new Map<string, number>()
  constructor(ctx: Context, private readonly config: StudentTransportConfig) {
    super(ctx, 'studentProfile')
    ctx.on('session/event', (session, event) => {
      const cwd = session?.header?.cwd
      if (!cwd || !isMainHeader(session.header) || isStudentTaskSession(session.header.id)) return
      if (typeof event?.type === 'string' && event.type.includes('delta')) return
      this.sessionEventTicks.set(cwd, (this.sessionEventTicks.get(cwd) ?? 0) + 1)
    })
  }

  private readonly allowsSession = (id: StudentSessionId) => this.ctx.remoteAccess.allows({ kind: 'session', id })

  private async agent(sessionId: StudentSessionId, signal: AbortSignal) {
    signal.throwIfAborted()
    if (isStudentTaskSession(sessionId)) throw new Error('请选择学习主会话')
    if (!this.ctx.agents.get(sessionId)) {
      const header = this.ctx.sessions.get(sessionId)?.header ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header
      if (!isMainHeader(header)) throw new Error('请选择学习主会话')
      await this.ctx.typert.lookups.get('agent')?.resolve(sessionId)
    }
    const agent = this.ctx.agents.get(sessionId)
    if (!isMainHeader(agent?.session.header)) throw new Error('请选择学习主会话')
    return agent!
  }

  private async evidence(sessionId: StudentSessionId, signal: AbortSignal) {
    const agent = await this.agent(sessionId, signal)
    const store = this.ctx.studentRecords.current(agent.session.header.cwd!), owner = store.courseOwner(), ownerKey = JSON.stringify(owner)
    const rows: LearningEvidence[] = []
    const activities: RecentLearningActivity[] = []
    let partial = false
    const sessions = await learningSessions(this.ctx, agent.session.header.cwd!, signal)
    for (const { header } of sessions) {
      signal.throwIfAborted()
      let observation
      try {
        observation = await this.ctx.sessionQuery.observeSession(header.id, { signal })
        const { attempts, recent } = this.ctx.studentRecent.evidenceFromEvents(observation.events)
        const assessments = attempts.length ? store.learningProfile.assessmentsForSession(ownerKey, header.id) : undefined
        for (const row of recent) {
          if (!row.title.trim() || (row.material && JSON.stringify(row.material.owner) !== ownerKey)) continue
          activities.push({
            id: header.id + '/' + row.id, sessionId: header.id, at: row.at, title: row.title, hasAttempt: !!row.attempt,
            ...(row.attempt && row.material ? { assessed: !!assessments?.has(row.id) } : {}),
            ...(row.material ? { selection: row.material.selection } : {}),
          })
        }
        for (const row of attempts) {
          if (row.material && JSON.stringify(row.material.owner) !== ownerKey) continue
          const assessment = assessments?.get(row.id), targetId = assessment?.targetId ?? row.targetId
          rows.push({ at: row.at, title: row.title, question: row.question, answer: row.answer, recording: row.recording, id: header.id + '/' + row.id, sessionId: header.id, source: 'conversation',
            outcome: assessment?.outcome ?? 'unknown', hint: assessment?.hint ?? 'unknown', feedback: assessment?.reason ?? row.feedback,
            ...(row.material ? { assessed: !!assessment, selection: row.material.selection } : {}),
            ...(targetId ? { targetId } : {}), ...(assessment?.conceptId ? { conceptId: assessment.conceptId } : {}) })
        }
      } catch (error) { signal.throwIfAborted(); partial = true; this.ctx.logger.warn('Learning profile session read failed: %s', error) }
      finally { observation?.[Symbol.dispose]() }
    }
    const contexts: LearningEvidence[] = [...examEvidence(store.exams,ownerKey), ...store.practice.evidence(ownerKey)]
    for (const { request, answers } of courseEvidence(store)) {
      const id = request.sessionId as StudentSessionId
      if (!this.allowsSession(id)) continue
      for (const answer of answers) {
        contexts.push({ id: 'course/' + request.id + '/' + answer.id, at: answer.at ?? null, sessionId: id,
          title: request.title, question: answer.question, answer: Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer,
          feedback: answer.feedback, recording: false, source: 'classroom', courseId: request.id, grade: answer.grade, assessed: true,
          outcome: answer.correct === true ? 'correct' : answer.correct === false ? 'incorrect' : 'unknown', hint: 'unknown',
          ...('lessonId' in request.selection.target ? { selection: { kind: 'passage' as const, bookId: request.selection.bookId, lessonId: request.selection.target.lessonId, indexSha256: request.selection.indexSha256 } } : { courseMaterial: { bookId: request.selection.bookId, unit: request.selection.target.unit } }) })
      }
    }
    rows.push(...store.answerEvidence(sessionId,contexts))
    activities.push(...store.practice.recentActivities(ownerKey))
    const visible = rows.filter(row => this.allowsSession(row.sessionId)).sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || a.id.localeCompare(b.id))
    const seenActivity = new Set<string>()
    const recentActivities = activities.filter(item => this.allowsSession(item.sessionId)).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
      .filter(item => { const key = `${item.sessionId}|${item.title}`; return seenActivity.has(key) ? false : (seenActivity.add(key), true) }).slice(0, 6)
    return { store, ownerKey, visible, recentActivities, partial, agent }
  }

  /** Read evidence from individually authorized sessions, without running a model or fetching external grades.
   * @param sessionId - Main session owning the workspace.
   * @param query - Evidence page and optional topic.
   * @param signal - Cancels all session and catalog reads.
   * @returns Profile, recomputed topic states and one page of original evidence.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async read(sessionId: StudentSessionId, query: ProfileQuery, signal: AbortSignal): Promise<LearningProfileView> {
    const input = querySchema.parse(query), { store, ownerKey, visible, recentActivities, partial } = await this.evidence(sessionId, signal)
    const catalog = await this.ctx.student.knowledge(sessionId, { kind: 'catalog' }, signal)
    signal.throwIfAborted()
    const authorized = visible.filter(row => this.allowsSession(row.sessionId))
    if (catalog.kind === 'catalog') for (const row of authorized.filter(item => item.exam)) {
      const source = row.exam!
      const bookId = source.bookId
      const currentBook = catalog.books.find(item => item.book.id === bookId)
      const concept = currentBook?.index?.concepts.find(item => item.id === source.conceptId && item.name === source.conceptTitle)
      const lesson = currentBook?.index?.lessons.find(item => item.id === source.lessonId && !item.supplemental)
      const conceptSource = concept?.sources.find(ref => ref.lessonId === source.lessonId && (!source.pageId || ref.pageId === source.pageId))
      const page = currentBook?.pages.find(item => item.id === conceptSource?.pageId)
      const current = !!currentBook?.index && currentBook.indexState === 'current' && currentBook.index.review.candidateSha256 === source.indexSha256 && !!concept && !!lesson && !!conceptSource && !!page?.hasContent && page.status === 'confirmed' && (!source.contentSha256 || page.contentSha256 === source.contentSha256)
      row.conceptId = source.conceptId
      row.title = source.conceptTitle
      if (!current) delete row.selection
      else row.selection = { kind: 'passage', bookId: bookId, lessonId: source.lessonId, indexSha256: source.indexSha256, practice: { conceptId: source.conceptId } }
    }
    const books = catalog.kind === 'catalog' ? catalog.books : []
    const batches = store.mistakes.batches()
    const questions = store.mistakes.questionsWithRevision()
    const sources = store.knowledgePoints.sources(ownerKey, books)
    attachMistakePoints(authorized, ownerKey, store.knowledgePoints, questions, sources)
    const topics = learningTopics(books, authorized, Date.now(), sources)
    const revisions = new Map(questions.map(({ question, revision }) => [question.id, revision]))
    // Changed or removed questions, recordings and notebook entries cannot remain actionable recommendations.
    for (const topic of topics) {
      const sel = topic.selection
      if (!sel) continue
      if (sel.kind === 'mistake') {
        if (revisions.get(sel.mistakeId) !== sel.revision) topic.selection = null
      } else if (sel.kind === 'mistakes') {
        if (sel.questions.some(item => revisions.get(item.mistakeId) !== item.revision)) topic.selection = null
      } else if (sel.kind === 'audio') {
        const audio = store.audio.list(sel.bookId).find(item => item.id === sel.audioId && item.sha256 === sel.sha256)
        if (!audio) topic.selection = null
      } else if ('entryIds' in sel) {
        const notebook = sel.kind === 'vocabulary' ? store.vocabulary : sel.kind === 'chinese-wordbook' ? store.chineseWordbook : store.mathNotebook
        const current = notebook.byIds(ownerKey, sel.entryIds)
        const subject = sel.kind === 'vocabulary' ? 'english' : sel.kind === 'chinese-wordbook' ? 'chinese' : 'math'
        const entryIds = sel.entryIds.filter(id => current.some(entry => entry.id === id && lessonSource(books, subject, entry.sources, sel)))
        topic.selection = entryIds.length ? { ...sel, entryIds } : null
      }
    }
    const selected = input.topicId ? topics.find(topic => topic.id === input.topicId) : undefined
    const scoped = input.evidenceId ? authorized.filter(row => row.id === input.evidenceId) : input.courseId ? authorized.filter(row => row.courseId === input.courseId) : input.topicId ? selected ? evidenceForTopic(selected, authorized) : [] : authorized
    const range = input.scope ? store.scopedEvidence(scoped,books,input.scope) : scoped
    const evidence = range.filter(row => (!input.source || input.source === row.source) && (!input.unassessedOnly || needsAssessment(row)) && (!input.outcome || row.outcome === input.outcome && !needsAssessment(row)))
    const offset = input.offset ?? 0, now = Date.now()
    const subjectBookIds = (subject: string) => new Set(books.filter(book => book.book.subject === subject).map(book => book.book.id))
    const englishBooks = subjectBookIds('english'), chineseBooks = subjectBookIds('chinese'), mathBooks = subjectBookIds('math')
    const listening = authorized.filter(row => (row.selection?.kind === 'audio' || row.selection?.kind === 'recitation') && englishBooks.has(row.selection.bookId))
    const englishPractice = subjectPracticeRows(authorized, englishBooks, 'english')
    const englishWritingPortfolio = deriveWritingPortfolio(authorized, englishBooks)
    const vocabularyEntries = store.vocabulary.list(ownerKey)
    const vocabularyStates = knownStates(vocabularyReviewStates(vocabularyEntries, authorized, now))
    const english = {
      vocabularyStates, listeningAttempts: listening.length, listeningLessons: selectionLessonCount(listening),
      vocabulary: vocabularyEntries.length, practiceAttempts: englishPractice.length, practiceLessons: selectionLessonCount(englishPractice),
      roleplayAttempts: authorized.filter(row => row.selection?.kind === 'roleplay' && englishBooks.has(row.selection.bookId)).length,
      vocabularyAttempts: authorized.filter(row => row.selection?.kind === 'vocabulary' && englishBooks.has(row.selection.bookId)).length,
      mistakeTags: countSubjectErrorTags<EnglishErrorTag>(batches, questions, 'english', ENGLISH_ERROR_TAGS),
      ...(englishWritingPortfolio.length ? { writingPortfolio: englishWritingPortfolio } : {}),
    }
    const chineseReading = authorized.filter(row => (row.selection?.kind === 'recitation' || row.selection?.kind === 'audio') && chineseBooks.has(row.selection.bookId))
    const chineseEntries = store.chineseWordbook.list(ownerKey)
    const wordbookByCategory = { 'char-read': 0, 'char-write': 0, word: 0, polyphone: 0, sentence: 0 }
    for (const entry of chineseEntries) wordbookByCategory[entry.category] += 1
    const wordbookStates = knownStates(chineseWordReviewStates(chineseEntries, authorized, now))
    const writingPortfolio = deriveWritingPortfolio(authorized, chineseBooks)
    const chinese = {
      readingAttempts: chineseReading.length, readingLessons: selectionLessonCount(chineseReading),
      wordbook: chineseEntries.length, wordbookByCategory, wordbookStates,
      mistakeTags: countSubjectErrorTags<ChineseErrorTag>(batches, questions, 'chinese', CHINESE_ERROR_TAGS),
      ...(writingPortfolio.length ? { writingPortfolio } : {}),
    }
    const mathPractice = subjectPracticeRows(authorized, mathBooks, 'math')
    const mathEntries = store.mathNotebook.list(ownerKey)
    const notebookByCategory = { formula: 0, unit: 0, method: 0, pitfall: 0 }
    for (const entry of mathEntries) notebookByCategory[entry.category] += 1
    const notebookStates = knownStates(mathNotebookReviewStates(mathEntries, authorized, now))
    const math = {
      practiceAttempts: mathPractice.length, practiceLessons: selectionLessonCount(mathPractice),
      notebook: mathEntries.length, notebookByCategory, notebookStates,
      mistakeTags: countSubjectErrorTags<MathErrorTag>(batches, questions, 'math', MATH_ERROR_TAGS),
    }
    const pendingExams: ExamPendingSummary[] = store.exams.pendingSummaries(ownerKey)
      .map(item => ({ ...item, sourceSessionId: SessionId(item.sourceSessionId) }))
      .filter(item => this.allowsSession(item.sourceSessionId))
    const awaitingExams = pendingExams.filter(item => item.state !== 'in-progress')
    const examSummary = { inProgress: pendingExams.filter(item => item.state === 'in-progress').slice(0, 5), awaitingReview: awaitingExams.slice(0, 5) }
    const mistakeStates = knownStates(mistakeConsolidationStates(questions.filter(item => item.question.confirmed), authorized, now))
    const pendingAudio: PendingAudioSummary[] = []
    let pendingTextbookPages = 0
    for (const book of books) {
      if (book.book.enabled === false) continue
      pendingTextbookPages += book.pages.filter(page => page.status !== 'confirmed').length
      if (book.indexState !== 'current' || !book.index) continue
      for (const recording of book.audio ?? []) {
        const state = book.transcripts?.[recording.id]?.state ?? 'none'
        if (state === 'reviewed') continue
        const lesson = book.index.lessons.find(item => item.id === recording.lessonId)
        if (lesson) pendingAudio.push({ bookId: book.book.id, bookTitle: book.book.title, lessonId: lesson.id, lessonTitle: lesson.title, audioId: recording.id, title: recording.title, state })
      }
    }
    const unassessedCount = authorized.filter(needsAssessment).length
    const sessionSummary = { total: 0, independent: 0, assisted: 0, incorrect: 0, pending: 0 }
    for (const row of authorized) {
      if (row.workspaceRecord || row.sessionId !== sessionId) continue
      sessionSummary.total++
      if (row.outcome === 'incorrect') sessionSummary.incorrect++
      else if (row.outcome === 'unknown' || row.hint === 'unknown') sessionSummary.pending++
      else sessionSummary[row.hint]++
    }
    const parentOverview = {
      awaitingExams: awaitingExams.length, openMistakeBatches: batches.filter(batch => !batch.closed).length,
      unconfirmedMistakes: questions.filter(({ question }) => !question.confirmed).length,
      pendingTextbookPages, pendingAudioTranscripts: pendingAudio.length, unassessedAttempts: unassessedCount, pendingAudio: pendingAudio.slice(0, 20),
    }
    const cadenceWindows = calendarWindows(now), wbSnap = store.workbooks.snapshot(ownerKey)
    const lessonTopics = new Map(topics.filter(topic => topic.textbook).map(topic => [topic.id, topic]))
    for (const { id, selection } of courseRequests(store)) {
      if (!('lessonId' in selection.target)) continue
      lessonTopics.get(lessonTopicKey(selection.bookId, selection.indexSha256, selection.target.lessonId))?.textbook?.courses.push(id)
    }
    const workbookBooks = new Map(wbSnap.books.filter(book => !book.archived).map(book => [book.id, book.bookId]))
    for (const page of wbSnap.pages) {
      const bookId = workbookBooks.get(page.workbookId)
      if (!bookId || page.archived || (page.state !== 'ready' && page.state !== 'draft')) continue
      const done = settled(page)
      for (const lessonId of placedLessons(page)) {
        const remaining = page.questions.filter((_,i) => !done.has(i) && inWorkbookLesson(page,i,lessonId)).length
        const info = lessonTopics.get(lessonTopicKey(bookId, page.indexHash, lessonId))?.textbook
        if (info && remaining > 0) info.remaining += remaining
      }
    }
    const cadence = deriveCadenceView({
      now, books, topics, evidence: authorized,
      checkIns: {
        daily: store.cadence.readCheckIn(ownerKey, 'daily', cadenceWindows.daily.windowKey, now),
        weekly: store.cadence.readCheckIn(ownerKey, 'weekly', cadenceWindows.weekly.windowKey, now),
        monthly: store.cadence.readCheckIn(ownerKey, 'monthly', cadenceWindows.monthly.windowKey, now),
      },
      mistakes: questions, batches, mistakeStates, workbooks: wbSnap.books, workbookPages: wbSnap.pages, workbookQuestionIds: store.workbooks.questionIds(ownerKey),
      notebookDue: { english: countDueEntries(vocabularyEntries, vocabularyStates), chinese: countDueEntries(chineseEntries, wordbookStates), math: countDueEntries(mathEntries, notebookStates) },
      englishTouches: store.cadence.listEnglishTouches(ownerKey), readings: store.cadence.listReadings(ownerKey),
      shelfBooks: store.reading.listBooks(ownerKey), libraryPassages: store.reading.listPassageMeta(ownerKey),
    })
    const value: LearningProfileView = {
      ...(input.weekly ? { weekly: weeklyReview(topics, authorized, now) } : {}),
      profile: store.learningProfile.read(ownerKey), topics, history:historySummary(evidence,now), evidence: evidence.slice(offset, offset + 30), total: evidence.length, offset, partial,
      rewards: store.learningRewards.view(ownerKey, authorized, this.allowsSession, now, input.rewardOffset),
      english, chinese, math, recentActivities: recentActivities.filter(item => this.allowsSession(item.sessionId)),
      examSummary, mistakeStates, parentOverview, unassessedCount, allEvidenceTotal: authorized.length, sessionSummary, cadence,
    }
    if (Buffer.byteLength(JSON.stringify(value)) > this.config.maxWireBytes) throw new Error('档案内容较多，请缩小学习材料范围')
    return value
  }

  /** Read bounded context for an exact practice source, checking each historical session.
   * @param sessionId - Authorized learning session.
   * @param selection - Verified source revision and optional concept.
   * @param signal - Cancels historical reads.
   * @returns Historical data and diagnostic guidance; never writes a judgment.
   */
  async practiceContext(sessionId: StudentSessionId, selection: TutoringSelection, signal: AbortSignal): Promise<string> {
    const { visible, partial } = await this.evidence(sessionId, signal)
    const concept = selection.kind === 'passage' ? selection.practice?.conceptId : undefined
    const matches = visible.filter(row => {
      if (!this.allowsSession(row.sessionId) || row.conceptId !== concept || !row.selection) return false
      const source = row.selection
      if (selection.kind === 'mistake') {
        if (source.kind === 'mistake') return source.mistakeId === selection.mistakeId && source.revision === selection.revision
        return source.kind === 'mistakes' && row.targetId === selection.mistakeId && source.questions.some(item => item.mistakeId === selection.mistakeId && item.revision === selection.revision)
      }
      if (selection.kind === 'mistakes') {
        if (source.kind === 'mistake') return selection.questions.some(item => item.mistakeId === source.mistakeId && item.revision === source.revision)
        return source.kind === 'mistakes' && source.group.bookId === selection.group.bookId && source.group.lessonId === selection.group.lessonId && source.group.conceptId === selection.group.conceptId && source.questions.some(old =>
          (!row.targetId || row.targetId === old.mistakeId) && selection.questions.some(item => item.mistakeId === old.mistakeId && item.revision === old.revision))
      }
      return selection.kind === 'passage' && 'bookId' in source && (!!concept || !ACTIVITY_KINDS[source.kind]) && source.bookId === selection.bookId && source.lessonId === selection.lessonId && source.indexSha256 === selection.indexSha256
    })
    signal.throwIfAborted()
    return practiceContext(matches, partial, Date.now())
  }

  /** Save explicit user edits; stale versions leave the existing profile unchanged.
   * @param sessionId - Authorized workspace session.
   * @param command - Profile fields or an idempotent observation.
   * @param signal - Cancels before committing.
   * @returns The committed profile revision.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async update(sessionId: StudentSessionId, command: ProfileCommand, signal: AbortSignal): Promise<PersonalProfile> {
    const input = profileCommandSchema.parse(command), agent = await this.agent(sessionId, signal)
    if (input.action === 'lesson-progress') {
      const catalog = await this.ctx.student.knowledge(sessionId, { kind: 'catalog' }, signal)
      if (catalog.kind !== 'catalog' || !learningTopics(catalog.books, [], Date.now()).some(topic => topic.textbook && topic.id === input.id && topic.subject === input.subject)) throw new Error('课本目录已变化，请刷新后再选择课文')
    }
    return this.ctx.studentRecords.run(agent.session.header.cwd!, async () => {
      signal.throwIfAborted()
      const store = this.ctx.studentRecords.ensure({ agent, signal })
      const owner = store.courseOwner()
      if (input.action === 'course-progress') {
        const row = store.interactive(input.id)
        const lesson = row && lessonSchema.parse(JSON.parse(String(row.lesson)))
        if (!lesson || lesson.id !== input.id || lesson.learnerId !== owner.learnerId || lesson.termId !== owner.termId || lesson.status !== 'ready') throw new Error('课程不可用，请刷新课程列表')
      }
      return store.learningProfile.command(JSON.stringify(owner), input)
    })
  }

  /** Update the adventure using host-read evidence; retries cannot award the same question twice.
   * @param sessionId - Authorized learning workspace.
   * @param command - Theme, evidence receipt or revision-checked family agreement.
   * @param signal - Cancels reads and prevents a commit after cancellation.
   * @returns Current rewards and the original receipt for an idempotent retry.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async reward(sessionId: StudentSessionId, command: RewardCommand, signal: AbortSignal): Promise<RewardResult> {
    const input = rewardCommandSchema.parse(command), agent = await this.agent(sessionId, signal)
    const { store, ownerKey, visible } = await this.evidence(sessionId, signal)
    return this.ctx.studentRecords.run(agent.session.header.cwd!, async () => {
      signal.throwIfAborted()
      this.ctx.studentRecords.ensure({ agent, signal })
      const now = Date.now(), result = store.learningRewards.command(ownerKey, input, visible.filter(row => this.allowsSession(row.sessionId)), this.allowsSession, now)
      return { ...result, rewards: store.learningRewards.view(ownerKey, visible, this.allowsSession, now) }
    })
  }

  private async watchFingerprint(sessionId: StudentSessionId, signal: AbortSignal): Promise<string> {
    const cwd = (await this.agent(sessionId, signal)).session.header.cwd!
    const sessions = (await learningSessions(this.ctx, cwd, signal)).map(item => `${item.header.id}:${item.live ? 1 : 0}:${item.persisted ? 1 : 0}`).sort().join(',')
    return `${this.sessionEventTicks.get(cwd) ?? 0}|${this.ctx.studentRecords.current(cwd).changeToken()}|${sessions}`
  }

  /** Follow profile evidence while the resource is visible; no external learning actions occur.
   * @param sessionId - Authorized workspace session.
   * @param query - Evidence selection.
   * @param signal - Ends the owned read loop.
   * @returns Changed snapshots and recoverable failures.
   */
  @Remote({ mode: 'stream', resources: { session: sessionId => sessionId } })
  async *watch(sessionId: StudentSessionId, query: ProfileQuery, signal: AbortSignal): AsyncIterable<{ value: LearningProfileView } | { error: string }> {
    let prior = '', lastFingerprint = '', idleTicks = 0
    while (!signal.aborted) {
      try {
        const fingerprint = await this.watchFingerprint(sessionId, signal)
        // Skip full session-event replay when neither SQLite nor session headers changed, with a periodic 10-tick safety refresh.
        if (prior && fingerprint === lastFingerprint && idleTicks < 10) idleTicks += 1
        else {
          idleTicks = 0
          const value = await this.read(sessionId, query, signal), current = JSON.stringify(value)
          lastFingerprint = fingerprint
          if (current !== prior) { yield { value }; prior = current }
        }
      } catch (error) {
        if (signal.aborted) return
        prior = ''; lastFingerprint = ''; idleTicks = 0
        yield { error: error instanceof Error ? error.message : '学习档案暂时无法读取' }
      }
      try { await setTimeout(this.config.refreshIntervalMs, undefined, { signal }) } catch (error) { if (signal.aborted) return; throw error }
    }
  }
}
