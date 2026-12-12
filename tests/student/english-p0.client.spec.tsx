// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { createEnglishSpeaker } from '../../src/student/client/english-speech.ts'
import { ListeningPractice } from '../../src/student/client/listening-practice.tsx'
import { TranscriptEditor } from '../../src/student/client/learning-transcript.tsx'
import { en } from '../../src/student/client/locales.ts'
import { en as copy } from '../../src/student/client/knowledge/copy.ts'
import type { AudioTranscript } from '../../src/student/knowledge/transcript.ts'
import type { LessonAudio } from '../../src/student/types.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const t = (key: keyof typeof en) => en[key]
function browserSpeech() {
  class Utterance { text: string; constructor(text: string) { this.text = text } }
  const browser = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [{ lang: 'zh-CN' }, { lang: 'en-GB' }] }
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('speechSynthesis', browser)
  return browser
}
function media() {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  return { play, pause }
}
it('prefers Host TTS with slow rate, stops on repeated key and releases audio', async () => {
  const { play, pause } = media(), browser = browserSpeech(), state = vi.fn()
  const synthesize = vi.fn(async () => ({ mode: 'audio' as const, mediaType: 'audio/wav', data: 'YQ==', cached: false }))
  const speaker = createEnglishSpeaker({ synthesize, onStateChange: state })
  await speaker.speak('word', 'Hello', { slow: true })
  expect(synthesize).toHaveBeenCalledWith({ text: 'Hello', language: 'en', rate: 0.72 }, expect.any(AbortSignal))
  expect(play).toHaveBeenCalledOnce(); expect(browser.speak).not.toHaveBeenCalled()
  await speaker.speak('word', 'Hello')
  expect(synthesize).toHaveBeenCalledOnce(); expect(pause).toHaveBeenCalledOnce()
  expect(synthesize.mock.calls[0]![1].aborted).toBe(true)
  expect(state).toHaveBeenLastCalledWith({ playingKey: null })
  speaker.dispose()
})
it('falls back to an English browser voice on Host failure, with slow browser rate and cancellation', async () => {
  const browser = browserSpeech(), state = vi.fn()
  const speaker = createEnglishSpeaker({ synthesize: vi.fn().mockRejectedValue(new Error('offline')), onStateChange: state })
  await speaker.speak('one', 'Hello', { slow: true })
  expect(browser.speak.mock.calls[0]![0]).toMatchObject({ text: 'Hello', lang: 'en-US', rate: 0.75, voice: { lang: 'en-GB' } })
  await speaker.speak('two', 'World')
  expect(browser.cancel).toHaveBeenCalledOnce()
  expect(browser.speak.mock.calls[1]![0]).toMatchObject({ text: 'World', rate: 1 })
  speaker.dispose()
  expect(browser.cancel).toHaveBeenCalledTimes(2)
})
it('never starts fallback or stale audio after an in-flight request is cancelled', async () => {
  const browser = browserSpeech(), { play } = media()
  let finish!: (value: { mode: 'browser' }) => void
  const synthesize = vi.fn((_request, _signal) => new Promise<{ mode: 'browser' }>(resolve => { finish = resolve }))
  const speaker = createEnglishSpeaker({ synthesize })
  const pending = speaker.speak('one', 'Hello')
  speaker.stop(); finish({ mode: 'browser' }); await pending
  expect(synthesize.mock.calls[0]![1].aborted).toBe(true)
  expect(browser.speak).not.toHaveBeenCalled(); expect(play).not.toHaveBeenCalled()
})
it('reports a friendly error when neither speech backend is available', async () => {
  vi.stubGlobal('speechSynthesis', undefined)
  const state = vi.fn(), speaker = createEnglishSpeaker({ onStateChange: state })
  await speaker.speak('one', 'Hello')
  expect(state).toHaveBeenLastCalledWith({ playingKey: null, error: expect.any(String) })
})
const transcript: AudioTranscript = { audioId: 'audio', sha256: 'a'.repeat(64), revision: 1, duration: 8, state: 'reviewed', reviewedAt: 1, segments: [{ id: 's1', start: 1, end: 4, text: 'Hello, world!' }, { id: 's2', start: 4, end: 8, text: 'Good morning.' }] }
it('speaks untimed English words and keeps the slow shortcut synchronized with the speed select', async () => {
  media()
  const synthesize = vi.fn(async () => ({ mode: 'audio' as const, mediaType: 'audio/wav', data: 'YQ==', cached: false }))
  const view = render(<ListeningPractice synthesize={synthesize} src="original" transcript={transcript} requestId="r" submit={vi.fn()} t={t} />)
  expect(screen.getByLabelText(en.listeningHeard)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.listeningShow }))
  fireEvent.click(screen.getByRole('button', { name: 'world' }))
  await waitFor(() => expect(synthesize).toHaveBeenCalledWith({ text: 'world', language: 'en', rate: 1 }, expect.any(AbortSignal)))
  const original = view.container.querySelector('audio')!
  fireEvent.click(screen.getByRole('button', { name: en.listeningSlow }))
  expect(original.playbackRate).toBe(0.75)
  expect((screen.getByLabelText(en.listeningSpeed) as HTMLSelectElement).value).toBe('0.75')
  fireEvent.change(screen.getByLabelText(en.listeningSpeed), { target: { value: '1.5' } })
  expect(screen.getByRole('button', { name: en.listeningSlow }).getAttribute('aria-pressed')).toBe('false')
  view.unmount()
  expect(synthesize.mock.calls[0]![1].aborted).toBe(true)
})
it('plays original then child audio at the sentence boundary, supports stop, discard and cleanup', async () => {
  const { play } = media()
  const view = render(<ListeningPractice src="original" transcript={transcript} requestId="r" submit={vi.fn()} t={t} />)
  fireEvent.change(screen.getByLabelText(en.listeningUpload), { target: { files: [new File(['voice'], 'me.wav', { type: 'audio/wav' })] } })
  await screen.findByLabelText(en.listeningReplay)
  const original = view.container.querySelector('audio')!, mine = screen.getByLabelText(en.listeningReplay) as HTMLAudioElement
  fireEvent.click(screen.getByRole('button', { name: en.listeningAB }))
  expect(original.currentTime).toBe(1)
  expect(screen.getByText(en.listeningABOriginal)).toBeTruthy()
  original.currentTime = 4; fireEvent.timeUpdate(original)
  expect(screen.getByText(en.listeningABMine)).toBeTruthy()
  expect(play.mock.instances.at(-1)).toBe(mine)
  fireEvent.ended(mine)
  expect(screen.queryByText(en.listeningABMine)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.listeningAB }))
  fireEvent.click(screen.getByRole('button', { name: en.listeningABStop }))
  const count = play.mock.calls.length
  fireEvent.ended(original); expect(play).toHaveBeenCalledTimes(count)
  fireEvent.click(screen.getByRole('button', { name: en.listeningAB }))
  fireEvent.click(screen.getByRole('button', { name: en.listeningDiscard }))
  const discardedCount = play.mock.calls.length
  fireEvent.ended(original); expect(play).toHaveBeenCalledTimes(discardedCount)
  expect(screen.queryByRole('button', { name: en.listeningABStop })).toBeNull()
  view.unmount()
  fireEvent.ended(original); expect(play).toHaveBeenCalledTimes(discardedCount)
})
it('supports whole-audio AB and removes its listeners when changing sentence', async () => {
  const { play } = media()
  render(<ListeningPractice src="original" transcript={transcript} requestId="r" submit={vi.fn()} t={t} />)
  fireEvent.click(screen.getByRole('button', { name: en.listeningWholeMode }))
  fireEvent.change(screen.getByLabelText(en.listeningUpload), { target: { files: [new File(['voice'], 'me.wav', { type: 'audio/wav' })] } })
  const mine = await screen.findByLabelText(en.listeningReplay)
  const original = screen.getByLabelText(en.learningRecording)
  fireEvent.click(screen.getByRole('button', { name: en.listeningAB }))
  fireEvent.ended(original)
  expect(play.mock.instances.at(-1)).toBe(mine)
  fireEvent.click(screen.getByRole('button', { name: en.listeningSentenceMode }))
  fireEvent.click(screen.getByRole('button', { name: en.listeningSwitchConfirm }))
  const count = play.mock.calls.length
  fireEvent.ended(original); fireEvent.ended(mine)
  expect(play).toHaveBeenCalledTimes(count)
  expect(screen.queryByText(en.listeningABMine)).toBeNull()
})
it('keeps quick sentence edits and timing in the bulk editor, tracks checks and jumps to the next sentence', async () => {
  const { play, pause } = media()
  const recording: LessonAudio = { id: 'audio', bookId: 'book', lessonId: 'lesson', pageIds: ['page'], title: 'Reading', description: '', filename: 'reading.wav', path: 'reading.wav', sha256: 'a'.repeat(64), mediaType: 'audio/wav', duration: 8, byteLength: 100, createdAt: 1 }
  const command = vi.fn().mockResolvedValue({ ...transcript, state: 'draft', reviewedAt: null })
  const view = render(<TranscriptEditor src="original" recording={recording} sessionId={SessionId('test')} transcript={command} onChange={vi.fn()} t={key => copy[key]} />)
  fireEvent.click(screen.getByRole('button', { name: copy.audioTranscript }))
  const input = await screen.findByLabelText(copy.audioQuickText + ' 1')
  fireEvent.change(input, { target: { value: 'Hello there!' } })
  const bulk = screen.getByLabelText(copy.audioTranscriptFormat) as HTMLTextAreaElement
  expect(bulk.value).toBe('1 | 4 | Hello there!\n4 | 8 | Good morning.')
  fireEvent.click(screen.getAllByRole('button', { name: copy.audioCheckNext })[0]!)
  const audio = screen.getByLabelText(copy.audioPreview) as HTMLAudioElement
  expect(audio.currentTime).toBe(4); expect(play).toHaveBeenCalled()
  expect(screen.getByText('Checked 1 / 2 sentences')).toBeTruthy()
  audio.currentTime = 4.5
  fireEvent.click(screen.getAllByRole('button', { name: copy.audioMarkStart })[1]!)
  expect(bulk.value).toContain('4.5 | 8 | Good morning.')
  audio.currentTime = 7
  fireEvent.click(screen.getAllByRole('button', { name: copy.audioMarkEnd })[1]!)
  expect(bulk.value).toContain('4.5 | 7 | Good morning.')
  fireEvent.click(screen.getAllByRole('button', { name: copy.audioPreview })[1]!)
  audio.currentTime = 7; fireEvent.timeUpdate(audio)
  expect(pause).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: copy.audioTranscriptSave }))
  await waitFor(() => expect(command.mock.calls[1]?.[1]).toMatchObject({ action: 'save', segments: [{ start: 1, end: 4, text: 'Hello there!' }, { start: 4.5, end: 7, text: 'Good morning.' }] }))
  view.unmount()
})

it('interrupts the previous English speaker and resets its state across audio and browser backends', async () => {
  const browser = browserSpeech(), { pause } = media(), firstState = vi.fn(), secondState = vi.fn()
  const first = createEnglishSpeaker({ onStateChange: firstState })
  const second = createEnglishSpeaker({ onStateChange: secondState, synthesize: async () => ({ mode: 'audio', mediaType: 'audio/wav', data: 'YQ==', cached: false }) })
  await first.speak('first', 'One')
  await second.speak('second', 'Two')
  expect(browser.cancel).toHaveBeenCalledOnce()
  expect(firstState).toHaveBeenLastCalledWith({ playingKey: null })
  await first.speak('third', 'Three')
  expect(pause).toHaveBeenCalledOnce()
  expect(secondState).toHaveBeenLastCalledWith({ playingKey: null })
  second.dispose()
  expect(firstState).toHaveBeenLastCalledWith({ playingKey: 'third' })
  first.dispose()
})

it('cancels the previous speaker while synthesis is pending and ignores its late reply', async () => {
  const browser = browserSpeech(), { play } = media(), state = vi.fn()
  let finish!: (reply: { mode: 'browser' }) => void
  const synthesize = vi.fn((_request, _signal) => new Promise<{ mode: 'browser' }>(resolve => { finish = resolve }))
  const first = createEnglishSpeaker({ synthesize, onStateChange: state }), second = createEnglishSpeaker({})
  const pending = first.speak('pending', 'One')
  await second.speak('current', 'Two')
  expect(synthesize.mock.calls[0]![1].aborted).toBe(true)
  expect(state).toHaveBeenLastCalledWith({ playingKey: null })
  finish({ mode: 'browser' }); await pending
  expect(browser.speak).toHaveBeenCalledOnce(); expect(play).not.toHaveBeenCalled()
  first.dispose(); second.dispose()
})
