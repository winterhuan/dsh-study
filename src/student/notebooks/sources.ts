import type { KnowledgeBook } from '../knowledge/schema.ts'

type Subject = 'english' | 'chinese' | 'math'
interface Source {
  bookId: string
  lessonId: string
  pageId: string
  indexSha256?: string | undefined
  contentSha256: string
  sentence?: string | undefined
  excerpt?: string | undefined
}

/** Resolve a retained source against today's catalog. Older entries may omit the index digest. */
export function currentSource<T extends Source>(books: readonly KnowledgeBook[] | undefined, subject: Subject, source: T) {
  const book = books?.find(item => item.book.id === source.bookId)
  if (!book?.index || book.indexState !== 'current' || book.book.enabled === false || book.book.subject !== subject) return
  const indexSha256 = book.index.review.candidateSha256
  if (source.indexSha256 && source.indexSha256 !== indexSha256) return
  const lesson = book.index.lessons.find(item => item.id === source.lessonId && item.pageIds.includes(source.pageId))
  const page = book.pages.find(item => item.id === source.pageId)
  if (!lesson || !page?.hasContent || page.status !== 'confirmed' || !page.contentSha256 || page.contentSha256 !== source.contentSha256) return
  return { book, lesson, page, source: { ...source, indexSha256 } }
}

/** Prefer a current excerpt in the selected lesson, keeping its own page attribution. */
export function lessonSource<T extends Source>(books: readonly KnowledgeBook[], subject: Subject, sources: readonly T[],
  selection: { bookId: string; lessonId: string; indexSha256?: string | undefined }) {
  const matches = sources.flatMap(source => {
    if (source.bookId !== selection.bookId || source.lessonId !== selection.lessonId) return []
    const resolved = currentSource(books, subject, source)
    return resolved && (!selection.indexSha256 || resolved.source.indexSha256 === selection.indexSha256) ? [resolved.source] : []
  })
  return matches.find(item => item.sentence || item.excerpt) ?? matches[0]
}
