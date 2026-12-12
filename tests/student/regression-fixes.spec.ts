import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import { isStudentTaskSession } from '../../src/student/task-session.ts'
import { canonical } from '../../src/student/learning/shared.ts'
import { openmaicWidgetTool } from '../../src/widget.ts'
import { openmaicSlideTool } from '../../src/slide.ts'
import { openmaicSkillProvider } from '../../src/skill.ts'
import { buildWidgetDoc } from '../../src/client/shell.ts'
import { clearTtsCache, synthesizeCompanionSpeech } from '../../src/student/tts/service.ts'
import { transcriptionSegments } from '../../src/student/knowledge/transcribe.ts'
import { formalRecordPath, StudentRecordStore } from '../../src/student/records/store.ts'
import { OpenmaicFeedback } from '../../src/student/openmaic/feedback.ts'

it('recognizes textbook-order sessions as internal task sessions', () => {
  expect(isStudentTaskSession('textbook-order-12345678-1234-1234-1234-123456789abc')).toBe(true)
  expect(isStudentTaskSession('textbook-review-12345678-1234-1234-1234-123456789abc')).toBe(true)
  expect(isStudentTaskSession('ordinary-session')).toBe(false)
})

it('omits undefined object keys in canonical serialization', () => {
  expect(canonical({ b: 2, a: 1, opt: undefined })).toBe(canonical({ a: 1, b: 2 }))
  expect(canonical({ nested: { x: 1, y: undefined } })).toBe('{"nested":{"x":1}}')
})

it('rejects oversized widget and slide payloads and clamps invalid slide viewports', async () => {
  const widget = openmaicWidgetTool()
  const slide = openmaicSlideTool()
  const bigHtml = '<div>' + 'a'.repeat(520 * 1024) + '</div>'
  await expect(widget.execute({ html: bigHtml, title: 'Too big' }, {} as never)).rejects.toThrow('exceeds')

  const normalized = await slide.execute({
    slide: { elements: [{ type: 'text', content: 'Hi' }], viewportSize: -10, viewportRatio: 0 },
    title: 'Slide',
  }, {} as never) as { slide: { viewportSize: number; viewportRatio: number } }
  expect(normalized.slide.viewportSize).toBe(1280)
  expect(normalized.slide.viewportRatio).toBe(0.5625)

  const bigSlide = { elements: [{ type: 'text', content: 'x'.repeat(520 * 1024) }] }
  await expect(slide.execute({ slide: bigSlide, title: 'Too big' }, {} as never)).rejects.toThrow('exceeds')
})

it('enforces redirect:error and bounded response size on external TTS requests', async () => {
  clearTtsCache()
  const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    expect(init?.redirect).toBe('error')
    return new Response(new Uint8Array(5 * 1024 * 1024), {
      status: 200,
      headers: { 'content-type': 'audio/mpeg', 'content-length': String(5 * 1024 * 1024) },
    })
  })
  await expect(synthesizeCompanionSpeech({
    config: { mode: 'external', baseUrl: 'https://tts.example.test', apiKey: 'secret', model: 'tts-1', voice: 'alloy' },
    request: { text: 'Hello companion' },
    signal: new AbortController().signal,
    fetcher: fetcher as typeof fetch,
  })).rejects.toThrow('超过大小限制')
  expect(fetcher).toHaveBeenCalledOnce()
})

it('rejects unknown skills instead of falling back to openmaic-render', async () => {
  await expect(openmaicSkillProvider.get({ name: 'nonexistent-skill' } as never)).rejects.toThrow('Unknown OpenMAIC skill')
})

it('unconditionally injects widget CSP supporting code/WASM widgets while restricting origins', () => {
  const doc = buildWidgetDoc('<!doctype html><html><head></head><body><p>Hi</p></body></html>', 'ans-1', 'h-1')
  expect(doc).toContain('http-equiv="Content-Security-Policy"')
  expect(doc).toContain("'wasm-unsafe-eval'")
  expect(doc).toContain("object-src 'none'")
  expect(doc).toContain('"ans-1"')
  expect(doc).toContain('"h-1"')

  // Comment or lax CSP in widget HTML must never suppress our injected CSP meta.
  const bypassed = buildWidgetDoc('<!doctype html><html><head><!-- http-equiv="Content-Security-Policy" --></head><body></body></html>', 'a')
  expect(bypassed).toContain("object-src 'none'")
})

it('assigns boundary Whisper words uniquely and smooths minor word overlaps without dropping words', () => {
  const audio = { id: 'a1', title: 'Read', filename: 'a.wav', mediaType: 'audio/wav' as const, duration: 5, sha256: 'a'.repeat(64) }
  const segments = transcriptionSegments({
    segments: [
      { start: 0, end: 2.0, text: 'Hello world' },
      { start: 2.0, end: 4.0, text: 'Good day' },
    ],
    words: [
      { start: 0.1, end: 1.05, word: 'Hello' },
      { start: 1.0, end: 1.98, word: 'world' },
      { start: 1.99, end: 2.6, word: 'Good' },
      { start: 2.7, end: 3.5, word: 'day' },
    ],
  }, audio)
  expect(segments[0]!.words?.map(w => w.text)).toEqual(['Hello', 'world'])
  expect(segments[1]!.words?.map(w => w.text)).toEqual(['Good', 'day'])
  expect(segments[0]!.words![1]!.start).toBeGreaterThanOrEqual(segments[0]!.words![0]!.end)
})

it('routes Jev review ledger into protected SQLite and clears course images after ready', async () => {
  expect(formalRecordPath('.study/textbooks/.review/ledger.json')).toBe(true)
  const root = await mkdtemp(join(tmpdir(), 'study-ledger-'))
  const store = new StudentRecordStore(join(root, 'records.sqlite'), root)
  onTestFinished(async () => { store.close(); await rm(root, { recursive: true, force: true }) })
  store.commit([{ path: '.study/textbooks/.review/ledger.json', body: JSON.stringify({ spent: 0.12, requests: {} }), expected: null }])
  expect(JSON.parse(store.read('.study/textbooks/.review/ledger.json')!.body)).toEqual({ spent: 0.12, requests: {} })

  store.admitInteractive('course-1', { id: 'course-1', learnerId: 'l1', termId: 't1' }, 'md', { status: 'planned' }, [{ filename: 'p1.webp', data: 'AAAA' }])
  expect(JSON.parse(String(store.interactive('course-1')?.images))).toHaveLength(1)
  store.clearInteractiveImages('course-1')
  expect(JSON.parse(String(store.interactive('course-1')?.images))).toEqual([])
})

it('reauthorizes every OpenmaicFeedback.content() call even on cache hits', async () => {
  let authed = true
  let docFetches = 0
  const connection = {
    baseUrl: 'https://maic.example.test',
    operationTimeoutMs: 5000,
    identity: vi.fn(async () => {
      if (!authed) throw new Error('login-required')
      return { baseUrl: 'https://maic.example.test', learnerKey: 'user:1', accountId: '1', expiresAt: Date.now() + 999999 }
    }),
    request: vi.fn(async (path: string) => {
      if (path.includes('/manifest')) return { rev: 1, scenes: [{ id: 's1', rev: 1, order: 0 }] }
      return {}
    }),
    read: vi.fn(async (path: string) => {
      if (path === '/api/persistence/learner-key') return { learnerKey: 'user:1' }
      docFetches += 1
      return { dslVersion: '0.3.0', stage: { id: 'room-1' }, scenes: [{ id: 's1', stageId: 'room-1', type: 'slide', content: {} }] }
    }),
  }
  const feedback = new OpenmaicFeedback(connection as never, { load: async () => undefined, claim: async (_k, v) => v }, async () => true)
  const owner = { learnerId: 'l1', termId: 't1', blockId: 'b1', classroomId: 'room-1', learnerKey: 'user:1', base: 'https://maic.example.test' }
  const first = await feedback.content(owner, new AbortController().signal)
  const second = await feedback.content(owner, new AbortController().signal)
  expect(second.contentHash).toBe(first.contentHash)
  expect(docFetches).toBe(1)
  expect(connection.identity).toHaveBeenCalledTimes(2)
  // Revoked credentials must fail even within the 30s cache window.
  authed = false
  await expect(feedback.content(owner, new AbortController().signal)).rejects.toThrow('login-required')
})
