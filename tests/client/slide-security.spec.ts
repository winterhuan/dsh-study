// @vitest-environment jsdom
import type { Slide } from '@openmaic/dsl'
import { expect, it } from 'vitest'
import { sanitizeSlideForRendering } from '../../src/client/slide-security.ts'

const activeHtml = '<p style="color:#123456;font-size:18px;position:fixed;z-index:9999">Safe formatting</p><img src="https://tracker.invalid/pixel" onerror="alert(1)"><script>alert(1)</script><style>body{position:fixed;z-index:9999}</style><a href="javascript:alert(1)">link</a>'

it('sanitizes every slide HTML field rendered with innerHTML without mutating persisted data', () => {
  const slide: Slide = {
    id: 's1',
    viewportSize: 1280,
    viewportRatio: 0.5625,
    theme: { backgroundColor: '#fff', themeColors: [], fontColor: '#000', fontName: 'Arial' },
    elements: [
      { id: 'text', type: 'text', left: 0, top: 0, width: 100, height: 40, rotate: 0, content: activeHtml, defaultFontName: 'Arial', defaultColor: '#000' },
      { id: 'shape', type: 'shape', left: 0, top: 40, width: 100, height: 40, rotate: 0, viewBox: [100, 40], path: '', fixedRatio: false, fill: '#fff', text: { content: activeHtml, defaultFontName: 'Arial', defaultColor: '#000', align: 'center' } },
      { id: 'table', type: 'table', left: 0, top: 80, width: 100, height: 40, rotate: 0, outline: {}, colWidths: [1], cellMinHeight: 40, data: [[{ id: 'cell', colspan: 1, rowspan: 1, text: activeHtml }]] },
      { id: 'latex', type: 'latex', left: 0, top: 120, width: 100, height: 40, rotate: 0, latex: '', html: activeHtml },
    ],
  }

  const safe = sanitizeSlideForRendering(slide)
  const content = [
    safe.elements[0]!.type === 'text' ? safe.elements[0].content : '',
    safe.elements[1]!.type === 'shape' ? safe.elements[1].text?.content : '',
    safe.elements[2]!.type === 'table' ? safe.elements[2].data[0]![0]!.text : '',
    safe.elements[3]!.type === 'latex' ? safe.elements[3].html ?? '' : '',
  ]

  for (const value of content) {
    expect(value).toContain('Safe formatting')
    expect(value).toMatch(/style="[^"]*color:[^"]*font-size:/iu)
    expect(value).not.toMatch(/<script|<style|onerror|javascript:|tracker\.invalid|position:|z-index:/iu)
  }
  expect(slide.elements[0]).toMatchObject({ content: activeHtml })
})

it('preserves local media while dropping external slide resource URLs', () => {
  const slide: Slide = {
    id: 'media',
    viewportSize: 1280,
    viewportRatio: 0.5625,
    theme: { backgroundColor: '#fff', themeColors: [], fontColor: '#000', fontName: 'Arial' },
    background: { type: 'image', image: { src: 'https://tracker.invalid/background.png', size: 'cover' } },
    elements: [
      { id: 'remote-image', type: 'image', left: 0, top: 0, width: 100, height: 100, rotate: 0, fixedRatio: true, src: 'https://tracker.invalid/image.png' },
      { id: 'local-image', type: 'image', left: 0, top: 0, width: 100, height: 100, rotate: 0, fixedRatio: true, src: 'blob:https://dsh.invalid/local-image' },
      { id: 'remote-video', type: 'video', left: 0, top: 0, width: 100, height: 100, rotate: 0, autoplay: false, src: 'https://tracker.invalid/video.mp4', poster: 'https://tracker.invalid/poster.png' },
      { id: 'remote-audio', type: 'audio', left: 0, top: 0, width: 100, height: 100, rotate: 0, fixedRatio: true, color: '#000', loop: false, autoplay: false, src: 'https://tracker.invalid/audio.mp3' },
    ],
  }

  const safe = sanitizeSlideForRendering(slide)

  expect(safe.background?.type === 'image' && safe.background.image?.src).toBe('')
  expect(safe.elements[0]).toMatchObject({ type: 'image', src: '' })
  expect(safe.elements[1]).toMatchObject({ type: 'image', src: 'blob:https://dsh.invalid/local-image' })
  expect(safe.elements[2]?.type).toBe('video')
  if (safe.elements[2]?.type === 'video') {
    expect('src' in safe.elements[2]).toBe(false)
    expect('poster' in safe.elements[2]).toBe(false)
  }
  expect(safe.elements[3]).toMatchObject({ type: 'audio', src: '' })
})

it('strips external shape patterns and CSS url() breakout payloads in slide backgrounds', () => {
  const slide: Slide = {
    id: 'css-and-pattern',
    viewportSize: 1280,
    viewportRatio: 0.5625,
    theme: { backgroundColor: '#fff', themeColors: [], fontColor: '#000', fontName: 'Arial' },
    background: {
      type: 'image',
      image: { src: 'blob:https://dsh.invalid/ok) url(https://tracker.invalid/leak', size: 'cover' },
    },
    elements: [
      { id: 'remote-pattern', type: 'shape', left: 0, top: 0, width: 100, height: 100, rotate: 0, viewBox: [100, 100], path: '', fixedRatio: false, fill: '#fff', pattern: 'https://tracker.invalid/pattern.png' },
      { id: 'local-pattern', type: 'shape', left: 0, top: 100, width: 100, height: 100, rotate: 0, viewBox: [100, 100], path: '', fixedRatio: false, fill: '#fff', pattern: 'data:image/png;base64,iVBORw0KGgo=' },
      { id: 'injected-data', type: 'image', left: 0, top: 200, width: 100, height: 100, rotate: 0, fixedRatio: true, src: 'data:image/png;base64,AAAA) url(https://tracker.invalid/x' },
    ],
  }

  const safe = sanitizeSlideForRendering(slide)

  expect(safe.background?.type === 'image' && safe.background.image?.src).toBe('')
  expect(safe.elements[0]?.type === 'shape' && 'pattern' in safe.elements[0]).toBe(false)
  expect(safe.elements[1]?.type === 'shape' && safe.elements[1].pattern).toBe('data:image/png;base64,iVBORw0KGgo=')
  expect(safe.elements[2]).toMatchObject({ type: 'image', src: '' })

  const gradientSlide: Slide = {
    ...slide,
    id: 'gradient-injection',
    background: {
      type: 'gradient',
      gradient: {
        type: 'linear',
        rotate: 90,
        colors: [
          { pos: 0, color: 'red 0%), url(https://tracker.invalid/leak), linear-gradient(red' },
          { pos: 100, color: '#fff' },
        ],
      },
    },
    elements: [],
  }
  const safeGradient = sanitizeSlideForRendering(gradientSlide)
  expect(safeGradient.background).toEqual({ type: 'solid', color: '#fff' })
})
