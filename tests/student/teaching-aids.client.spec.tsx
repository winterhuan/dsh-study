// @vitest-environment jsdom
import type { ComponentProps } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TeachingAids } from '../../src/student/client/teaching-aids.tsx'
import { TeachingAidToolView } from '../../src/client/TeachingAid.tsx'
import { en } from '../../src/student/client/locales.ts'

const t = (key: keyof typeof en) => en[key]
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const aid = { kind: 'tool-result', callId: 'original-widget', name: 'openmaic_widget', call: { name: 'openmaic_widget' }, isError: false, subCalls: [], content: [], meta: { kind: 'openmaic-widget', title: 'Explore snow', widgetType: 'simulation', html: '<button>Try it</button>' } }
const snapshot = { locations: { getTurn: () => ['original-node'] }, nodes: new Map([['original-node', { kind: 'tool-call', data: { root: { kind: 'tool-result', callId: 'parent', name: 'delegate', call: { name: 'delegate' }, isError: false, subCalls: [aid] } } }]]) }
const props = { turn: { turn: 1 }, sessionId: 'student-session', useSessions: () => 'student', useChat: () => snapshot, t } as ComponentProps<typeof TeachingAids>
const toolProps = { sessionId: 'student-session', useSessions: () => 'student', toolName: 'openmaic_widget', callId: aid.callId, phase: 'result', block: aid, t } as ComponentProps<typeof TeachingAidToolView>

it('shows a single sandboxed teaching aid beneath the reply and retains it across rerenders', () => {
  const view = render(<><TeachingAidToolView {...toolProps} /><TeachingAids {...props} /></>)
  const section = screen.getByRole('region', { name: en.teachingAids })
  const frame = within(section).getByTitle('Explore snow')
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(view.container.querySelectorAll('iframe')).toHaveLength(1)
  expect(screen.getByText(en.teachingAidBelow)).toBeTruthy()
  view.rerender(<><TeachingAidToolView {...toolProps} /><TeachingAids {...props} /></>)
  expect(screen.getByTitle('Explore snow')).toBe(frame)
  fireEvent.click(screen.getByRole('button', { name: en.openmaicExpand }))
  expect(within(screen.getByRole('dialog')).getByTitle('Explore snow')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.openmaicClose }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByTitle('Explore snow')).toBe(frame)
})

it('retains ordinary toolviews, and leaves failed results in the process without an interactive frame', () => {
  const view = render(<><TeachingAidToolView {...toolProps} useSessions={() => 'default'} /><TeachingAids {...props} useSessions={() => 'default'} /></>)
  expect(screen.queryByText(en.teachingAids)).toBeNull()
  expect(screen.getByTitle('Explore snow')).toBeTruthy()
  const failed = { ...aid, isError: true, content: [{ type: 'text', text: 'Generation failed' }] }
  const failedSnapshot = { locations: snapshot.locations, nodes: new Map([['original-node', { kind: 'tool-call', data: { root: failed } }]]) }
  view.rerender(<><TeachingAidToolView {...toolProps} block={failed as typeof toolProps.block} /><TeachingAids {...props} useChat={() => failedSnapshot as never} /></>)
  expect(screen.getByText(/Generation failed/)).toBeTruthy()
  expect(screen.queryByText(en.teachingAids)).toBeNull()
  expect(view.container.querySelector('iframe')).toBeNull()
})

it('shows malformed successful content as a readable fallback beneath the reply', () => {
  const malformed = { ...aid, meta: {}, content: [{ type: 'text', text: 'Widget unavailable' }] }
  render(<TeachingAids {...props} useChat={() => ({ locations: snapshot.locations, nodes: new Map([['original-node', { kind: 'tool-call', data: { root: malformed } }]]) }) as never} />)
  expect(screen.getByText('Widget unavailable')).toBeTruthy()
  expect(screen.queryByTitle('Explore snow')).toBeNull()
})

it('collapses the answer box by default beneath slide teaching aids until opened', () => {
  const slideBlock = { kind: 'tool-result', callId: 'slide-1', name: 'openmaic_slide', call: { name: 'openmaic_slide' }, isError: false, subCalls: [], content: [], meta: { kind: 'openmaic-slide', title: 'Cloud cycle', slide: { id: 's1', elements: [] } } }
  const slideSnapshot = { locations: { getTurn: () => ['slide-node'] }, nodes: new Map([['slide-node', { kind: 'tool-call', data: { root: slideBlock } }]]) }
  render(<TeachingAids {...props} useChat={() => slideSnapshot as never} submit={async () => {}} />)
  expect(screen.queryByLabelText(en.tutoringAnswer)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.tutoringOpenAnswer }))
  expect(screen.getByLabelText(en.tutoringAnswer)).toBeTruthy()
})

it('hides the duplicate answer box under form-based openmaic_render cards and submits directly when the card form sends an answer', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  const submit = vi.fn(async () => {})
  const renderBlock = {
    kind: 'tool-result',
    callId: 'banana-card',
    name: 'openmaic_render',
    call: { name: 'openmaic_render' },
    isError: false,
    subCalls: [],
    content: [],
    meta: {
      kind: 'openmaic-render',
      title: 'Two bananas',
      fragment: '<div class="card"><form><textarea required></textarea><button type="submit">Submit</button></form></div>',
    },
  }
  const renderSnapshot = { locations: { getTurn: () => ['render-node'] }, nodes: new Map([['render-node', { kind: 'tool-call', data: { root: renderBlock } }]]) }
  render(<TeachingAids {...props} useChat={() => renderSnapshot as never} submit={submit} />)
  expect(screen.queryByLabelText(en.tutoringAnswer)).toBeNull()
  const frame = screen.getByTitle('Two bananas') as HTMLIFrameElement
  fireEvent(window, new MessageEvent('message', {
    data: { type: 'dsh-openmaic:answer', token: 'banana-card', question: 'Ask politely for two bananas', answer: 'Two bananas, please.' },
    source: frame.contentWindow!,
  }))
  await screen.findByText(en.tutoringSaved)
  expect(submit).toHaveBeenCalledWith('student-session', { source: { kind: 'aid', callId: 'banana-card', question: 'Ask politely for two bananas' }, answer: 'Two bananas, please.' }, expect.any(String))
  expect(screen.queryByLabelText(en.tutoringAnswer)).toBeNull()
})
