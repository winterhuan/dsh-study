// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TutoringAnswerForm } from '../../src/student/client/tutoring-answer.tsx'
import { ListeningPractice } from '../../src/student/client/listening-practice.tsx'
import { en } from '../../src/student/client/locales.ts'
const t = (key: keyof typeof en) => en[key]
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('accepts only its own frame answer and reuses a failed submission identity', async () => {
  const submit = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(undefined)
  render(<TutoringAnswerForm callId="aid" submit={submit} t={t}><iframe title="aid" data-openmaic-call="aid" /></TutoringAnswerForm>)
  const frame = screen.getByTitle('aid') as HTMLIFrameElement
  const data = { type: 'dsh-openmaic:answer', token: 'aid', question: '2 + 3?', answer: '5' }
  fireEvent(window, new MessageEvent('message', { data, source: window }))
  expect((screen.getByLabelText(en.tutoringAnswer) as HTMLTextAreaElement).value).toBe('')
  fireEvent(window, new MessageEvent('message', { data, source: frame.contentWindow! }))
  expect((screen.getByLabelText(en.tutoringAnswer) as HTMLTextAreaElement).value).toBe('5')
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText('Offline')
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText(en.tutoringSaved)
  expect(submit.mock.calls[0]).toEqual(submit.mock.calls[1])
  expect(submit.mock.calls[0]?.[0]).toMatchObject({ answer: '5', source: { callId: 'aid', question: '2 + 3?' } })
})

const transcript = { audioId: 'audio', sha256: 'a'.repeat(64), revision: 1, duration: 10, state: 'reviewed' as const, reviewedAt: 1, segments: [{ id: 'one', start: 0, end: 4, text: 'Hello.' }, { id: 'two', start: 5, end: 10, text: 'Goodbye.' }] }
it('waits for admission before advancing and submits the reviewed sentence identity', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const submit = vi.fn().mockResolvedValue(undefined)
  render(<ListeningPractice src="data:audio/wav;base64,AAAA" transcript={transcript} requestId="listening" submit={submit} t={t} />)
  expect((screen.getByRole('button', { name: en.listeningNext }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getByLabelText(en.listeningHeard), { target: { value: 'Hello' } })
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText(en.tutoringSaved)
  expect(submit.mock.calls[0]?.[0]).toEqual({ answer: 'Hello', source: { kind: 'listening', requestId: 'listening', segmentId: 'one', transcriptRevision: 1 } })
  fireEvent.click(screen.getByRole('button', { name: en.listeningNext }))
  expect((screen.getByLabelText(en.listeningSentence) as HTMLSelectElement).value).toBe('1')
  expect((screen.getByLabelText(en.listeningHeard) as HTMLTextAreaElement).value).toBe('')
})

it('releases a late microphone grant after the listening view closes', async () => {
  const stop = vi.fn()
  let grant!: (stream: MediaStream) => void
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => new Promise<MediaStream>(resolve => { grant = resolve }) } })
  vi.stubGlobal('MediaRecorder', class {})
  const view = render(<ListeningPractice src="audio" transcript={null} requestId="listening" submit={vi.fn()} t={t} />)
  fireEvent.click(screen.getByRole('button', { name: en.listeningRecord }))
  view.unmount()
  grant({ getTracks: () => [{ stop }] } as MediaStream)
  await waitFor(() => expect(stop).toHaveBeenCalledOnce())
})
