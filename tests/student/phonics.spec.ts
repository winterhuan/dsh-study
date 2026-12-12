import { expect, it } from 'vitest'
import { hasEnglishPhonics, splitWordPhonics, splitEnglishPhonics } from '../../src/student/vocabulary/phonics.ts'

it.each(['sh', 'ch', 'th', 'wh', 'ph', 'ck', 'ng', 'qu'])('recognizes the consonant digraph %s', text => {
  expect(splitEnglishPhonics(text)).toEqual([{ text, kind: 'digraph' }])
})
it.each(['igh', 'ee', 'ea', 'oo', 'ai', 'ay', 'oa', 'ow', 'ou', 'oi', 'oy', 'ie', 'ue', 'ui', 'au', 'aw'])('recognizes the vowel team %s', text => {
  expect(splitEnglishPhonics(text)).toEqual([{ text, kind: 'vowel-team' }])
})
it.each(['ar', 'er', 'ir', 'or', 'ur'])('recognizes the r-controlled vowel %s', text => {
  expect(splitEnglishPhonics(text)).toEqual([{ text, kind: 'r-controlled' }])
})
it('prefers the longest pattern and preserves capital letters', () => {
  expect(splitEnglishPhonics('SHIghT')).toEqual([{ text: 'SH', kind: 'digraph' }, { text: 'Igh', kind: 'vowel-team' }, { text: 'T', kind: 'consonant' }])
})
it.each(['cake', 'bike', 'HOME', 'cute', 'these'])('marks both the vowel and final magic e in %s', word => {
  const chunks = splitEnglishPhonics(word)
  expect(chunks.filter(row => row.kind === 'magic-e').map(row => row.text)).toEqual([word.at(-3), word.at(-1)])
  expect(chunks.map(row => row.text).join('')).toBe(word)
})
it.each(['the', 'are', 'one'])('does not mark %s as magic e', word => {
  expect(splitEnglishPhonics(word).some(row => row.kind === 'magic-e')).toBe(false)
})
it.each(['', '中文🙂', "Big SHip, blue-bird's cake!", 'a\r\nb\tC', 'a\u0000𐐀éİſK', 'the are one'])('round trips arbitrary text %j', input => {
  expect(splitEnglishPhonics(input).map(row => row.text).join('')).toBe(input)
})
it('keeps punctuation and non-English characters separate from letters', () => {
  expect(splitEnglishPhonics('a-中 b')).toEqual([{ text: 'a', kind: 'vowel' }, { text: '-中 ', kind: 'other' }, { text: 'b', kind: 'consonant' }])
  expect(hasEnglishPhonics('中文')).toBe(false)
  expect(hasEnglishPhonics('')).toBe(false)
  expect(hasEnglishPhonics('中B')).toBe(true)
})

it.each(['igh', 'tch', 'sh', 'ch', 'th', 'wh', 'ph', 'ck', 'ng', 'qu', 'ee', 'ea', 'oo', 'ai', 'ay', 'oa', 'ow', 'ou', 'oi', 'oy', 'ar', 'er', 'ir', 'or', 'ur'])('splits the P2 letter pattern %s', text => {
  expect(splitWordPhonics(text)).toEqual([{ text, kind: 'digraph' }])
})
it('classifies individual letters and round trips the original spelling', () => {
  expect(splitWordPhonics('Cat')).toEqual([{ text: 'C', kind: 'consonant' }, { text: 'a', kind: 'vowel' }, { text: 't', kind: 'consonant' }])
  expect(splitWordPhonics('WATCH')).toEqual([{ text: 'W', kind: 'consonant' }, { text: 'A', kind: 'vowel' }, { text: 'TCH', kind: 'digraph' }])
})
it.each(['hello world', '中B', 'café', 'word!', "it's", 'a'.repeat(41)])('leaves unsupported vocabulary unhighlighted: %s', term => {
  expect(splitWordPhonics(term)).toEqual([{ text: term, kind: 'other' }])
  expect(splitWordPhonics(term).map(chunk => chunk.text).join('')).toBe(term)
})
