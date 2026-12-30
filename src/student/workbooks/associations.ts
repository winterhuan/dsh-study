import { referencedLessons } from './scope.ts'
import { createHash, randomUUID } from 'node:crypto'
import type { KnowledgeBook, KnowledgeIndex } from '../knowledge/schema.ts'
import { mistakeSchema, mistakeLinkKey, type MistakeLink } from '../mistakes/schema.ts'
import type { MistakeStore } from '../mistakes/store.ts'
import { bindingLinks, workbookChoices } from './workbook-skills.ts'
import type { Workbook, WorkbookPage } from './schema.ts'

type Result = WorkbookPage['results'][number]
type Publication = { stable?: boolean; before: KnowledgeIndex; prior: KnowledgeBook; migrate(link: MistakeLink): MistakeLink }
const key = (page: WorkbookPage, r: Result) => JSON.stringify([page.workbookId, page.id, r.round, r.index])
export function workbookSource(page: WorkbookPage, r: Result, subject: Workbook['subject']) {
  const decision = page.attributions[r.index]
  return { workbookId: page.workbookId, pageId: page.id, sourceId: r.sourceId, round: r.round, index: r.index,
    ...(decision?.status === 'no-match' ? { noMatch: true as const } : {}),
    ...(decision?.status === 'linked' ? { points: decision.targets.map(t => ({ id: t.knowledgePointId, subject, name: t.name })) } : {}) }
}

/** Translate the entire scope or leave the page stale. A legacy chapter digest commits to its page set. */
export function translatePage(page: WorkbookPage, book: KnowledgeBook, publication?: Publication, shared?: Map<string, MistakeLink[]>): WorkbookPage | undefined {
  const next = book.index!, previous = publication?.before
  const mentioned = referencedLessons(page)
  if (!mentioned.length || !page.indexHash || (previous && previous.review.candidateSha256 !== page.indexHash)) return
  const lessons = new Map<string, string>()
  for (const id of mentioned) {
    const old = previous?.lessons.find(l => l.id === id)
    const current = next.lessons.find(l => !l.supplemental && l.id === id)
    if (publication?.stable && old && current && old.pageIds.some(pid => current.pageIds.includes(pid))) {
      lessons.set(id,id)
      continue
    }
    const anchors = shared?.get(JSON.stringify([page.indexHash, id])) ?? page.results.flatMap(r => r.links.filter(l => l.lessonId === id))
    if (previous && (!old || old.pageIds.some(pid => {
      const a = previous.pages.find(p => p.id === pid), b = next.pages.find(p => p.id === pid)
      return !a || !b || a.contentSha256 !== b.contentSha256
    }))) return
    if (anchors.some(l => l.bookId !== book.book.id || l.indexSha256 !== page.indexHash || !next.pages.some(p => p.id === l.pageId && p.contentSha256 === l.contentSha256))) return
    const matches = next.lessons.filter(l => !l.supplemental && (old
      ? old.pageIds.every(pid => l.pageIds.includes(pid))
      : anchors.length ? anchors.every(a => l.pageIds.includes(a.pageId))
      : id === `chapter-${createHash('sha256').update(JSON.stringify([...l.pageIds].sort())).digest('hex').slice(0, 32)}`))
    if (matches.length !== 1) return
    lessons.set(id, matches[0]!.id)
  }
  if (new Set(lessons.values()).size !== mentioned.length) return
  const translate = (ids: string[]) => ids.map(id => lessons.get(id)!)
  const target = { ...page, lessons: translate(page.lessons), indexHash: next.review.candidateSha256 }
  if (page.assignments) target.assignments = page.assignments.map(scope => scope?.kind === 'lessons'
    ? { ...scope, lessons: translate(scope.lessons) } : scope)
  if (page.questionLessons) target.questionLessons = page.questionLessons.map(translate)
  if (page.attributions.length) {
    target.attributions = []
    const choices = publication ? workbookChoices(publication.prior) : []
    for (const decision of page.attributions) {
      if (decision.status !== 'linked') { target.attributions.push(decision); continue }
      const targets: typeof decision.targets = []
      for (const b of decision.targets) {
        const lessonId = b.lessonId && lessons.get(b.lessonId)
        if (!b.conceptId) {
          if (b.lessonId && !lessonId && !next.lessons.some(l=>l.id===b.lessonId)) return
          targets.push({ ...b, ...(lessonId ? { lessonId } : {}) })
          continue
        }
        const prior = choices.find(c => c.lessonId === b.lessonId && c.conceptId === b.conceptId)
        const link = prior && publication?.migrate(prior.link)
        if (!link?.conceptId || !link.lessonId || link.indexSha256 !== target.indexHash || lessonId && link.lessonId !== lessonId) return
        targets.push({ ...b, lessonId:link.lessonId, conceptId: link.conceptId })
      }
      target.attributions.push({ ...decision, targets })
    }
  }
  return target
}

export function projectResults(book: KnowledgeBook, page: WorkbookPage, links: MistakeLink[]) {
  const byIndex = bindingLinks(book, page, links)
  return { ...page, results: page.results.map(r => ({ ...r, links: byIndex.get(r.index) ?? links })) }
}

/** The source is fixed by the unique answer. A reconciliation only refreshes its reviewed links. */
export function syncWorkbookMistakes(store: Pick<MistakeStore, 'questionsWithRevision' | 'writeSourceInTransaction'>, pairs: { before: WorkbookPage; after: WorkbookPage }[], subject: Workbook['subject']) {
  const rows = new Map(pairs.flatMap(({ before, after }) => after.results.flatMap((r, i) => r.question.status === 'wrong' || r.question.status === 'partial'
    ? [[key(after, r), { page: after, r, changed: before !== after, reviewChanged: JSON.stringify(before.attributions[r.index]) !== JSON.stringify(after.attributions[r.index]), old: before.results[i]?.links ?? [] }] as const] : [])))
  if (!rows.size) return
  for (const { question: q, revision } of store.questionsWithRevision()) {
    const s = q.workbookSource
    if (!s || !q.confirmed) continue
    const row = rows.get(JSON.stringify([s.workbookId, s.pageId, s.round, s.index]))
    if (!row) continue
    const {page,r,old,changed,reviewChanged}=row
    const source = workbookSource(page, r, subject)
    if (!changed && JSON.stringify(q.workbookSource) === JSON.stringify(source)) continue
    const prior = new Set(old.map(mistakeLinkKey))
    const kept = q.links.filter(l => !prior.has(mistakeLinkKey(l)))
    const additions = kept.some(l => l.conceptId) ? r.links.filter(l => l.conceptId) : r.links
    const links = [...new Map([...kept, ...additions].map(l => [mistakeLinkKey(l), l])).values()]
    if (links.length > 20) throw new Error('错题关联超过 20 项，请核对后重试')
    const value = mistakeSchema.parse({ ...q, workbookSource: source, links })
    if (!reviewChanged && JSON.stringify(value) === JSON.stringify(q)) continue
    store.writeSourceInTransaction('question/' + q.id, 'workbook-' + randomUUID(), { revision, value }, value)
  }
}
