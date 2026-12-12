import { expect, it } from 'vitest'
import { alignSegmentsWithReference, extractReferenceSentences } from '../../src/student/knowledge/align-transcript.ts'

it('extracts clean English sentences, removes markup, images, Chinese and page numbers, and deduplicates', () => {
  expect(extractReferenceSentences('# **Hello world!**\n![Picture](image.png)\n这是一段中文。\n12\nPage 13\n印刷页码：14\n<div>Look at the [elephant](page.md).</div>\nHello world!\nGood morning. How are you?')).toEqual(['Hello world!', 'Look at the elephant.', 'Good morning.', 'How are you?'])
})
it('repairs high-confidence text without changing any timestamps or mutating input, and clears stale words', () => {
  const segments = [{ id: 's1', start: 1.237, end: 5.891, text: 'look at elephant', note: 'ASR', words: [{ text: 'look', start: 1.237, end: 2 }] }]
  const result = alignSegmentsWithReference(segments, 'Look at the elephant.')
  expect(result[0]).toEqual({ id: 's1', start: 1.237, end: 5.891, text: 'Look at the elephant.', note: '已对照课文参考句预填，请听原音核对' })
  expect(segments[0]!.words).toHaveLength(1)
  expect(segments[0]!.text).toBe('look at elephant')
})
it('retains low-confidence segments and notes exactly, including incidental one-word overlaps', () => {
  const segments = [{ id: 's1', start: 0, end: 1, text: 'My mother is cooking.', note: 'keep' }, { id: 's2', start: 2, end: 3, text: 'elephant', note: 'keep too' }]
  const result = alignSegmentsWithReference(segments, 'Look at the elephant.')
  expect(result).toEqual(segments)
  expect(result[0]).toBe(segments[0])
})
it('allows exact single-word matches and retains valid word timing for unchanged text', () => {
  const segments = [{ id: 's1', start: 0, end: 1, text: 'Elephant.', words: [{ text: 'Elephant.', start: 0, end: 1 }] }]
  expect(alignSegmentsWithReference(segments, 'Elephant.')[0]?.words).toEqual(segments[0]!.words)
  expect(alignSegmentsWithReference([{ ...segments[0]!, text: 'elephant' }], 'Elephant.')[0]?.words).toBeUndefined()
})

it('strips bilingual glosses and preserves the first reference sentence', () => {
  const reference = '| apple | 苹果 |\nbanana (香蕉)\nApple.\nBanana.\nHello（你好） world！\nGood (早上 good) morning.\nApple!'
  expect(extractReferenceSentences(reference)).toEqual(['apple', 'banana', 'Hello world', 'Good morning.'])
  const result = alignSegmentsWithReference([{ id: 'a', start: 0, end: 1, text: 'Apple.' }, { id: 'b', start: 1, end: 2, text: 'Banana.' }], reference)
  expect(result.map(row => row.text)).toEqual(['apple', 'banana'])
  expect(result.some(row => /[\p{Script=Han}（）]/u.test(row.text))).toBe(false)
})
