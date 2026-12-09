import { expect, it } from 'vitest'
import { transcriptionSegments } from '../../src/student/knowledge/transcribe.ts'
import { parseSuggestions, linkCandidates } from '../../src/student/mistakes/suggestions.ts'
import type { LessonAudio } from '../../src/student/knowledge/audio-schema.ts'

const audio: LessonAudio = { id: 'audio', bookId: 'book', lessonId: 'lesson', pageIds: ['page'], title: 'Reading', description: '', filename: 'reading.wav', path: 'reading.wav', sha256: 'a'.repeat(64), mediaType: 'audio/wav', duration: 10, byteLength: 100, createdAt: 1 }
it('accepts real segment timing and rejects absent, overlapping or out-of-bounds timestamps', () => {
  expect(transcriptionSegments({ segments: [{ start: 0, end: 3.2, text: ' Hello. ' }, { start: 4, end: 9, text: 'Goodbye.' }] }, audio)).toMatchObject([{ start: 0, end: 3.2, text: 'Hello.' }, { start: 4, end: 9, text: 'Goodbye.' }])
  for (const value of [{ text: 'No timestamps' }, { segments: [{ start: 0, end: 11, text: 'Too long' }] }, { segments: [{ start: 0, end: 5, text: 'First' }, { start: 4, end: 8, text: 'Overlap' }] }]) expect(() => transcriptionSegments(value, audio)).toThrow()
})
it('requires distinct existing candidates and verbatim textbook evidence', () => {
  const candidates = [{ link: { bookId: 'book', pageId: 'page', contentSha256: 'a'.repeat(64), label: 'Addition' }, text: 'Make ten first. Then add the rest.' }]
  expect(parseSuggestions({ suggestions: [{ candidate: 0, quote: 'Make ten first.', reason: 'Addition strategy' }] }, candidates)).toEqual([{ link: candidates[0]!.link, quote: 'Make ten first.', reason: 'Addition strategy' }])
  expect(parseSuggestions({ suggestions: [] }, candidates)).toEqual([])
  for (const rows of [[{ candidate: 1, quote: 'Make ten first.', reason: 'x' }], [{ candidate: 0, quote: 'Invented evidence', reason: 'x' }], [0, 0].map(candidate => ({ candidate, quote: 'Make ten first.', reason: 'x' }))]) expect(() => parseSuggestions({ suggestions: rows }, candidates)).toThrow()
  expect(linkCandidates([], 'math', '27+8')).toEqual([])
})
