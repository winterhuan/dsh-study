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

it('restores sentence position and text, confirming admission before showing submitted', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const key = 'study-listening:test-restore'
  localStorage.removeItem(key)
  const submit = vi.fn().mockResolvedValue(undefined), confirmReceipt = vi.fn().mockResolvedValue(true)
  const props = { src: 'audio', transcript, requestId: 'source', storageKey: key, confirmReceipt, submit, t }
  let view = render(<ListeningPractice {...props} />)
  fireEvent.change(screen.getByLabelText(en.listeningSentence), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText(en.listeningHeard), { target: { value: 'Goodbye' } })
  view.unmount()
  view = render(<ListeningPractice {...props} />)
  expect((screen.getByLabelText(en.listeningSentence) as HTMLSelectElement).value).toBe('1')
  expect((screen.getByLabelText(en.listeningHeard) as HTMLTextAreaElement).value).toBe('Goodbye')
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText(en.tutoringSaved)
  const receipt = submit.mock.calls[0]![1]
  view.unmount()
  render(<ListeningPractice {...props} />)
  await screen.findByText(en.tutoringSaved)
  expect(confirmReceipt).toHaveBeenCalledWith(receipt)
  expect(submit).toHaveBeenCalledOnce()
  localStorage.removeItem(key)
})

it('retains a text submission identity across refresh after an uncertain result', async () => {
  const key = 'study-listening:test-retry'
  localStorage.removeItem(key)
  const submit = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(undefined)
  const props = { src: 'audio', transcript, requestId: 'source', storageKey: key, confirmReceipt: async () => false, submit, t }
  const view = render(<ListeningPractice {...props} />)
  fireEvent.change(screen.getByLabelText(en.listeningHeard), { target: { value: 'Hello' } })
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText('Offline')
  view.unmount()
  render(<ListeningPractice {...props} />)
  await waitFor(() => expect((screen.getByRole('button', { name: en.tutoringSend }) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText(en.tutoringSaved)
  expect(submit.mock.calls[0]).toEqual(submit.mock.calls[1])
  localStorage.removeItem(key)
})

it('keeps stale text visible and blocks submission until the changed timing is reviewed', () => {
  const key = 'study-listening:test-stale'
  localStorage.setItem(key, JSON.stringify({ revision: 0, index: 1, answer: 'old text', hadRecording: false }))
  render(<ListeningPractice src="audio" transcript={transcript} requestId="source" storageKey={key} submit={vi.fn()} t={t} />)
  expect(screen.getByText(en.listeningDraftStale)).toBeTruthy()
  expect((screen.getByLabelText(en.listeningHeard) as HTMLTextAreaElement).value).toBe('old text')
  expect((screen.getByRole('button', { name: en.tutoringSend }) as HTMLButtonElement).disabled).toBe(true)
  localStorage.removeItem(key)
})

it('requires explicit review, keeps recognition out of listening text and invalidates it on replacement', async () => {
  const submit = vi.fn().mockResolvedValue(undefined)
  const checkReading = vi.fn().mockResolvedValue({ reference: 'Hello.', text: 'Hallo.' })
  render(<ListeningPractice src="audio" transcript={transcript} requestId="source" submit={submit} checkReading={checkReading} t={t} />)
  const upload = () => fireEvent.change(screen.getByLabelText(en.listeningUpload), { target: { files: [new File(['audio'], 'reading.wav', { type: 'audio/wav' })] } })
  upload()
  await screen.findByRole('button', { name: en.rrCheck })
  fireEvent.click(screen.getByRole('button', { name: en.rrCheck }))
  await screen.findByLabelText(en.rrDraft)
  expect((screen.getByLabelText(en.listeningHeard) as HTMLTextAreaElement).value).toBe('')
  fireEvent.change(screen.getByLabelText(en.rrDraft), { target: { value: 'Hello.' } })
  fireEvent.click(screen.getByRole('button', { name: en.rrConfirm }))
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText(en.tutoringSaved)
  expect(submit.mock.calls[0]![0]).toMatchObject({ answer: '', readingReview: { recognized: 'Hallo.', text: 'Hello.' } })
  upload()
  await waitFor(() => expect(screen.queryByLabelText(en.rrDraft)).toBeNull())
  expect(screen.getByLabelText(en.rrPrevious)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText(en.tutoringSaved)
  expect(submit.mock.calls[1]![0].readingReview).toBeUndefined()
})
it('cancels recognition when the owning recording is discarded', async () => {
  let signal: AbortSignal | undefined
  const checkReading = vi.fn((_input, current: AbortSignal) => {
    signal = current
    return new Promise<{ reference: string; text: string }>((_resolve, reject) => current.addEventListener('abort', () => reject(new Error('cancelled')), { once: true }))
  })
  const view = render(<ListeningPractice src="audio" transcript={transcript} requestId="source" submit={vi.fn()} checkReading={checkReading} t={t} />)
  fireEvent.change(screen.getByLabelText(en.listeningUpload), { target: { files: [new File(['audio'], 'reading.wav', { type: 'audio/wav' })] } })
  fireEvent.click(await screen.findByRole('button', { name: en.rrCheck }))
  expect(signal?.aborted).toBe(false)
  view.unmount()
  expect(signal?.aborted).toBe(true)
})

it('keeps whole recording receipts separate from sentence progress across reloads', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const onResume = vi.fn()
  const props = { src: 'audio', transcript, requestId: 'whole', storageKey: 'whole-test', confirmReceipt: async () => true, submit: vi.fn(async () => {}), t, onResume }
  const first = render(<ListeningPractice {...props} />)
  expect(onResume).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText(en.listeningWholeMode))
  fireEvent.change(screen.getByLabelText(en.listeningHeard), { target: { value: 'Hello there' } })
  fireEvent.click(screen.getByText(en.tutoringSend))
  await screen.findByText(en.tutoringSaved)
  first.unmount()
  render(<ListeningPractice {...props} />)
  await screen.findByText(en.tutoringSaved)
  expect(screen.getByText(en.listeningWholeCount.replace('{n}', '1'))).toBeTruthy()
  expect(onResume).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText(en.listeningSentenceMode))
  expect(screen.queryByText(/✓/)).toBeNull()
  expect(onResume).toHaveBeenCalledWith(0, expect.objectContaining({ completedCount: 0 }))
  localStorage.removeItem(props.storageKey)
})
