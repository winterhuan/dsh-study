import type { KnowledgeBook } from '../knowledge/schema.ts'
import { currentSource } from '../notebooks/sources.ts'
import type { ExamConcept } from './schema.ts'

/** List exact concept and page pairs available for a new or edited question. */
export function conceptOptions(book: KnowledgeBook, subject: string): ExamConcept[] {
  if (!book.index || book.indexState !== 'current' || book.book.enabled === false || book.book.subject !== subject) return []
  const { lessons, concepts, review } = book.index
  return concepts.flatMap(concept => concept.sources.flatMap(source => {
    const lesson = lessons.find(item => item.id === source.lessonId && item.pageIds.includes(source.pageId))
    const page = book.pages.find(item => item.id === source.pageId)
    if (!lesson || lesson.supplemental || !page?.hasContent || page.status !== 'confirmed' || !page.contentSha256) return []
    return [{ bookId: book.book.id, indexSha256: review.candidateSha256, conceptId: concept.id, conceptTitle: concept.name,
      lessonId: lesson.id, pageId: page.id, contentSha256: page.contentSha256 }]
  }))
}

/** Compare the sealed attribution fields, including the exact source page. */
export function sameConcept(a: ExamConcept, b: ExamConcept) {
  return a.bookId === b.bookId && a.indexSha256 === b.indexSha256 && a.lessonId === b.lessonId &&
    a.pageId === b.pageId && a.contentSha256 === b.contentSha256 && a.conceptId === b.conceptId && a.conceptTitle === b.conceptTitle
}

type Entry = { id: string; sources: Parameters<typeof currentSource>[2][] }

/** Find only concepts backed by this entry's current pages, preferring the selected lesson. */
export function entryConcepts(book: KnowledgeBook, subject: 'chinese' | 'english', entry: Entry, preferredLesson: string) {
  const options = conceptOptions(book, subject)
  return entry.sources.flatMap(source => {
    if (!currentSource([book], subject, source)) return []
    return options.filter(option => option.lessonId === source.lessonId && option.pageId === source.pageId)
  }).sort((a, b) => Number(b.lessonId === preferredLesson) - Number(a.lessonId === preferredLesson))
}

/** Resolve only text from the same page revision as the question's knowledge point. */
export function dictationSentence(entry: Entry, concept: ExamConcept) {
  return entry.sources.find(source => source.bookId === concept.bookId && source.lessonId === concept.lessonId &&
    source.pageId === concept.pageId && source.contentSha256 === concept.contentSha256 &&
    (!source.indexSha256 || source.indexSha256 === concept.indexSha256) && source.sentence)?.sentence
}
