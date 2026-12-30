import { knowledgeLinks } from './links.ts'
import type { KnowledgeBook, KnowledgeIndex } from './schema.ts'
import type { Textbook } from '../textbooks/schema.ts'
import { conceptName } from './concepts.ts'
import type { MistakeLink } from '../mistakes/schema.ts'

/** Catalog snapshot used within the publication transaction. */
export function publishedBook(book: Textbook, next: KnowledgeIndex, printed: Map<string, string>): KnowledgeBook {
  return { book, index: next, indexState: 'current', pages: next.pages.map(p => ({
    id: p.id, position: p.position, printedPage: printed.get(p.id) ?? '', contentSha256: p.contentSha256, revision: 1, status: 'confirmed', hasContent: true,
  })) }
}

/** Build one translation table per publication. Never match by an ordinal ID alone. */
export function catalogLinkMigration(book: Textbook, previous: KnowledgeIndex, next: KnowledgeIndex, printed: Map<string, string>, publication = false) {
  const choices = knowledgeLinks([publishedBook(book, next, printed)])
  const names = new Map(next.concepts.map(c => [c.id, conceptName(book.subject, c.name)]))
  return (link: MistakeLink): MistakeLink => {
    if (link.bookId !== book.id || link.indexSha256 !== previous.review.candidateSha256 || !link.lessonId) return link
    const old = previous.pages.find(p => p.id === link.pageId), page = next.pages.find(p => p.id === link.pageId)
    if (!old || !page || old.contentSha256 !== link.contentSha256) return link
    if (!previous.lessons.some(l => l.id === link.lessonId && l.pageIds.includes(link.pageId))) return link
    if (next.lessons.filter(l => l.pageIds.includes(link.pageId)).length !== 1) return link
    const matches = choices.filter(c => c.pageId === link.pageId && c.lessonId)
    const sameLesson = matches.find(c => !c.conceptId && c.lessonId === link.lessonId)
    const unchanged = page.contentSha256 === link.contentSha256
    if (!link.conceptId) return (publication ? sameLesson : undefined) ?? (unchanged ? matches.find(c => !c.conceptId) : undefined) ?? link
    const prior = previous.concepts.find(c => c.id === link.conceptId && c.sources.some(s => s.lessonId === link.lessonId && s.pageId === link.pageId))
    if (!prior) return link
    const same = next.concepts.find(c => c.id === prior.id)
    if (publication && sameLesson && same && (names.get(same.id) === conceptName(book.subject,prior.name) ||
      same.definition === prior.definition && same.example === prior.example && same.foundation === prior.foundation)) {
      const exact = matches.find(c => c.lessonId === link.lessonId && c.conceptId === same.id)
      if (exact) return exact
    }
    if (!unchanged) return link
    const targets = matches.filter(c => c.conceptId && names.get(c.conceptId) === conceptName(book.subject, prior.name))
    if (targets.length > 1) {
      const exact = targets.filter(c => next.concepts.some(n => n.id === c.conceptId && n.name === prior.name && n.definition === prior.definition))
      if (exact.length === 1) return exact[0]!
    }
    return targets.length === 1 ? targets[0]! : link
  }
}
