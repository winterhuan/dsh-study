import { expect, it } from 'vitest'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { ChineseWordEntry } from '../../src/student/chinese-wordbook/schema.ts'
import { buildChineseDictationDraft } from '../../src/student/exams/chinese-dictation.ts'
import { conceptOptions, dictationSentence, entryConcepts } from '../../src/student/exams/dictation-sources.ts'

const indexSha256 = 'a'.repeat(64)
const firstContentSha256 = 'b'.repeat(64)
const secondContentSha256 = 'c'.repeat(64)

const book: KnowledgeBook = {
  book: { format: 1, id: 'chinese-book', title: 'Chinese reader', subject: 'chinese', expectedPages: 2, revision: 1, enabled: true },
  pages: [
    { id: 'page-1', position: 1, printedPage: '1', status: 'confirmed', revision: 1, hasContent: true, contentSha256: firstContentSha256 },
    { id: 'page-2', position: 2, printedPage: '2', status: 'confirmed', revision: 1, hasContent: true, contentSha256: secondContentSha256 },
  ],
  indexState: 'current',
  index: {
    format: 1,
    bookId: 'chinese-book',
    pages: [
      { id: 'page-1', sha256: 'd'.repeat(64), contentSha256: firstContentSha256, contentPath: 'page-1.md', position: 1 },
      { id: 'page-2', sha256: 'e'.repeat(64), contentSha256: secondContentSha256, contentPath: 'page-2.md', position: 2 },
    ],
    lessons: [
      { id: 'lesson-1', unit: 'Unit 1', title: 'First lesson', pageIds: ['page-1'], supplemental: false },
      { id: 'lesson-2', unit: 'Unit 2', title: 'Second lesson', pageIds: ['page-2'], supplemental: false },
    ],
    concepts: [
      { id: 'concept-1', name: 'Shared word', definition: 'Meaning', example: 'Example', foundation: 'Foundation', sources: [{ lessonId: 'lesson-1', pageId: 'page-1' }], related: [] },
      { id: 'concept-2', name: 'Shared word', definition: 'Meaning', example: 'Example', foundation: 'Foundation', sources: [{ lessonId: 'lesson-2', pageId: 'page-2' }], related: [] },
    ],
    review: { model: 'jev-test', candidateSha256: indexSha256, at: '2026-01-01T00:00:00Z', requests: [indexSha256], minimumScore: 0.8, threshold: 0.8 },
  },
}

const entry: ChineseWordEntry = {
  id: 'shared-word', revision: 1, term: '春风', normalized: '春风', category: 'word', pinyin: 'chun feng', meaning: '', note: '',
  sources: [
    { bookId: 'chinese-book', lessonId: 'lesson-1', pageId: 'page-1', indexSha256, contentSha256: firstContentSha256, sentence: 'First page: 春风拂面。' },
    { bookId: 'chinese-book', lessonId: 'lesson-2', pageId: 'page-2', indexSha256, contentSha256: secondContentSha256, sentence: 'Second page: 春风吹绿江南岸。' },
  ],
  createdAt: 1, updatedAt: 1,
}

it('binds a cross-lesson wordbook question to the selected lesson page and sentence', () => {
  const options = conceptOptions(book, 'chinese')
  const selectedConcept = entryConcepts(book, 'chinese', entry, 'lesson-2')[0]!
  const defaultConcept = options.find(option => option.lessonId === 'lesson-1')!

  expect(selectedConcept).toMatchObject({ lessonId: 'lesson-2', pageId: 'page-2', contentSha256: secondContentSha256 })
  expect(dictationSentence(entry, selectedConcept)).toBe('Second page: 春风吹绿江南岸。')

  const version = buildChineseDictationDraft({
    requestId: 'request-1', paperId: 'paper-1', title: 'Second lesson dictation', bookId: 'chinese-book', lessonId: 'lesson-2', indexSha256,
    source: 'wordbook', style: 'pinyin-tianzi', firstMode: 'paper', includeAudioPrompt: false, maskMode: 'clue', entryIds: [entry.id], pointsPerQuestion: 10,
  }, { scopeTitle: 'Second lesson', concept: defaultConcept, entryConcepts: new Map([[entry.id, selectedConcept]]) }, { entries: [entry] })

  expect(version.questions[0]?.concepts[0]).toEqual(selectedConcept)
  expect(version.questions[0]?.chineseSheet?.cue).toContain('Second page')
})
