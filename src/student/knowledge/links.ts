/** Textbook association choices use the content digests from the validated catalog. */
import type { KnowledgeBook } from './schema.ts'
import type { MistakeLink } from '../mistakes/schema.ts'

/** Build page, lesson and concept choices without re-reading source files.
 * @param books - Catalog with current content digests; unpublished indices supply page choices only.
 * @returns Association choices in textbook and source-page order.
 */
export function knowledgeLinks(books: KnowledgeBook[]): MistakeLink[] {
  const result: MistakeLink[] = []
  for (const book of books) for (const page of book.pages) {
    if (page.status !== 'confirmed' || !page.hasContent || !page.contentSha256) continue
    const base = { bookId: book.book.id, pageId: page.id, contentSha256: page.contentSha256 }
    const label = `${book.book.title} · ${page.printedPage || page.position}`
    result.push({ ...base, label })
    if (book.indexState !== 'current' || !book.index) continue
    const index = book.index, lesson = index.lessons.find(item => item.pageIds.includes(page.id))
    if (!lesson) continue
    const entry = { ...base, indexSha256: index.review.candidateSha256, lessonId: lesson.id }
    result.push({ ...entry, label: `${label} · ${lesson.title}`.slice(0, 300) })
    for (const concept of index.concepts.filter(item => item.sources.some(source => source.pageId === page.id && source.lessonId === lesson.id))) result.push({ ...entry, conceptId: concept.id, label: `${label} · ${lesson.title} · ${concept.name}`.slice(0, 300) })
  }
  return result
}
