// @vitest-environment jsdom
import type { ComponentProps } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ExplainerCard } from '../src/client/ExplainerCard.tsx'
import { EXPLAINER_ISLAND_TYPE, validateExplainerDocument } from '../src/explainer-meta.ts'
import { TeachingAids } from '../src/student/client/teaching-aids.tsx'
import { zh } from '../src/student/client/locales.ts'

const t = (key: keyof typeof zh) => zh[key]
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const DEMO_HTML = `<!doctype html>
<html lang="zh-CN">
<body>
<script type="${EXPLAINER_ISLAND_TYPE}">
{
  "slides": [
    {
      "sceneId": "s1",
      "label": "看图观察",
      "fragments": [1.5, 4.0],
      "fragmentNarrations": ["第一步：先看底和高。", "第二步：沿着高剪开。"],
      "hotspots": [
        { "id": "h1", "label": "为什么沿高剪？", "target": "why", "region": { "x": 60, "y": 75, "w": 32, "h": 15 } }
      ]
    },
    {
      "sceneId": "s2",
      "label": "发现公式",
      "narration": "拼成长方形后，长等于底，宽等于高。"
    }
  ],
  "slideSequences": [
    {
      "id": "why",
      "label": "高与直角",
      "slides": [
        { "sceneId": "b1", "label": "直角拼合", "narration": "沿高剪出直角才能拼成长方形。" }
      ]
    }
  ]
}
</script>
<div data-width="1280" data-height="720">
  <section data-composition-id="s1" data-start="0" data-duration="5" data-label="看图观察"></section>
  <section data-composition-id="s2" data-start="5" data-duration="4" data-label="发现公式"></section>
  <section data-composition-id="b1" data-start="20" data-duration="4" data-label="直角拼合"></section>
</div>
</body>
</html>`

const validated = validateExplainerDocument(DEMO_HTML)
const explainerBlock = {
  kind: 'tool-result' as const,
  callId: 'exp-1',
  name: 'study_explainer',
  call: { name: 'study_explainer' },
  isError: false,
  subCalls: [],
  content: [],
  meta: {
    kind: 'study-explainer',
    title: '平行四边形面积 · 剪拼推导',
    html: validated.html,
    width: validated.width,
    height: validated.height,
    duration: validated.duration,
    scenes: validated.scenes,
    manifest: validated.manifest,
  },
}

it('steps across fragments, switches into hotspot branches, returns to main, and triggers Student TTS', async () => {
  const synthesizeSpeech = vi.fn(async () => ({ mode: 'browser' as const }))
  vi.stubGlobal('speechSynthesis', { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] })
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    lang = ''
    rate = 1
    voice = null
    onend: (() => void) | null = null
    onerror: (() => void) | null = null
    constructor(public text: string) {}
  })

  render(<ExplainerCard callId="exp-1" block={explainerBlock as never} t={t} synthesizeSpeech={synthesizeSpeech} />)

  const frame = screen.getByTitle('平行四边形面积 · 剪拼推导') as HTMLIFrameElement
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.getAttribute('srcdoc')).toContain('dsh-study-explainer:seek')
  expect(screen.getByText('第一步：先看底和高。')).toBeTruthy()
  expect(screen.getByText(/第 1 \/ 3 步/)).toBeTruthy()

  // Step forward to fragment 2
  fireEvent.click(screen.getByRole('button', { name: zh.explainerNextStep }))
  expect(screen.getByText('第二步：沿着高剪开。')).toBeTruthy()
  expect(screen.getByText(/第 2 \/ 3 步/)).toBeTruthy()
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenCalledWith(expect.objectContaining({ text: '第二步：沿着高剪开。' }), expect.any(AbortSignal)))

  // Enter hotspot branch
  fireEvent.click(screen.getByRole('button', { name: '为什么沿高剪？' }))
  expect(screen.getByText('沿高剪出直角才能拼成长方形。')).toBeTruthy()
  expect(screen.getByText(/深入分支: 高与直角/)).toBeTruthy()

  // Return to exact main-line step (step 2)
  fireEvent.click(screen.getByRole('button', { name: zh.explainerBackMain }))
  expect(screen.getByText('第二步：沿着高剪开。')).toBeTruthy()
  expect(screen.getByText(/第 2 \/ 3 步/)).toBeTruthy()

  // Step forward to slide 2
  fireEvent.click(screen.getByRole('button', { name: zh.explainerNextStep }))
  expect(screen.getByText('拼成长方形后，长等于底，宽等于高。')).toBeTruthy()
  expect(screen.getByText(/第 3 \/ 3 步/)).toBeTruthy()

  // Expand modal and close
  fireEvent.click(screen.getByRole('button', { name: zh.openmaicExpand }))
  expect(within(screen.getByRole('dialog')).getByTitle('平行四边形面积 · 剪拼推导')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: zh.openmaicClose }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('mounts inside Student TeachingAids with collapsed answer box and forwards checkpoint answers', async () => {
  const submit = vi.fn(async () => {})
  const snapshot = {
    locations: { getTurn: () => ['exp-node'] },
    nodes: new Map([['exp-node', { kind: 'tool-call', data: { root: explainerBlock } }]]),
  }
  const props = {
    turn: { turn: 1 },
    sessionId: 'student-session',
    useSessions: () => 'student',
    useChat: () => snapshot,
    t,
    submit,
  } as unknown as ComponentProps<typeof TeachingAids>

  render(<TeachingAids {...props} />)
  const frame = await screen.findByTitle('平行四边形面积 · 剪拼推导') as HTMLIFrameElement
  expect(screen.queryByLabelText(zh.tutoringAnswer)).toBeNull()

  fireEvent(window, new MessageEvent('message', {
    data: { type: 'dsh-openmaic:answer', token: 'exp-1', question: '这个平行四边形面积是多少？', answer: '24 平方米' },
    source: frame.contentWindow!,
  }))
  expect(await screen.findByDisplayValue('24 平方米')).toBeTruthy()
})

it('exports local MP4 video via host callback and displays saved path and preview', async () => {
  const createUrl = vi.fn(() => 'blob:mock-mp4-url')
  const revokeUrl = vi.fn()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl }))
  const exportMp4 = vi.fn(async () => ({
    filename: 'demo.mp4',
    mediaType: 'video/mp4' as const,
    bytes: 40960,
    durationSec: 12.5,
    width: 1280,
    height: 720,
    fps: 24,
    hasAudio: true,
    savedPath: '.study/videos/demo.mp4',
    data: btoa('fake-mp4-bytes'),
  }))

  render(<ExplainerCard callId="exp-1" block={explainerBlock as never} t={t} exportMp4={exportMp4} />)
  fireEvent.click(screen.getByRole('button', { name: zh.explainerExportMp4 }))
  await waitFor(() => expect(exportMp4).toHaveBeenCalledWith(expect.objectContaining({ title: '平行四边形面积 · 剪拼推导', includeAudio: true, saveToWorkspace: true }), expect.any(AbortSignal)))
  expect(await screen.findByText(/MP4 已生成（12\.5 秒 · 40 KB） · \.study\/videos\/demo\.mp4/)).toBeTruthy()
})
