import { assignedScope } from './scope.ts'
import { conceptName } from '../knowledge/concepts.ts'
import { knowledgeLinks } from '../knowledge/links.ts'
import type { ExamWorkbookMode } from '../exams/schema.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { skillHint } from '../knowledge/skills.ts'
import type { MistakeLink } from '../mistakes/schema.ts'
import type { WorkbookAttributionInput, WorkbookPage } from './schema.ts'

/** Restrict suggestions to the section. Explicit reviews may refer to other lessons. */
export function workbookChoices(book: KnowledgeBook, lessons?: string[]) {
  const seen = new Set<string>()
  return knowledgeLinks([book]).flatMap(link => {
    if (!link.lessonId || !link.conceptId || lessons && !lessons.includes(link.lessonId)) return []
    const key = JSON.stringify([link.lessonId, link.conceptId])
    const concept = book.index?.concepts.find(c => c.id === link.conceptId)
    if (!concept || seen.has(key)) return []
    seen.add(key)
    return [{ link, name: concept.name, conceptId: link.conceptId, lessonId: link.lessonId }]
  })
}

/** Predictions are review drafts, never a source of mastery. */
export function proposeAttributions(book: KnowledgeBook, page: WorkbookPage): WorkbookAttributionInput[] {
  const all = workbookChoices(book), subject = book.book.subject
  const suggestions = page.questions.map((q, index): WorkbookAttributionInput => {
    const scope = assignedScope(page,index)
    const lessons = scope.kind === 'lessons' ? scope.lessons : []
    const choices = all.filter(choice => lessons.includes(choice.lessonId))
    const hint = skillHint(subject, q.prompt, q.reference)
    const name = hint?.name ?? q.skillHint
    const matches = choices.filter(c => hint ? hint.matches.test(c.name) : name ? conceptName(subject, c.name) === conceptName(subject, name) : c.name.length >= 3 && q.prompt.includes(c.name))
    const candidates = matches.length || !hint?.fallback ? matches : choices.filter(c => hint.fallback!.test(c.name))
    if (candidates.length === 1 && candidates[0]!.name.length <= 300) {
      const { name, lessonId, conceptId } = candidates[0]!
      return { index, status: 'linked', targets: [{ name, lessonId, conceptId }] }
    }
    return name
      ? { index, status: 'linked', targets: [{ name: conceptName(subject, name), ...(lessons.length === 1 ? { lessonId: lessons[0] } : {}) }] }
      : { index, status: 'pending' }
  })
  if (page.indexHash !== book.index?.review.candidateSha256) return suggestions
  return page.attributions.map((item, index) => {
    if (item.status === 'pending') return suggestions[index]!
    if (item.status === 'no-match') return { index, status: 'no-match' }
    return { index, status: 'linked', targets: item.targets }
  })
}

export function bindingLinks(book: KnowledgeBook, page: WorkbookPage, lessons: MistakeLink[]) {
  const choices = workbookChoices(book), result = new Map<number, MistakeLink[]>()
  for (const decision of page.attributions) {
    const { index } = decision
    if (decision.status !== 'linked') {
      const scope = assignedScope(page,index)
      result.set(index, scope.kind === 'lessons' ? lessons.filter(link => link.lessonId && scope.lessons.includes(link.lessonId)) : [])
      continue
    }
    const links = decision.targets.flatMap(target => {
      if (target.lessonId && !book.index?.lessons.some(l=>l.id===target.lessonId && !l.supplemental)) throw new Error('请核对练习题号和课文范围')
      if (!target.conceptId) return target.lessonId ? lessons.filter(l => l.lessonId === target.lessonId) : []
      const match = choices.find(c => c.conceptId === target.conceptId && c.lessonId === target.lessonId)
      if (!match || match.link.indexSha256 !== page.indexHash) throw new Error('请重新核对教材知识点')
      return [match.link]
    })
    result.set(index, [...new Map(links.map(l => [l.conceptId ?? l.lessonId, l])).values()])
  }
  return result
}

/** Snapshot all confirmed identities, including those without a textbook source. */
export function workbookExamSource(book: KnowledgeBook, page: WorkbookPage, index: number, mode: ExamWorkbookMode, printedPage?: string) {
  const decision = page.attributions[index]
  const targets = book.index && page.indexHash === book.index.review.candidateSha256 && decision?.status === 'linked' ? decision.targets : []
  const choices = targets.length ? workbookChoices(book) : []
  const concepts = targets.flatMap(target => {
    const match = choices.find(c => c.lessonId === target.lessonId && c.conceptId === target.conceptId)
    if (!match) return []
    const { bookId, pageId, contentSha256 } = match.link
    return [{ bookId, pageId, contentSha256, indexSha256: page.indexHash, lessonId: match.lessonId, conceptId: match.conceptId, conceptTitle: match.name }]
  })
  return {
    concepts,
    workbookRef: {
      workbookId: page.workbookId, pageId: page.id, pageNumber: page.number, questionIndex: index, mode,
      ...(page.photos.some(photo => photo.id === page.sourceId) ? { photoId: page.sourceId } : {}),
      ...(printedPage ? { printedPage } : {}),
      ...(targets.length ? { knowledgePointIds: targets.map(t => t.knowledgePointId) } : {}),
    },
  }
}
