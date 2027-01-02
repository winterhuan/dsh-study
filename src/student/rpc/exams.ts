/** Exam management, paper generation, dictation sheets, mistake/cadence/workbook papers, and paper recognition RPC handlers. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { z as jsonSchema } from 'zod'
import { conceptOptions, entryConcepts, sameConcept } from '../exams/dictation-sources.ts'
import { mistakeSchema, type Mistake } from '../mistakes/schema.ts'
import { splitChinesePassages, type RecitationSegment } from '../tutoring/recitation.ts'
import { canonical } from '../learning/shared.ts'
import type { TextbookPairing } from '../textbooks/service.ts'
import { chineseDictationPaperRequestSchema, englishDictationPaperRequestSchema, examCommandSchema, examGenerationSchema, mistakeExamRequestSchema, workbookPaperRequestSchema, type ChineseDictationPaperRequest, type EnglishDictationPaperRequest, type ExamAttemptView, type ExamConcept, type ExamGenerationRequest, type ExamVersion, type ExamVersionReceipt, type MistakeExamRequest, type WorkbookPaperReply, type WorkbookPaperRequest } from '../exams/schema.ts'
import { workbookExamSource } from '../workbooks/workbook-skills.ts'
import { buildWorkbookPaper } from '../exams/workbook-paper.ts'
import { buildChineseDictationDraft } from '../exams/chinese-dictation.ts'
import { buildEnglishDictationDraft } from '../exams/english-dictation.ts'
import { buildMistakeRedoDraft, generateMistakeVariantDraft, type MistakePaperItem } from '../exams/mistake-paper.ts'
import { recognizeExam } from '../exams/recognize.ts'
import { generateExamQuestions } from '../exams/generate.ts'
import { cadencePaperRequestSchema, type CadencePaperRequest } from '../cadence/schema.ts'
import { calendarWindows } from '../cadence/derive.ts'
import { buildCadenceReviewPaper } from '../cadence/paper.ts'
import { cadenceSources } from '../cadence/sources.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { StudentJsonValue, StudentSessionId } from '../types.ts'
import { badRequest, isCurrentBook, sha256, type StudentRpcContext } from './context.ts'

export async function handleExamPair(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  signal: AbortSignal,
): Promise<TextbookPairing> {
  return rpc.ctx.studentTextbooks.pair(await rpc.textbookAgent(sessionId, signal), { exams: true })
}

export async function handleExams(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: StudentJsonValue,
  signal: AbortSignal,
): Promise<StudentJsonValue> {
  const command = examCommandSchema.parse(request)
  return rpc.withRecords<StudentJsonValue>(sessionId, signal, async ({ workspace, store, owner, ownerKey }) => {
    if (command.action === 'start') {
      const { version } = store.exams.getVersion(command.versionId, ownerKey)
      const recordings = version.questions.flatMap(q => [q.audio, q.audioPrompt?.kind === 'recording' ? q.audioPrompt : undefined]).filter(Boolean)
      if (recordings.length) {
        const book = (await rpc.readCatalog(sessionId, signal)).books.find(item => item.book.id === version.bookId)
        if (recordings.some(binding => binding && !book?.audio?.some(audio => audio.id === binding.audioId && audio.sha256 === binding.sha256))) {
          throw badRequest('听力音频已变化或不属于当前教材，请重新绑定')
        }
      }
    }
    if (command.action === 'save-draft' || command.action === 'seal') {
      const version = command.action === 'save-draft' ? command.version : store.exams.getVersion(command.versionId, ownerKey).version
      if (!version.bookId && version.questions.every(q => q.bankQuestionId)) {
        return rpc.wireJson(store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, command))
      }
      const book = (await rpc.readCatalog(sessionId, signal)).books.find(item => item.book.id === version.bookId)
      if (!book?.index || book.indexState !== 'current') throw badRequest('教材目录已变化或尚未确认，请刷新后选择知识点')
      const workbook = version.questions.some(q => q.workbookRef) ? store.workbooks.snapshot(ownerKey) : undefined
      for (const question of version.questions) {
        const ref = question.workbookRef
        if (ref && workbook) {
          const page = workbook.pages.find(p => p.id === ref.pageId && p.workbookId === ref.workbookId && !p.archived)
          if (!page || !workbook.books.some(w => w.id === ref.workbookId && w.bookId === book.book.id && !w.archived) ||
            page.indexHash !== book.index.review.candidateSha256) throw badRequest('同步练习来源已变化，请重新出卷')
          const index = ref.questionIndex
          if (index !== undefined) {
            const source = workbookExamSource(book, page, index, ref.mode)
            if (page.questions[index]?.prompt.trim().slice(0, 4000) !== question.prompt ||
              JSON.stringify(ref.knowledgePointIds) !== JSON.stringify(source.workbookRef.knowledgePointIds) ||
              question.concepts.length !== source.concepts.length || question.concepts.some((c, i) => !sameConcept(c, source.concepts[i]!))) throw badRequest('同步练习题目或知识点已变化，请重新出卷')
          } else if (ref.knowledgePointIds) throw badRequest('缺少同步练习题号')
        }
        for (const binding of [question.audio, question.audioPrompt?.kind === 'recording' ? question.audioPrompt : undefined]) {
          if (binding && !book.audio?.some(audio => audio.id === binding.audioId && audio.sha256 === binding.sha256)) throw badRequest('听力音频已变化或不属于当前教材，请重新绑定')
        }
      }
      const options = conceptOptions(book, version.subject)
      for (const question of version.questions) for (const reference of question.concepts) {
        if (question.chineseSheet || question.englishSheet) {
          const subject = question.chineseSheet ? 'chinese' : 'english'
          const entryId = question.chineseSheet?.wordbookEntryId ?? question.englishSheet?.wordbookEntryId
          const entry = entryId && (subject === 'chinese' ? store.chineseWordbook : store.vocabulary).byIds(ownerKey, [entryId])[0]
          const allowed = entryId ? (entry ? entryConcepts(book, subject, entry, reference.lessonId) : []) : options
          if (subject !== version.subject || !allowed.some(option => sameConcept(option, reference))) throw badRequest('听写题来源已变化，请逐题重新关联当前课页的知识点')
          continue
        }
        const concept = reference.bookId === book.book.id && reference.indexSha256 === book.index.review.candidateSha256
          ? book.index.concepts.find(item => item.id === reference.conceptId && item.name === reference.conceptTitle) : undefined
        const source = concept?.sources.find(item => item.lessonId === reference.lessonId && (!reference.pageId || item.pageId === reference.pageId))
        const page = source && book.pages.find(item => item.id === source.pageId)
        if (!concept || !source || reference.pageId && source.pageId !== reference.pageId || reference.contentSha256 && page?.contentSha256 !== reference.contentSha256) {
          throw badRequest('题目知识点或教材版本已变化，请重新关联后保存')
        }
        reference.pageId = source.pageId; reference.contentSha256 = page?.contentSha256
      }
    }
    const result = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, command)
    signal.throwIfAborted()
    return rpc.wireJson(command.action === 'list' || 'id' in result ? { ...result, workspaceId: sha256(workspace) } : result)
  })
}

export async function handleGenerateExam(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: ExamGenerationRequest,
  signal: AbortSignal,
): Promise<ExamVersionReceipt> {
  const input = examGenerationSchema.parse(request), agent = await rpc.textbookAgent(sessionId, signal)
  const records = rpc.ctx.studentRecords!, workspace = agent.session.header.cwd!, owner = records.current(workspace).courseOwner(), ownerKey = JSON.stringify(owner)
  const inputHash = sha256(canonical({ owner, input })), store = records.ensure({ agent, signal })
  const prior = await records.run(workspace, async () => store.exams.beginGeneration(input.requestId, inputHash))
  if (prior) return prior
  const book = (await rpc.readCatalog(sessionId, signal)).books.find(item => item.book.id === input.bookId)
  if (!isCurrentBook(book, input.subject) || book.index.review.candidateSha256 !== input.indexSha256) throw badRequest('教材目录已变化或尚未确认，请刷新后重新选择')
  if (input.lessonIds.some(id => !book.index.lessons.some(lesson => lesson.id === id && !lesson.supplemental))) throw badRequest('所选课文不属于当前教材目录')
  const sources = input.conceptIds.map(id => {
    const concept = book.index.concepts.find(row => row.id === id), source = concept?.sources.find(row => input.lessonIds.includes(row.lessonId))
    const page = source && book.pages.find(row => row.id === source.pageId && row.status === 'confirmed' && row.hasContent)
    if (!concept || !source || !page?.contentSha256) throw badRequest('知识点或来源页面已变化，请重新选择')
    return { concept, source, page }
  })
  const pageIds = [...new Set(sources.map(row => row.page.id))]
  if (pageIds.length > 20) throw badRequest('一次出卷最多选择 20 页课文')
  const pageText = new Map<string, string>()
  let byteCount = 0
  for (const pageId of pageIds) {
    const page = book.pages.find(row => row.id === pageId)!
    const reply = await rpc.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal)
    if (reply.kind !== 'page' || !reply.page.content) throw badRequest('课文内容无法读取，请刷新知识库')
    if ((byteCount += Buffer.byteLength(reply.markdown)) > 120_000) throw badRequest('所选课文内容较多，请缩小出卷范围')
    pageText.set(pageId, reply.markdown)
  }
  const materials = sources.map(({ concept, source, page }) => ({
    reference: { bookId: input.bookId, indexSha256: input.indexSha256, conceptId: concept.id, conceptTitle: concept.name, lessonId: source.lessonId, pageId: page.id, contentSha256: page.contentSha256! },
    definition: concept.definition, example: concept.example, text: pageText.get(page.id)!,
  }))
  if (!agent.model.current()) throw badRequest('请先选择学习会话的主模型')
  signal.throwIfAborted()
  const reserved = await records.run(workspace, async () => store.exams.reserveGeneration(input.requestId, inputHash))
  if (reserved) return reserved
  const lifetime = AbortSignal.any([signal, rpc.shutdown.signal, AbortSignal.timeout(rpc.assistanceTimeoutMs)])
  const learnerGrade = store.learningProfile.read(ownerKey).fields.grade
  return rpc.trackJob((async () => {
    try {
      const { questions, passages } = await generateExamQuestions(rpc.ctx, agent, input, materials, rpc.assistanceTimeoutMs, lifetime, learnerGrade)
      const version = { paperId: input.paperId, title: input.title, subject: input.subject, bookId: input.bookId, firstMode: input.firstMode, scopeTitle: input.scopeTitle, rules: input.rules, ...(passages?.length ? { passages } : {}), questions, totalPoints: input.totalPoints }
      return await records.run(workspace, async () => store.exams.commitGeneratedDraft(ownerKey, input.requestId, inputHash, version))
    } catch (error) {
      await records.run(workspace, async () => store.exams.failGeneration(input.requestId)).catch(() => undefined)
      throw error
    }
  })())
}

export async function handleChineseLessonPassages(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  bookId: string,
  lessonId: string,
  signal: AbortSignal,
): Promise<RecitationSegment[]> {
  await rpc.textbookAgent(sessionId, signal)
  const book = (await rpc.readCatalog(sessionId, signal)).books.find(item => item.book.id === bookId)
  if (!isCurrentBook(book, 'chinese')) throw badRequest('请选择已启用的语文课本')
  const lesson = book.index.lessons.find(item => item.id === lessonId && !item.supplemental)
  if (!lesson) throw badRequest('课文不存在')
  const texts: string[] = []
  for (const pageId of lesson.pageIds) {
    const page = book.pages.find(item => item.id === pageId && item.status === 'confirmed' && item.hasContent)
    if (!page) throw badRequest('请先完成本课全部课页校对')
    const reply = await rpc.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal)
    if (reply.kind !== 'page' || !reply.markdown) throw badRequest('课文内容无法读取，请刷新知识库')
    texts.push(reply.markdown)
  }
  return splitChinesePassages(texts)
}

async function resolveDictationContext(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  subject: 'chinese' | 'english',
  input: { bookId: string; indexSha256: string; lessonId: string },
  signal: AbortSignal,
) {
  const agent = await rpc.textbookAgent(sessionId, signal), records = rpc.ctx.studentRecords!, workspace = agent.session.header.cwd!
  const owner = records.current(workspace).courseOwner(), ownerKey = JSON.stringify(owner)
  const book = (await rpc.readCatalog(sessionId, signal)).books.find(item => item.book.id === input.bookId)
  if (!isCurrentBook(book, subject) || book.index.review.candidateSha256 !== input.indexSha256) {
    throw badRequest(`${subject === 'chinese' ? '语文' : '英语'}教材目录已变化或尚未确认，请刷新后重新选择`)
  }
  const lesson = book.index.lessons.find(item => item.id === input.lessonId && !item.supplemental)
  if (!lesson) throw badRequest('所选课文不属于当前教材目录')
  const examConcept = conceptOptions(book, subject).find(item => item.lessonId === lesson.id)
  if (!examConcept) throw badRequest('所选课文暂无已审核知识点或已确认课页')
  return { agent, records, workspace, owner, ownerKey, book, lesson, examConcept }
}

async function listSubjectMistakes(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  subject: 'chinese' | 'english',
  signal: AbortSignal,
  ids?: readonly string[],
): Promise<Mistake[]> {
  const agent = await rpc.textbookAgent(sessionId, signal), records = rpc.ctx.studentRecords!, workspace = agent.session.header.cwd!
  return records.run(workspace, async () => {
    signal.throwIfAborted()
    const current = records.current(workspace), subjectBatches = new Set(current.mistakes.batches().filter(b => b.subject === subject).map(b => b.id))
    const confirmed = current.mistakes.questions().filter(q => q.confirmed && subjectBatches.has(q.batchId))
    return ids ? ids.map(id => confirmed.find(q => q.id === id)).filter((item): item is Mistake => !!item) : confirmed.filter(q => q.reference.trim().length > 0)
  })
}

async function saveExamDraft(
  records: NonNullable<Context['studentRecords']>,
  workspace: string,
  agent: Agent,
  owner: { learnerId: string; termId: string },
  ownerKey: string,
  sessionId: StudentSessionId,
  requestId: string,
  version: ExamVersion,
  errorMessage: string,
  signal: AbortSignal,
): Promise<ExamVersionReceipt> {
  const result = await records.run(workspace, async () => {
    signal.throwIfAborted()
    return records.ensure({ agent, signal }).exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId, version })
  })
  if (!('version' in result)) throw badRequest(errorMessage)
  return result
}

async function resolveDictationWordbook<Entry extends { id: string; term: string; sources: Parameters<typeof entryConcepts>[2]['sources'] }>(
  ctx: Awaited<ReturnType<typeof resolveDictationContext>>,
  subject: 'chinese' | 'english',
  entryIds: readonly string[],
  load: (store: ReturnType<NonNullable<Context['studentRecords']>['current']>) => Entry[],
  missingMessage: string,
) {
  const entries = await ctx.records.run(ctx.workspace, async () => load(ctx.records.current(ctx.workspace)))
  if (entries.length !== entryIds.length) throw badRequest(missingMessage)
  const bindings = new Map(entries.map(entry => {
    const concept = entryConcepts(ctx.book, subject, entry, ctx.lesson.id)[0]
    if (!concept) throw badRequest(`条目「${entry.term}」缺少当前来源课页的知识点，请重新选择`)
    return [entry.id, concept] as const
  }))
  return { entries, bindings }
}

export async function handleCreateChineseDictationPaper(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: ChineseDictationPaperRequest,
  signal: AbortSignal,
): Promise<ExamVersionReceipt> {
  const input = chineseDictationPaperRequestSchema.parse(request)
  const ctx = await resolveDictationContext(rpc, sessionId, 'chinese', input, signal)
  let version: ExamVersion
  if (input.source === 'wordbook') {
    const { entries, bindings } = await resolveDictationWordbook(ctx, 'chinese', input.entryIds!, s => s.chineseWordbook.byIds(ctx.ownerKey, input.entryIds!), '部分语文字词已移除，请刷新后重新选择')
    version = buildChineseDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept, entryConcepts: bindings }, { entries })
  } else if (input.source === 'mistakes') {
    const mistakes = await listSubjectMistakes(rpc, sessionId, 'chinese', signal, input.mistakeIds!)
    if (mistakes.length !== input.mistakeIds!.length) throw badRequest('部分语文错题已变化或未确认，请刷新后重新选择')
    version = buildChineseDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept }, { mistakes })
  } else {
    const allSegments = await handleChineseLessonPassages(rpc, sessionId, ctx.book.book.id, ctx.lesson.id, signal)
    const segments = input.segmentIndexes!.map(index => allSegments[index]).filter((item): item is RecitationSegment => !!item)
    if (segments.length !== input.segmentIndexes!.length) throw badRequest('部分课文句子已变化，请刷新后重新选择')
    version = buildChineseDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept }, { segments })
  }
  return saveExamDraft(ctx.records, ctx.workspace, ctx.agent, ctx.owner, ctx.ownerKey, sessionId, input.requestId, version, '无法保存听写试卷草稿', signal)
}

export async function handleListChineseMistakes(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  signal: AbortSignal,
): Promise<Mistake[]> {
  return listSubjectMistakes(rpc, sessionId, 'chinese', signal)
}

export async function handleCreateEnglishDictationPaper(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: EnglishDictationPaperRequest,
  signal: AbortSignal,
): Promise<ExamVersionReceipt> {
  const input = englishDictationPaperRequestSchema.parse(request)
  const ctx = await resolveDictationContext(rpc, sessionId, 'english', input, signal)
  let version: ExamVersion
  if (input.source === 'wordbook') {
    const { entries, bindings } = await resolveDictationWordbook(ctx, 'english', input.entryIds!, s => s.vocabulary.byIds(ctx.ownerKey, input.entryIds!), '部分英语生词已移除，请刷新后重新选择')
    version = buildEnglishDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept, entryConcepts: bindings }, { entries })
  } else {
    const mistakes = await listSubjectMistakes(rpc, sessionId, 'english', signal, input.mistakeIds!)
    if (mistakes.length !== input.mistakeIds!.length) throw badRequest('部分英语错题已变化或未确认，请刷新后重新选择')
    version = buildEnglishDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept }, { mistakes })
  }
  return saveExamDraft(ctx.records, ctx.workspace, ctx.agent, ctx.owner, ctx.ownerKey, sessionId, input.requestId, version, '无法保存英语听写试卷草稿', signal)
}

export async function handleListEnglishMistakes(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  signal: AbortSignal,
): Promise<Mistake[]> {
  return listSubjectMistakes(rpc, sessionId, 'english', signal)
}

export async function handleCreateMistakeExam(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: MistakeExamRequest,
  signal: AbortSignal,
): Promise<ExamVersionReceipt> {
  const input = mistakeExamRequestSchema.parse(request)
  const agent = await rpc.textbookAgent(sessionId, signal)
  const records = rpc.ctx.studentRecords!, workspace = agent.session.header.cwd!
  const catalog = await rpc.readCatalog(sessionId, signal, '请先刷新教材目录')
  const toExamConcept = (
    book: KnowledgeBook,
    concept: NonNullable<KnowledgeBook['index']>['concepts'][number],
    src: { lessonId: string; pageId: string },
    page?: { id: string; contentSha256?: string },
  ): ExamConcept => ({
    bookId: book.book.id, indexSha256: book.index!.review.candidateSha256, lessonId: src.lessonId,
    conceptId: concept.id, conceptTitle: concept.name,
    ...(page?.id ? { pageId: page.id } : {}), ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
  })

  const { owner, ownerKey, items, subject } = await records.run(workspace, async () => {
    const store = records.current(workspace), owner = store.courseOwner(), ownerKey = JSON.stringify(owner)
    const batches = new Map(store.mistakes.batches().map(batch => [batch.id, batch]))
    const firstRow = store.mistakes.row('question/' + input.mistakeIds[0]!)
    if (!firstRow?.value) throw badRequest('部分错题已移除，请刷新后重试')
    const firstSubject = batches.get(mistakeSchema.parse(firstRow.value).batchId)?.subject
    const targetSubject = firstSubject === 'english' || firstSubject === 'math' ? firstSubject : undefined
    if (!targetSubject) throw badRequest('错题组卷仅支持数学或英语错题本中的题目')
    const subjectLabel = targetSubject === 'english' ? '英语' : '数学'
    const subjectBooks = catalog.books.filter(book => isCurrentBook(book, targetSubject))
    if (!subjectBooks.length) throw badRequest(`请先启用已确认的${subjectLabel}课本后再生成错题试卷`)

    const fallbackBook = subjectBooks[0]!

    const resolved: MistakePaperItem[] = []
    let targetBookId: string | undefined
    for (const mistakeId of input.mistakeIds) {
      const row = store.mistakes.row('question/' + mistakeId)
      if (!row?.value) throw badRequest('部分错题已移除，请刷新后重试')
      const question = mistakeSchema.parse(row.value)
      if (!question.confirmed) throw badRequest('只能从已确认的错题生成试卷')
      const batch = batches.get(question.batchId)
      if (batch?.subject !== targetSubject) throw badRequest('同一份错题试卷须选择同一学科的错题')
      let matchedConcept: ExamConcept | undefined
      for (const link of question.links) {
        const book = subjectBooks.find(b => b.book.id === link.bookId && (!targetBookId || b.book.id === targetBookId))
        if (!book) continue
        if (!link.conceptId || link.indexSha256 && link.indexSha256 !== book.index.review.candidateSha256) continue
        const concept = book.index.concepts.find(c => c.id === link.conceptId)
        const src = concept?.sources.find(s => s.pageId === link.pageId && (!link.lessonId || s.lessonId === link.lessonId))
        if (!book.pages.some(page => page.id === link.pageId && page.contentSha256 === link.contentSha256)) continue
        if (concept && src) {
          targetBookId ??= book.book.id
          matchedConcept = toExamConcept(book, concept, src, book.pages.find(p => p.id === (src.pageId ?? link.pageId)))
          break
        }
      }
      resolved.push({ mistake: question, revision: row.revision, ...(matchedConcept ? { concept: matchedConcept } : {}), bookId: matchedConcept?.bookId ?? targetBookId ?? fallbackBook.book.id, sourceTitle: batch.title })
    }
    return { owner, ownerKey, items: resolved, subject: targetSubject }
  })

  const version = input.mode === 'redo'
    ? buildMistakeRedoDraft(input, items, subject)
    : await rpc.trackJob(generateMistakeVariantDraft(rpc.ctx, agent, input, items, rpc.assistanceTimeoutMs, AbortSignal.any([signal, rpc.shutdown.signal, AbortSignal.timeout(rpc.assistanceTimeoutMs)]), subject))
  return saveExamDraft(records, workspace, agent, owner, ownerKey, sessionId, input.requestId, version, '无法保存错题试卷草稿', signal)
}

export async function handleCreateCadencePaper(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: CadencePaperRequest,
  signal: AbortSignal,
): Promise<ExamVersionReceipt> {
  const input = cadencePaperRequestSchema.parse(request)
  const book = (await rpc.readCatalog(sessionId, signal, '请先刷新教材目录')).books.find(b => isCurrentBook(b, input.subject))
  if (!book) throw badRequest('请先启用对应学科的已审核课本后再生成复习卷')

  const now = Date.now(), win = calendarWindows(now)[input.period]
  const periodSummary = (await rpc.ctx.get('studentProfile')?.read(sessionId, {}, signal))?.cadence?.periods[input.period]
  if (!periodSummary || periodSummary.windowKey !== input.windowKey || win.windowKey !== input.windowKey) throw badRequest('复习周期已变化，请刷新后重试')
  return rpc.withRecords(sessionId, signal, ({ store, owner, ownerKey }) => {
    const wbSnap = store.workbooks.snapshot(ownerKey)
    const ids = periodSummary.paperMistakeIds ?? periodSummary.mistakes.map(item => item.mistakeId)
    const { mistakeSources, workbookSources } = cadenceSources(book, periodSummary.lessons, ids, {
      mistakes: store.mistakes.questionsWithRevision(), batches: store.mistakes.batches(),
      workbooks: wbSnap.books, workbookPages: wbSnap.pages, workbookQuestionIds: store.workbooks.questionIds(ownerKey),
    })
    const version = buildCadenceReviewPaper(input, book, mistakeSources, workbookSources)
    return store.transaction(() => {
      const saved = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId: input.requestId, version })
      if (!('version' in saved)) throw new RemoteError('gateway/bad-request', '无法保存复习卷草稿', {})
      store.cadence.recordExamVersion(ownerKey, input.period, input.windowKey, saved.version.paperId, now)
      return saved
    })
  })
}

export async function handleCreateWorkbookPaper(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: WorkbookPaperRequest,
  signal: AbortSignal,
): Promise<WorkbookPaperReply> {
  const input = workbookPaperRequestSchema.parse(request)
  const book = (await rpc.readCatalog(sessionId, signal, '请先刷新教材目录')).books.find(item => item.book.id === input.bookId && item.indexState === 'current' && item.index)
  if (!book?.index || book.indexState !== 'current') throw badRequest('请先确认当前教材目录后再生成同步练习纸')

  return rpc.withRecords(sessionId, signal, ({ store, owner, ownerKey }) => {
    const snapshot = store.workbooks.snapshot(ownerKey)
    const workbook = snapshot.books.find(item => item.id === input.workbookId && item.bookId === book.book.id)
    if (!workbook) throw badRequest('所选练习册不属于当前课本或已停用')
    const pages = input.pageIds.map(pageId => store.workbooks.page(ownerKey, pageId))
    if (pages.some(page => page.workbookId !== workbook.id)) throw badRequest('所选练习页不属于当前练习册')
    const printedPages = new Map(pages.map(page => {
      const organization = store.workbooks.intake.get(page).organization
      return [page.id, organization?.printedPage ?? ''] as const
    }))
    const version = buildWorkbookPaper(input, book, workbook, pages, printedPages)
    const saved = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId: input.requestId, version })
    if (!('version' in saved)) throw badRequest('无法保存同步练习卷草稿')
    if (!input.startNow) return { versionId: saved.versionId, receipt: saved }

    const started = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'start', requestId: `${input.requestId.slice(0, 76)}-a`, paperId: version.paperId, versionId: saved.versionId, mode: input.firstMode })
    if (!('id' in started)) throw badRequest('无法开始同步练习作答')
    return { versionId: saved.versionId, attemptId: started.id, receipt: saved }
  })
}

export async function handleRecognizeExam(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  attemptId: string,
  requestId: string,
  revision: number,
  allowRetry: boolean,
  signal: AbortSignal,
): Promise<ExamAttemptView> {
  const agent = await rpc.textbookAgent(sessionId, signal), records = rpc.ctx.studentRecords!, workspace = agent.session.header.cwd!
  jsonSchema.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u).parse(requestId)
  const store = records.current(workspace), owner = JSON.stringify(store.courseOwner()), attempt = store.exams.getAttempt(attemptId, owner)
  if (attempt.mode !== 'paper') throw new Error('只能转写纸面作答')
  const prepared = await records.run(workspace, async () => store.exams.beginTranscription(owner, requestId, attemptId, revision, allowRetry))
  if (prepared.cached) return prepared.cached
  const photos = await Promise.all(prepared.photos.map(async photo => ({ metadata: photo, bytes: (await store.exams.photoAsync(attemptId, photo.id)).bytes })))
  const lifetime = AbortSignal.any([signal, rpc.shutdown.signal])
  return rpc.trackJob((async () => {
    try {
      const answers = await recognizeExam(rpc.ctx, agent, prepared.version, photos, rpc.assistanceTimeoutMs, lifetime)
      return await records.run(workspace, async () => { lifetime.throwIfAborted(); return store.exams.saveTranscription(owner, requestId, attemptId, revision, answers) })
    } catch (error) {
      await records.run(workspace, async () => store.exams.failTranscription(requestId, attemptId)).catch(() => undefined)
      throw error
    }
  })())
}

export async function handleExamImage(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  attemptId: string,
  photoId: string,
  signal: AbortSignal,
): Promise<{ data: string; mediaType: string }> {
  const agent = await rpc.textbookAgent(sessionId, signal), recordStore = rpc.ctx.studentRecords!.current(agent.session.header.cwd!)
  recordStore.exams.getAttempt(attemptId, JSON.stringify(recordStore.courseOwner()))
  const image = await recordStore.exams.photoAsync(attemptId, photoId)
  signal.throwIfAborted()
  return { data: image.bytes.toString('base64'), mediaType: image.mediaType }
}
