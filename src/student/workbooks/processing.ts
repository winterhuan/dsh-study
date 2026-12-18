/** Workbook workers checkpoint per page; model calls never hold the workspace write queue. */
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { digest, ProcessingError, question, REVIEW_MODEL, REVIEW_THRESHOLD, type ReviewRequest } from '../textbooks/reviewer.ts'
import { isUnassignedAssessment, organizationSchema, type WorkbookJob, type WorkbookOrganization, type WorkbookReview } from './intake-schema.ts'
import type { WorkbookPage } from './schema.ts'
import type { WorkbookStore } from './store.ts'
import { workbookReviewRequest } from './models.ts'

export interface WorkbookProcessing {
  store: WorkbookStore
  job: WorkbookJob
  signal: AbortSignal
  book(): Promise<KnowledgeBook>
  commit<T>(action: () => T | Promise<T>): Promise<T>
  scan(pages: WorkbookPage[], all: WorkbookPage[], book: KnowledgeBook): Promise<(WorkbookOrganization & { pageId: string })[]>
  transcribe(page: WorkbookPage, keys: WorkbookPage[], book: KnowledgeBook, feedback: string, signal: AbortSignal): Promise<Pick<WorkbookPage, 'questions' | 'title' | 'lessons' | 'indexHash'>>
  review(request: ReviewRequest): Promise<{ id: string; scores: Record<string, number> }>
  adjudicate(request: ReviewRequest, rejected: string[], signal: AbortSignal): Promise<WorkbookReview['adjudication']>
}

function passed(receipt: WorkbookReview) {
  return Object.entries(receipt.scores).every(([key, score]) => score >= REVIEW_THRESHOLD || receipt.adjudication.some(check => check.check === key && check.verdict === 'accepted'))
}
/** Clean organization permits navigation, never publication of learner answers. */
export function workbookOrganized(store: WorkbookStore, page: WorkbookPage, indexHash: string) {
  const record = store.intake.get(page), org = record.organization
  const unassignedAssessment = !!org && isUnassignedAssessment(org)
  const issues = [...org?.issues.filter(issue => !(issue === 'lesson' && unassignedAssessment)) ?? [], ...(record.preflight?.warnings.length ? ['quality' as const] : [])]
  return !!org && record.approval !== 'pending' && record.pageRevision === page.revision && record.indexHash === indexHash && ['practice', 'test'].includes(org.role) && !org.duplicateOf && (org.lessons.length > 0 || unassignedAssessment) && !!org.printedPage && issues.every(issue => record.acceptedIssues.includes(issue))
}

/** Keep successful scan/transcription checkpoints across restarts and isolate per-page failures. */
export async function processWorkbook(deps: WorkbookProcessing): Promise<void> {
  const { store, signal } = deps
  let job = deps.job
  const current = () => store.intake.jobs(job.owner).find(value => value.id === job.id)!
  const active = () => {
    signal.throwIfAborted()
    const saved = current()
    if (!saved || saved.state === 'paused' || saved.state === 'idle' || saved.state === 'failed') throw new DOMException('Workbook task stopped', 'AbortError')
    return saved
  }
  const update = async (patch: Partial<WorkbookJob>) => deps.commit(() => { job = store.intake.saveJob({ ...active(), ...patch }); return job })
  const itemUpdate = async (pageId: string, patch: Partial<WorkbookJob['items'][number]>) => {
    await deps.commit(() => { const saved = active(); job = store.intake.saveJob({ ...saved, items: saved.items.map(item => item.pageId === pageId ? { ...item, ...patch } : item) }) })
  }
  const loadBook = async () => {
    active()
    const book = await deps.book()
    if (!book.index || book.indexState !== 'current' || book.index.review.candidateSha256 !== job.indexHash) throw new ProcessingError('stale', '教材目录已变化，请重新选择处理范围')
    return book
  }
  const pages = () => store.intake.migrate(job.owner, job.workbookId)
  const exact = (pageId: string) => {
    active()
    const page = store.page(job.owner, pageId), item = current().items.find(row => row.pageId === pageId)!
    if (page.revision !== item.revision) throw new ProcessingError('stale', '本页已被修改，已保留人工内容，请重新选择此页')
    return page
  }
  const review = async (request: ReviewRequest): Promise<WorkbookReview> => {
    active()
    const result = await deps.review(request)
    const keys = Object.keys(request.questions)
    if (keys.some(key => !Number.isFinite(result.scores[key]) || result.scores[key]! < 0 || result.scores[key]! > 1)) throw new ProcessingError('uncertain', '核验结果不完整，已保留草稿')
    const rejected = keys.filter(key => result.scores[key]! < REVIEW_THRESHOLD)
    const adjudication = rejected.length ? await deps.adjudicate(request, rejected, signal) : []
    return { requestId: result.id, scores: result.scores, adjudication }
  }
  const fail = async (pageId: string, error: unknown) => {
    if (signal.aborted || current()?.state === 'paused') return
    const blocked = error instanceof ProcessingError && ['budget', 'uncertain'].includes(error.state)
    await itemUpdate(pageId, { phase: blocked ? 'blocked' : 'failed', message: error instanceof Error ? error.message.slice(0, 3000) : '处理失败，原图与草稿已保留' })
    if (blocked) await update({ state: 'paused', message: error.message })
  }
  try {
    active()
    await loadBook()
    const control = await deps.review({ model: REVIEW_MODEL, state: { source: '小蝌蚪长出两条后腿。' }, questions: { supported: question('The source says tadpoles grow hind legs.'), unsupported: question('The source says tadpoles buy pencils.') } })
    if (!(control.scores.supported! >= REVIEW_THRESHOLD && control.scores.unsupported! <= 1 - REVIEW_THRESHOLD)) throw new ProcessingError('failed', 'Jev 未通过证据对照检查，未自动放行任何页面')
    for (const row of current().items) if (row.phase === 'running') await itemUpdate(row.pageId, { phase: 'blocked', message: '上次模型调用中断且未保存结果，请明确重试此页；可能再次计费' })
    if (current().items.some(row => row.phase === 'blocked')) { await update({ state: 'paused', message: '有未返回的调用，请明确重试或转人工核对' }); return }
    if (job.kind === 'organize') {
      await update({ state: 'organizing', message: '' })
      while (current().items.some(item => item.phase === 'queued')) {
        active()
        const selected = current().items.filter(item => item.phase === 'queued').slice(0, 6)
        const ready: WorkbookPage[] = []
        for (const item of selected) {
          try { ready.push(exact(item.pageId)) } catch (error) { await fail(item.pageId, error) }
        }
        if (!ready.length) continue
        try {
          const book = await loadBook(), all = pages()
          for (const page of ready) await itemUpdate(page.id, { phase: 'running' })
          const scanned = await deps.scan(ready, all, book)
          if (scanned.length !== ready.length || new Set(scanned.map(row => row.pageId)).size !== ready.length || scanned.some(row => !ready.some(page => page.id === row.pageId))) throw new Error('整理模型未返回完整照片清单')
          for (const row of scanned) {
            try {
              await deps.commit(async () => {
                await loadBook()
                const page = exact(row.pageId), record = store.intake.get(page)
                if (record.approval === 'manual') throw new Error('本页已人工核对，自动整理不会覆盖')
                const { pageId: _pageId, ...value } = row
                const organization = organizationSchema.parse({
                  ...value,
                  duplicateOf: record.preflight?.duplicateOf ?? value.duplicateOf,
                  issues: [...new Set([...value.issues, ...(record.preflight?.duplicateOf ? ['duplicate' as const] : [])])],
                })
                store.intake.put(page, { ...record, organization, indexHash: book.index!.review.candidateSha256, approval: 'pending', organizationReview: null, acceptedIssues: [], message: '' }, record.revision)
              })
              await itemUpdate(row.pageId, { phase: 'checking' })
            } catch (error) { await fail(row.pageId, error) }
          }
        } catch (error) { for (const page of ready) if (current().items.find(row => row.pageId === page.id)?.phase === 'running') await fail(page.id, error) }
        if (current().state === 'paused') return
      }
      for (const item of current().items.filter(item => item.phase === 'checking')) {
        try {
          await update({ state: 'reviewing' })
          const page = exact(item.pageId), book = await loadBook(), record = store.intake.get(page), all = pages()
          if (!record.organization) throw new Error('本页缺少整理草稿')
          const request = await workbookReviewRequest(store, page, all, book, record.organization, 'organize')
          const receipt = await review(request)
          await deps.commit(async () => {
            await loadBook()
            const latest = exact(page.id), entry = store.intake.get(latest)
            if (entry.revision !== record.revision) throw new Error('整理记录已修改，请重新核对本页')
            const org = entry.organization!, issues = isUnassignedAssessment(org) ? org.issues.filter(issue => issue !== 'lesson') : org.issues
            const clean = passed(receipt) && !issues.length && !entry.preflight?.warnings.length && !entry.preflight?.duplicateOf && !org.duplicateOf && org.role !== 'spread' && (!['practice', 'test'].includes(org.role) || (org.lessons.length > 0 || isUnassignedAssessment(org)) && !!org.printedPage)
            const revised = clean && ['practice', 'test'].includes(org.role) ? store.organize(job.owner, page.id, latest.revision, org.lessons, job.indexHash, org.title) : latest
            store.intake.put(revised, { ...entry, organizationReview: receipt, approval: clean ? 'jev' : 'pending', message: passed(receipt) ? '' : 'Jev 与独立复核仍有未通过项，请核对原图' }, entry.revision)
            const saved = active()
            job = store.intake.saveJob({ ...saved, items: saved.items.map(row => row.pageId === page.id ? { ...row, revision: revised.revision, phase: 'done', message: '' } : row) })
          })
        } catch (error) { await fail(item.pageId, error) }
        if (current().state === 'paused') return
      }
    } else {
      for (const item of current().items.filter(row => ['queued', 'checking'].includes(row.phase))) {
        try {
          let page = exact(item.pageId), book = await loadBook(), record = store.intake.get(page)
          if (!workbookOrganized(store, page, job.indexHash)) throw new Error('请先核对本页的整理、页码和课文关联')
          if (item.phase === 'queued') {
            if (page.state !== 'photo' || page.questions.length || page.results.length) throw new Error('本页已有编辑或作答，不会自动覆盖')
            const keys = pages().filter(other => {
              const entry = store.intake.get(other), org = entry.organization
              return entry.approval !== 'pending' && org?.role === 'answer_key' && org.answerFor.some(range => range.section === record.organization!.section && Number(record.organization!.printedPage) >= range.from && Number(record.organization!.printedPage) <= range.to)
            })
            await update({ state: 'recognizing' }); await itemUpdate(page.id, { phase: 'running' })
            const patch = await deps.transcribe(page, keys, book, '', signal)
            page = await deps.commit(async () => {
              await loadBook(); exact(page.id)
              const saved = store.candidate(job.owner, page.id, page.revision, { ...patch, lessons: page.lessons, indexHash: job.indexHash }).page
              const entry = store.intake.get(saved)
              store.intake.put(saved, { ...entry, transcriptionReview: null, transcriptionHash: digest(JSON.stringify(saved.questions)), repairs: 0 }, entry.revision)
              const old = active()
              job = store.intake.saveJob({ ...old, items: old.items.map(row => row.pageId === saved.id ? { ...row, phase: 'checking', revision: saved.revision } : row) })
              return saved
            })
          }
          for (;;) {
            await update({ state: 'reviewing' })
            page = exact(item.pageId); book = await loadBook(); record = store.intake.get(page)
            if (record.pageRevision !== page.revision || record.transcriptionHash !== digest(JSON.stringify(page.questions))) throw new Error('题目已被编辑，自动核验不会覆盖人工修改')
            const request = await workbookReviewRequest(store, page, pages(), book, record.organization!, 'transcribe')
            const receipt = record.transcriptionReview ?? await review(request)
            const accepted = passed(receipt)
            if (!accepted && record.repairs < 2) {
              await deps.commit(() => { const latest = exact(page.id); const entry = store.intake.get(latest); store.intake.put(latest, { ...entry, repairs: entry.repairs + 1, transcriptionReview: receipt }, entry.revision) })
              const patch = await deps.transcribe(page, [], book, JSON.stringify(receipt.adjudication), signal)
              await deps.commit(() => {
                const latest = exact(page.id), entry = store.intake.get(latest)
                const saved = store.repair(job.owner, latest.id, latest.revision, patch)
                store.intake.put(saved, { ...entry, transcriptionReview: null, transcriptionHash: digest(JSON.stringify(saved.questions)) }, entry.revision)
                const old = active(); job = store.intake.saveJob({ ...old, items: old.items.map(row => row.pageId === saved.id ? { ...row, revision: saved.revision } : row) })
              })
              continue
            }
            await deps.commit(async () => {
              await loadBook()
              const latest = exact(page.id), entry = store.intake.get(latest)
              if (entry.revision !== record.revision) throw new Error('本页已修改，请重新核对')
              store.intake.put(latest, { ...entry, transcriptionReview: receipt, message: accepted ? '' : '转写核验未通过，请核对原图' }, entry.revision)
              const clean = accepted && !entry.preflight?.duplicateOf && entry.organization?.handwriting === 'none' && entry.organization.marks === 'none' && !store.intake.problems(pages(), job.indexHash).some(problem => problem.pageIds.includes(page.id) && problem.kind !== 'handwriting') && latest.questions.every(q => !q.response.trim() && q.teacher === 'none' && q.status === 'blank')
              const released = clean ? store.release(job.owner, page.id, page.revision, book) : latest
              const old = active(); job = store.intake.saveJob({ ...old, items: old.items.map(row => row.pageId === page.id ? { ...row, revision: released.revision, phase: 'done', message: '' } : row) })
            })
            break
          }
        } catch (error) { await fail(item.pageId, error) }
        if (current().state === 'paused') return
      }
    }
    await update({ state: 'idle', message: '' })
  } catch (error) {
    if (signal.aborted || current()?.state === 'paused') return
    await update({ state: error instanceof ProcessingError && ['budget', 'uncertain'].includes(error.state) ? 'paused' : 'failed', message: error instanceof Error ? error.message.slice(0, 3000) : '处理未完成，照片与进度已保留' })
  }
}
