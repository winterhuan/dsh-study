import { knowledgeLinks } from './links.ts'
import type { KnowledgeIndex } from './schema.ts'
import type { Textbook } from '../textbooks/schema.ts'
import { conceptName } from './concepts.ts'
import type { MistakeLink } from '../mistakes/schema.ts'

/** Build one translation table per publication. Never match by an ordinal ID alone. */
export function catalogLinkMigration(book: Textbook, previous: KnowledgeIndex, next: KnowledgeIndex, printed: Map<string, string>) {
  const choices = knowledgeLinks([{ book, index: next, indexState: 'current', pages: next.pages.map(p => ({
    id: p.id, position: p.position, printedPage: printed.get(p.id) ?? '', contentSha256: p.contentSha256, revision: 1, status: 'confirmed', hasContent: true,
  })) }])
  const names = new Map(next.concepts.map(c => [c.id, conceptName(book.subject, c.name)]))
  return (link: MistakeLink): MistakeLink => {
    if (link.bookId !== book.id || link.indexSha256 !== previous.review.candidateSha256 || !link.lessonId) return link
    const old = previous.pages.find(p => p.id === link.pageId), page = next.pages.find(p => p.id === link.pageId)
    if (!old || !page || old.sha256 !== page.sha256 || old.contentSha256 !== link.contentSha256 || page.contentSha256 !== link.contentSha256) return link
    if (!previous.lessons.some(l => l.id === link.lessonId && l.pageIds.includes(link.pageId))) return link
    const matches = choices.filter(c => c.pageId === link.pageId && c.lessonId)
    if (!link.conceptId) return matches.find(c => !c.conceptId) ?? link
    const prior = previous.concepts.find(c => c.id === link.conceptId && c.sources.some(s => s.lessonId === link.lessonId && s.pageId === link.pageId))
    if (!prior) return link
    const targets = matches.filter(c => c.conceptId && names.get(c.conceptId) === conceptName(book.subject, prior.name))
    if (targets.length > 1) {
      const exact = targets.filter(c => next.concepts.some(n => n.id === c.conceptId && n.name === prior.name && n.definition === prior.definition))
      if (exact.length === 1) return exact[0]!
    }
    return targets.length === 1 ? targets[0]! : link
  }
}
