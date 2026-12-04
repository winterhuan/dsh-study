import { describe, expect, it } from 'vitest'
import { effectiveOpenmaicBase, normalizeOpenmaicBase, lessonHttpUrl } from '../../src/student/openmaic.ts'

describe('OpenMAIC base and lesson log', () => {
  it('keeps an http origin and rejects credentials, other schemes and queries', () => {
    expect(normalizeOpenmaicBase(' http://localhost:3000/ ')).toBe('http://localhost:3000')
    expect(normalizeOpenmaicBase('http://127.0.0.1:3000/openmaic/')).toBe('http://127.0.0.1:3000/openmaic')
    expect(normalizeOpenmaicBase('')).toBe('')
    expect(normalizeOpenmaicBase('javascript:alert(1)')).toBeUndefined()
    expect(normalizeOpenmaicBase('http://user:secret@localhost:3000')).toBeUndefined()
    expect(normalizeOpenmaicBase('http://localhost:3000/?token=secret')).toBeUndefined()
    expect(lessonHttpUrl('http://localhost:3000/classroom/room-1')).toBe('http://localhost:3000/classroom/room-1')
    expect(lessonHttpUrl('javascript:alert(1)')).toBeUndefined()
  })

  it('prefers a saved base, then the environment, then the official service', () => {
    expect(effectiveOpenmaicBase(undefined, undefined)).toBe('https://open.maic.chat')
    expect(effectiveOpenmaicBase('', 'http://10.0.0.8:3000')).toBe('http://10.0.0.8:3000')
    expect(effectiveOpenmaicBase('http://127.0.0.1:3000', 'http://10.0.0.8:3000')).toBe('http://127.0.0.1:3000')
    expect(effectiveOpenmaicBase('not a url', 'also bad')).toBe('https://open.maic.chat')
  })
})
