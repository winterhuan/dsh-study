/** Mistake intake, image/preview reads, textbook link suggestion, and batch diagnosis RPC handlers. */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { z as jsonSchema } from 'zod'
import { assist } from '../tutoring/assist.ts'
import { linkCandidates, parseSuggestions, type LinkSuggestion } from '../mistakes/suggestions.ts'
import { buildSubjectConceptCatalog, parseBatchDiagnosis, subjectErrorTags, trailingJsonObject, type DiagnosisMiss, type MistakeDiagnosisChunk, type MistakeDiagnosisJob } from '../mistakes/diagnosis.ts'
import { knowledgeLinks } from '../knowledge/links.ts'
import { skillHint } from '../knowledge/skills.ts'
import { mistakeCommandSchema, mistakeLinkKey, mistakeSchema, type Mistake, type MistakeLink } from '../mistakes/schema.ts'
import type { TextbookPairing } from '../textbooks/service.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { StudentJsonValue, StudentSessionId } from '../types.ts'
import { storedDiagnosisJob, type ActiveDiagnosis, type StudentRpcContext } from './context.ts'

export async function handleMistakes(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: StudentJsonValue,
  signal: AbortSignal,
): Promise<StudentJsonValue> {
  const command = mistakeCommandSchema.parse(request)
  return rpc.wireJson(await rpc.ctx.studentMistakes.command(await rpc.textbookAgent(sessionId, signal), command))
}

export async function handleMistakePair(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  signal: AbortSignal,
): Promise<TextbookPairing> {
  return rpc.ctx.studentTextbooks.pair(await rpc.textbookAgent(sessionId, signal), { mistakes: true })
}

export async function handleMistakeImage(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  batchId: string,
  pageId: string,
  signal: AbortSignal,
): Promise<{ data: string; mediaType: string }> {
  const result = await rpc.ctx.studentMistakes.imageAsync(await rpc.textbookAgent(sessionId, signal), batchId, pageId)
  signal.throwIfAborted()
  return { data: result.bytes.toString('base64'), mediaType: result.mediaType }
}

export async function handleMistakePreview(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  batchId: string,
  pageId: string,
  sha256Digest: string,
  signal: AbortSignal,
): Promise<{ data: string; mediaType: string }> {
  const bytes = await rpc.ctx.studentMistakes.preview(await rpc.textbookAgent(sessionId, signal), batchId, pageId, sha256Digest)
  signal.throwIfAborted()
  return { data: bytes.toString('base64'), mediaType: 'image/webp' }
}

async function suggestLinks(
  rpc: StudentRpcContext,
  agent: Agent,
  sessionId: StudentSessionId,
  question: Mistake,
  revision: number,
  signal: AbortSignal,
): Promise<LinkSuggestion[]> {
  const store = agent.ctx.get('studentRecords')!.current(agent.session.header.cwd!)
  const unchanged = () => { if ((store.mistakes.row('question/' + question.id)?.revision ?? 0) !== revision) throw new Error('错题已更新，请重新核对') }
  unchanged()
  const subject = store.mistakes.batch(question.batchId).subject
  const catalog = await rpc.readCatalog(sessionId, signal, '请重新加载课本目录', false)
  const candidates: { link: MistakeLink; text: string }[] = []
  for (const link of linkCandidates(catalog.books, subject, question.stem, question.reference, question.links)) {
    const page = catalog.books.find(book => book.book.id === link.bookId)!.pages.find(page => page.id === link.pageId)!
    const result = await rpc.knowledge(sessionId, { kind: 'page', bookId: link.bookId, pageId: link.pageId, revision: page.revision }, signal)
    if (result.kind === 'page') candidates.push({ link, text: result.markdown.slice(0, 8000) })
  }
  if (!candidates.length) return []
  const actualResponse = question.responseEvidence?.firstResponseStatus === 'visible' ? question.responseEvidence.firstResponse : undefined
  const result = await assist(rpc.ctx, agent, {
    title: '错题关联 · ' + question.number,
    timeoutMs: rpc.assistanceTimeoutMs,
    instructions: 'Suggest up to three textbook links for the mistake by inspecting BOTH the question stem and the learner’s actual wrong answer. Return JSON {suggestions:[{candidate,quote,reason}]}. candidate is the zero-based source number; quote must be a verbatim excerpt from its supplied text, reason explains which specific knowledge point the learner missed and how it connects to the mistake. Prefer the specific concept over a broad lesson. Return an empty list when evidence is insufficient. Do not solve or grade the question.',
    content: [{ type: 'text', text: JSON.stringify({ question: question.stem, ...(actualResponse ? { actualWrongAnswer: actualResponse } : {}), judgment: question.judgment, candidates }) }],
    parse: value => parseSuggestions(value, candidates),
  }, signal)
  unchanged()
  const current = await rpc.knowledge(sessionId, { kind: 'catalog' }, signal)
  const keys = new Set(current.kind === 'catalog' ? knowledgeLinks(current.books.filter(book => book.book.enabled !== false)).map(mistakeLinkKey) : [])
  if (result.some(row => !keys.has(mistakeLinkKey(row.link)))) throw new Error('教材来源已变化，请重新获取建议')
  return rpc.wire(result)
}

export async function handleSuggestMistakeLinks(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  question: Mistake,
  revision: number,
  signal: AbortSignal,
): Promise<LinkSuggestion[]> {
  const agent = await rpc.textbookAgent(sessionId, signal)
  const input = mistakeSchema.parse(question)
  jsonSchema.number().int().nonnegative().parse(revision)
  return rpc.trackJob(suggestLinks(rpc, agent, sessionId, input, revision, AbortSignal.any([signal, rpc.shutdown.signal])))
}

async function runDiagnosisChunk(
  rpc: StudentRpcContext,
  chunk: MistakeDiagnosisChunk,
  index: number,
  books: KnowledgeBook[],
  agent: Agent,
  store: ReturnType<NonNullable<Context['studentRecords']>['current']>,
  job: ActiveDiagnosis,
  signal: AbortSignal,
): Promise<void> {
  if (JSON.stringify(store.courseOwner()) !== job.owner) throw new Error('学习档案已切换，归因已暂停。')
  const { subject, group } = chunk
  const conceptCatalog = buildSubjectConceptCatalog(books, subject)
  const misses: DiagnosisMiss[] = []
  const targets = group.flatMap(item => {
    const row = store.mistakes.row('question/' + item.id)
    if (!row?.value || !('stem' in row.value) || row.revision !== item.revision) return []
    const { reference, links } = row.value
    const candidates = linkCandidates(books, subject, item.stem, reference, links, true).flatMap(link => {
      const entry = conceptCatalog.find(c => c.bookId === link.bookId && c.conceptId === link.conceptId)
      if (!entry || !link.lessonId) return []
      const lessonTitle = books.find(b => b.book.id === link.bookId)?.index?.lessons.find(l => l.id === link.lessonId)?.title ?? entry.lessonTitle
      return [{ ...entry, link, lessonId: link.lessonId, lessonTitle }]
    })
    if (candidates.length) return [{ ...item, candidates, hasWrongAnswer: Boolean(item.actualWrongAnswer) }]
    const hint = skillHint(subject, item.stem, reference)
    misses.push({ mistakeId: item.id, revision: item.revision, reason: !conceptCatalog.length ? 'noCatalog' : hint?.extension ? 'extension' : 'noCandidate', skill: hint?.name })
    return []
  })
  const allowedErrorTags = subjectErrorTags(subject)
  const diagnosed = targets.length ? await assist(rpc.ctx, agent, {
    title: `错题批量知识点归因 · ${subject}（${group.length} 题）`,
    timeoutMs: rpc.assistanceTimeoutMs,
    idleTimeoutMs: rpc.config.diagnosisIdleTimeoutMs ?? 600_000,
    instructions: 'Match each mistake to 1–3 exact supplied textbook concept IDs using the question stem and any supplied first response. Never inspect workspace files, ask a question, solve or re-grade. When firstResponseStatus is not visible, use the stem only for concept matching and leave errorTags and diagnosis empty; do not infer why the learner was wrong. If the evidence does not support a specific concept, return empty conceptIds. Return JSON {items:[{mistakeId,conceptIds,errorTags,diagnosis}]}. Use only supplied IDs and subject-allowed tags. When a visible first response is supplied, a concise Chinese diagnosis may describe only an error directly shown by that response.',
    content: [{ type: 'text', text: JSON.stringify({ subject, allowedErrorTags, mistakes: targets.map(({ candidates, hasWrongAnswer, ...item }) => ({ ...item, firstResponseStatus: hasWrongAnswer ? 'visible' : 'not-recorded', concepts: candidates.map(c => ({ id: `${c.bookId}:${c.conceptId}`, name: c.name, lesson: c.lessonTitle, def: c.definition })) })) }) }],
    parse: value => {
      const rejected: DiagnosisMiss[] = []
      return { items: parseBatchDiagnosis(value, targets, conceptCatalog, rejected), misses: rejected }
    },
    recoverTextResult: trailingJsonObject,
  }, signal) : { items: [], misses: [] }
  job.snapshot = { ...job.snapshot, items: [...job.snapshot.items, ...diagnosed.items], misses: [...job.snapshot.misses ?? [], ...misses, ...diagnosed.misses], completedChunks: job.snapshot.completedChunks + 1 }
  job.nextChunk = index + 1
  store.saveDiagnosis(job.owner, storedDiagnosisJob(job))
}

async function runBatchDiagnosis(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  job: ActiveDiagnosis,
  signal: AbortSignal,
): Promise<void> {
  const agent = await rpc.textbookAgent(sessionId, signal)
  const store = agent.ctx.get('studentRecords')!.current(job.workspace)
  const catalog = await rpc.readCatalog(sessionId, signal, '请重新加载课本目录', false)
  if (JSON.stringify(store.courseOwner()) !== job.owner) throw new Error('学习档案已切换，归因已暂停。')
  if (job.chunks.length) {
    for (let index = job.nextChunk; index < job.chunks.length; index++) {
      signal.throwIfAborted()
      if (job.stopRequested) break
      await runDiagnosisChunk(rpc, job.chunks[index]!, index, catalog.books, agent, store, job, signal)
    }
    if (signal.aborted) throw signal.reason
    job.snapshot = { ...job.snapshot, status: job.stopRequested ? 'stopped' : 'completed' }
    store.saveDiagnosis(job.owner, storedDiagnosisJob(job))
    return
  }
  const batchById = new Map(store.mistakes.batches().map(batch => [batch.id, batch] as const))
  const bySubject = new Map<string, Array<{ id: string; revision: number; subject: string; number: string; stem: string; actualWrongAnswer?: string }>>()
  for (const id of job.mistakeIds) {
    const row = store.mistakes.row('question/' + id)
    if (!row?.value || !('stem' in row.value) || !row.value.confirmed) continue
    const subject = batchById.get(row.value.batchId)?.subject ?? 'other'
    if (subject === 'other') continue
    const list = bySubject.get(subject) ?? []
    const actualWrongAnswer = row.value.responseEvidence?.firstResponseStatus === 'visible' ? row.value.responseEvidence.firstResponse?.slice(0, 400) : undefined
    const stem = row.value.stem.length > 1200 ? row.value.stem.slice(0, 600) + row.value.stem.slice(-600) : row.value.stem
    list.push({ id: row.value.id, revision: row.revision, subject, number: row.value.number, stem, ...(actualWrongAnswer ? { actualWrongAnswer } : {}) })
    bySubject.set(subject, list)
  }
  job.chunks = [...bySubject].flatMap(([subject, group]) => {
    const parts: MistakeDiagnosisChunk[] = []
    for (let index = 0; index < group.length; index += 3) parts.push({ subject, group: group.slice(index, index + 3) })
    return parts
  })
  job.snapshot = { ...job.snapshot, totalChunks: job.chunks.length }
  store.saveDiagnosis(job.owner, storedDiagnosisJob(job))
  for (let index = 0; index < job.chunks.length; index++) {
    signal.throwIfAborted()
    if (job.stopRequested) break
    try {
      await runDiagnosisChunk(rpc, job.chunks[index]!, index, catalog.books, agent, store, job, signal)
    } catch (error) {
      if (signal.aborted) throw error
      if (error instanceof Error && error.name === 'TimeoutError') {
        job.snapshot = { ...job.snapshot, status: 'interrupted', error: error.message }
        store.saveDiagnosis(job.owner, storedDiagnosisJob(job))
        return
      }
      job.snapshot = { ...job.snapshot, status: 'interrupted', failedChunks: job.snapshot.failedChunks + 1, error: error instanceof Error ? error.message : '归因未完成，可继续处理' }
      job.nextChunk = index
      store.saveDiagnosis(job.owner, storedDiagnosisJob(job))
      return
    }
  }
  job.snapshot = { ...job.snapshot, status: job.stopRequested ? 'stopped' : 'completed' }
  store.saveDiagnosis(job.owner, storedDiagnosisJob(job))
}

export async function handleDiagnoseMistakes(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: { action: 'start'; mistakeIds: string[] } | { action: 'status' } | { action: 'stop' },
  signal: AbortSignal,
): Promise<MistakeDiagnosisJob | undefined> {
  const input = jsonSchema.discriminatedUnion('action', [
    jsonSchema.object({ action: jsonSchema.literal('start'), mistakeIds: jsonSchema.array(jsonSchema.string().min(1).max(160)).min(1).max(25) }).strict(),
    jsonSchema.object({ action: jsonSchema.literal('status') }).strict(),
    jsonSchema.object({ action: jsonSchema.literal('stop') }).strict(),
  ]).parse(request)
  const header = await rpc.resolveMainSessionHeader(sessionId, '请选择一个学习工作区')
  signal.throwIfAborted()
  const workspace = header.cwd!
  const store = rpc.ctx.studentRecords!.current(workspace)
  const owner = JSON.stringify(store.courseOwner())
  const key = JSON.stringify([workspace, owner])
  let current = rpc.diagnosisJobs.get(key)
  if (!current) {
    const saved = store.diagnosisJob()
    if (saved) {
      current = { ...saved, workspace, owner, stopRequested: false }
      if (saved.snapshot.status === 'running' || saved.snapshot.status === 'stopping') {
        current.snapshot = { ...saved.snapshot, status: 'interrupted', error: 'Student 重启时归因尚未完成，可继续处理。' }
        store.saveDiagnosis(owner, storedDiagnosisJob(current))
      }
      rpc.diagnosisJobs.set(key, current)
    }
  }
  if (input.action !== 'start') {
    if (!current) return undefined
    if (input.action === 'stop' && current.snapshot.status === 'running') {
      current.stopRequested = true
      current.snapshot = { ...current.snapshot, status: 'stopping' }
      store.saveDiagnosis(owner, storedDiagnosisJob(current))
    }
    return rpc.wire(current.snapshot)
  }
  if (current && (current.snapshot.status === 'running' || current.snapshot.status === 'stopping')) return rpc.wire(current.snapshot)
  if ((current?.snapshot.status === 'interrupted' || current?.snapshot.status === 'stopped' || current?.snapshot.status === 'failed') && current.nextChunk < current.chunks.length) {
    const resumed = current
    resumed.snapshot = { ...resumed.snapshot, status: 'running' }
    delete resumed.snapshot.error
    resumed.stopRequested = false
    store.saveDiagnosis(resumed.owner, storedDiagnosisJob(resumed))
    void rpc.trackJob(runBatchDiagnosis(rpc, sessionId, resumed, rpc.shutdown.signal))
      .catch(error => {
        resumed.snapshot = { ...resumed.snapshot, status: 'interrupted', error: error instanceof Error ? error.message : '归因中断，可继续处理' }
        store.saveDiagnosis(resumed.owner, storedDiagnosisJob(resumed))
      })
    return rpc.wire(resumed.snapshot)
  }
  const job: ActiveDiagnosis = {
    workspace,
    owner,
    snapshot: { id: randomUUID(), status: 'running', items: [], completedChunks: 0, totalChunks: 0, failedChunks: 0 },
    stopRequested: false,
    mistakeIds: [...new Set(input.mistakeIds)],
    chunks: [],
    nextChunk: 0,
  }
  rpc.diagnosisJobs.set(key, job)
  void rpc.trackJob(runBatchDiagnosis(rpc, sessionId, job, rpc.shutdown.signal))
    .catch(error => {
      job.snapshot = { ...job.snapshot, status: 'interrupted', error: error instanceof Error ? error.message : '归因中断，可继续处理' }
      store.saveDiagnosis(job.owner, storedDiagnosisJob(job))
    })
  return rpc.wire(job.snapshot)
}
