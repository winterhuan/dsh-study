import { expect, it, vi } from 'vitest'
import { isStudentTaskSession } from '../../src/student/task-session.ts'
import { canonical } from '../../src/student/learning/shared.ts'
import { openmaicWidgetTool } from '../../src/widget.ts'
import { openmaicSlideTool } from '../../src/slide.ts'
import { clearTtsCache, synthesizeCompanionSpeech } from '../../src/student/tts/service.ts'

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
