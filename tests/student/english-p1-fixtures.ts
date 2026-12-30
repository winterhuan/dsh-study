import { SessionId } from '@deepseek-ai/dsh-session'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { VocabularyEntry, VocabularySource } from '../../src/student/vocabulary/schema.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'
import type { LessonAudio } from '../../src/student/knowledge/audio-schema.ts'

export const source: VocabularySource = { bookId: 'english', pageId: 'page', lessonId: 'lesson', indexSha256: 'a'.repeat(64), contentSha256: 'b'.repeat(64) }
export function entry(id: string, sources = [source]): VocabularyEntry {
  return { id, term: id, normalized: id, revision: 1, meaning: '', reading: '', note: '', sources, createdAt: 1, updatedAt: 1 }
}
export function evidence(id: string, overrides: Partial<LearningEvidence> = {}): LearningEvidence {
  return { id, at: 100, sessionId: SessionId('main'), title: 'Vocabulary', question: id, answer: 'answer', feedback: '', recording: false, source: 'conversation', outcome: 'correct', hint: 'independent', selection: { kind: 'vocabulary', bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256!, entryIds: [id] }, ...overrides }
}
export function recording(id: string): LessonAudio {
  return { id, bookId: source.bookId, lessonId: source.lessonId, pageIds: [source.pageId], title: id, description: '', filename: id + '.wav', path: id + '.wav', sha256: 'c'.repeat(64), mediaType: 'audio/wav', byteLength: 100, duration: 10, createdAt: 1 }
}
export function book(): KnowledgeBook {
  return {
    book: { format: 1, id: source.bookId, title: 'English 1A', subject: 'english', revision: 1 }, indexState: 'current',
    pages: [{ id: source.pageId, position: 1, status: 'confirmed', hasContent: true, sha256: 'c'.repeat(64), contentSha256: source.contentSha256, contentPath: 'page.md', assets: [] }],
    index: { format: 1, bookId: source.bookId, pages: [{ id: source.pageId, position: 1, sha256: 'c'.repeat(64), contentSha256: source.contentSha256, contentPath: 'page.md' }], lessons: [{ id: source.lessonId, title: 'Fruit', unit: 'Unit 1', pageIds: [source.pageId], supplemental: false }], concepts: [], review: { model: 'jev-fixture', at: '2026-12-28T00:00:00.000Z', minimumScore: 0.9, threshold: 0.7, candidateSha256: source.indexSha256!, requests: ['a'.repeat(64)] } },
  }
}
