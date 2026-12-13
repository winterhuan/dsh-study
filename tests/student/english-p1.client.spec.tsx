// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { VocabularyPanel } from '../../src/student/client/vocabulary-panel.tsx'
import { EnglishPlaylist } from '../../src/student/client/english-playlist.tsx'
import { KnowledgeContent } from '../../src/student/client/knowledge/library.tsx'
import { en } from '../../src/student/client/locales.ts'
import { en as copy } from '../../src/student/client/knowledge/copy.ts'
import type { VocabularyCommand, VocabularyEntry, VocabularyReply } from '../../src/student/vocabulary/schema.ts'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import type { KnowledgeResource } from '../../src/student/client/resource.ts'
import { vocabularyReviewStates } from '../../src/student/vocabulary/review-state.ts'
import { source, entry, evidence, book, recording } from './english-p1-fixtures.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers() })
const t = (key: keyof typeof en) => en[key], kt = (key: keyof typeof copy) => copy[key]
const sessionId = SessionId('main')
const catalog = { status: 'live', value: { kind: 'catalog', books: [book()] } }
function panel(command: (_session: typeof sessionId, request: VocabularyCommand) => Promise<VocabularyReply>, extra = {}) {
  return <VocabularyPanel useResource={(() => catalog) as never} sessionId={sessionId} visible active actions={{ command }} t={t} notify={vi.fn()} {...extra} />
}
it('offers parent-confirmed textbook import, leaves saved words unchecked and sends edited fields', async () => {
  const entries: VocabularyEntry[] = [entry('apple')]
  const command = vi.fn(async (_id, request: VocabularyCommand): Promise<VocabularyReply> => {
    if (request.action === 'list') return { entries: [...entries] }
    if (request.action === 'extract') return { candidates: [{ term: 'apple', alreadySaved: true, source }, { term: 'pear', meaning: '梨', reading: 'peə', source }] }
    if (request.action === 'add-batch') { entries.push({ ...entry('pear'), meaning: request.items[0]!.meaning!, reading: request.items[0]!.reading! }); return { entries: [entries[1]!], addedCount: 1 } }
    return {}
  })
  render(panel(command))
  await screen.findByText(en.wordsUnknown)
  fireEvent.click(screen.getByText(en.wordsImport))
  fireEvent.change(screen.getByLabelText(en.wordsImportBook), { target: { value: source.bookId } })
  fireEvent.change(screen.getByLabelText(en.wordsImportLesson), { target: { value: source.lessonId } })
  fireEvent.click(screen.getByRole('button', { name: en.wordsExtract }))
  await screen.findByText(en.wordsAlreadySaved)
  expect(command).toHaveBeenCalledWith(sessionId, { action: 'extract', bookId: source.bookId, lessonId: source.lessonId })
  const importedApple = screen.getByRole('checkbox', { name: 'apple ' + en.wordsAlreadySaved }) as HTMLInputElement
  expect(importedApple.checked).toBe(false)
  expect((screen.getByRole('checkbox', { name: 'pear' }) as HTMLInputElement).checked).toBe(true)
  fireEvent.change(screen.getByLabelText(en.wordsMeaning + ' · pear'), { target: { value: '梨子' } })
  fireEvent.change(screen.getByLabelText(en.wordsReading + ' · pear'), { target: { value: '/peə/' } })
  fireEvent.click(screen.getByRole('button', { name: en.wordsImportSelected + ' · 1' }))
  await waitFor(() => expect(command).toHaveBeenCalledWith(sessionId, { action: 'add-batch', requestId: expect.any(String), items: [{ term: 'pear', meaning: '梨子', reading: '/peə/', source }] }))
  await screen.findByText('梨子')
  expect(command.mock.calls.filter(([, request]) => request.action === 'list')).toHaveLength(2)
})
it('preserves the batch request ID on retry and clears candidates when the lesson changes', async () => {
  let attempts = 0
  const command = vi.fn(async (_id, request: VocabularyCommand): Promise<VocabularyReply> => {
    if (request.action === 'list') return { entries: [] }
    if (request.action === 'extract') return { candidates: [{ term: 'pear', source }] }
    if (request.action === 'add-batch') { if (++attempts === 1) throw new Error('offline'); return { addedCount: 1, entries: [entry('pear')] } }
    return {}
  })
  render(panel(command)); await screen.findByText(en.wordsEmpty)
  fireEvent.click(screen.getByText(en.wordsImport))
  fireEvent.change(screen.getByLabelText(en.wordsImportBook), { target: { value: source.bookId } })
  fireEvent.click(screen.getByRole('button', { name: en.wordsExtract })); await screen.findByRole('checkbox', { name: 'pear' })
  fireEvent.click(screen.getByRole('button', { name: en.wordsImportSelected + ' · 1' })); await screen.findByText('offline')
  fireEvent.click(screen.getByRole('button', { name: en.wordsImportSelected + ' · 1' }))
  await waitFor(() => expect(attempts).toBe(2))
  const mutations = command.mock.calls.filter(([, request]) => request.action === 'add-batch')
  expect(mutations[0]?.[1]).toEqual(mutations[1]?.[1])
  fireEvent.change(screen.getByLabelText(en.wordsImportLesson), { target: { value: source.lessonId } })
  expect(screen.queryByRole('checkbox', { name: 'pear' })).toBeNull()
})
it('shows honest badges and starts 1–8 current same-lesson words with weak words first', async () => {
  const entries = ['unknown', 'weak', 'assisted', 'uncertain', 'review', 'progress', 'stable'].map(id => entry(id))
  const now = Date.now(), day = 86_400_000
  const rows = [evidence('weak', { outcome: 'incorrect', at: now }), evidence('assisted', { hint: 'assisted', at: now }), evidence('uncertain', { hint: 'unknown', at: now }), evidence('review'), evidence('progress', { at: now }), ...[0, 1, 2].map(i => evidence('stable', { question: 'q' + i, at: now - i * day }))]
  const command = vi.fn(async () => ({ entries })), startTutoring = vi.fn(async () => {})
  render(panel(command, { states: vocabularyReviewStates(entries, rows, now), startTutoring }))
  for (const key of ['wordsUnknown', 'wordsWeak', 'wordsAssisted', 'wordsUncertain', 'wordsReview', 'wordsProgress', 'wordsStable'] as const) await screen.findByText(en[key])
  fireEvent.click(screen.getByRole('button', { name: en.wordsDailyStart + ' · 6' }))
  await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, { kind: 'vocabulary', bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256, entryIds: ['weak', 'assisted', 'review', 'uncertain', 'unknown', 'progress'], mode: 'listen-phonics' }, expect.any(String)))
})
function media() {
  return { play: vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined), pause: vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {}), load: vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {}) }
}
const recordings = [recording('one'), recording('two')]
function playlist(loadAudio = vi.fn(async () => ({ mediaType: 'audio/wav', data: 'YQ==' }))) {
  const view = render(<EnglishPlaylist recordings={recordings} loadAudio={loadAudio} t={kt} />)
  return { ...view, loadAudio, audio: view.container.querySelector('audio')! }
}
it('plays chosen recordings in order, stops at the end and loops only when requested', async () => {
  const { play } = media(), { loadAudio, audio } = playlist()
  expect(screen.getByText(copy.playlistDisclaimer)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay }))
  await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
  expect(loadAudio.mock.calls[0]?.[0]).toEqual(recordings[0])
  fireEvent.ended(audio); await waitFor(() => expect(play).toHaveBeenCalledTimes(2))
  expect(loadAudio.mock.calls[1]?.[0]).toEqual(recordings[1])
  fireEvent.ended(audio); await screen.findByRole('button', { name: copy.playlistPlay })
  expect(play).toHaveBeenCalledTimes(2)
  fireEvent.change(screen.getByLabelText(copy.playlistMode), { target: { value: 'loop' } })
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay })); await waitFor(() => expect(play).toHaveBeenCalledTimes(3))
  fireEvent.ended(audio); await waitFor(() => expect(play).toHaveBeenCalledTimes(4))
  expect(loadAudio.mock.calls[2]?.[0]).toEqual(recordings[0])
  expect(loadAudio.mock.calls[3]?.[0]).toEqual(recordings[1])
  fireEvent.ended(audio); await waitFor(() => expect(play).toHaveBeenCalledTimes(5))
  expect(loadAudio.mock.calls[4]?.[0]).toEqual(recordings[0])
})
it('supports single selection, select-all and speed changes across tracks', async () => {
  const { play } = media(), { audio, loadAudio } = playlist()
  fireEvent.click(screen.getByRole('checkbox', { name: 'one' }))
  fireEvent.change(screen.getByLabelText(copy.audioSpeed), { target: { value: '0.75' } })
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay })); await waitFor(() => expect(play).toHaveBeenCalledOnce())
  expect(loadAudio.mock.calls[0]?.[0]).toEqual(recordings[1]); expect(audio.playbackRate).toBe(0.75)
  fireEvent.change(screen.getByLabelText(copy.audioSpeed), { target: { value: '1.25' } }); expect(audio.playbackRate).toBe(1.25)
  fireEvent.click(screen.getByRole('button', { name: copy.playlistSelectAll }))
  expect(screen.getAllByRole('checkbox').every(item => (item as HTMLInputElement).checked)).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay })); await waitFor(() => expect(play).toHaveBeenCalledTimes(2)); expect(audio.playbackRate).toBe(1.25)
})
it.each([10, 15, 20])('pauses at %i minutes, clears timers and releases media on unmount', async minutes => {
  vi.useFakeTimers()
  const { play, pause, load } = media(), view = playlist()
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay })) })
  expect(play).toHaveBeenCalledOnce()
  fireEvent.change(screen.getByLabelText(copy.playlistTimer), { target: { value: String(minutes) } })
  view.audio.currentTime = 4.5
  const before = pause.mock.calls.length
  await act(async () => { vi.advanceTimersByTime(minutes * 60_000 - 1) }); expect(pause).toHaveBeenCalledTimes(before)
  await act(async () => { vi.advanceTimersByTime(1) }); expect(pause).toHaveBeenCalledTimes(before + 1)
  expect(view.audio.currentTime).toBe(0); expect(view.audio.getAttribute('src')).toBeNull()
  fireEvent.ended(view.audio); expect(play).toHaveBeenCalledOnce()
  fireEvent.change(screen.getByLabelText(copy.playlistTimer), { target: { value: '10' } }); expect(vi.getTimerCount()).toBe(1)
  view.unmount(); expect(vi.getTimerCount()).toBe(0); expect(load).toHaveBeenCalledOnce(); expect(view.audio.getAttribute('src')).toBeNull()
})
it('cancels an outstanding audio read and prevents playback after unmount', async () => {
  const { play } = media()
  let resolve!: (value: { mediaType: string; data: string }) => void
  const loadAudio = vi.fn((_recording, _signal) => new Promise<{ mediaType: string; data: string }>(done => { resolve = done }))
  const view = playlist(loadAudio)
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay })); view.unmount()
  expect(loadAudio.mock.calls[0]?.[1].aborted).toBe(true)
  await act(async () => resolve({ mediaType: 'audio/wav', data: 'YQ==' }))
  expect(play).not.toHaveBeenCalled()
})
it('mounts in the English catalog, reads bytes lazily and pauses when the panel closes', async () => {
  const { play, pause } = media(), current = { ...book(), audio: recordings }
  const reads: string[] = []
  const useResource = (address: string) => {
    if (address) reads.push(address)
    const value = address ? { kind: 'audio', mediaType: 'audio/wav', data: 'YQ==' } : undefined
    return { status: 'live', value } as ResourceSnapshot<KnowledgeResource>
  }
  render(<KnowledgeContent books={[current]} sessionId={sessionId} useResource={useResource} refresh={0} retry={vi.fn()} t={kt} navigation={{ value: { bookId: source.bookId, lessonId: source.lessonId, pageId: source.pageId, view: 'catalog', mode: 'read' }, select: vi.fn() }} />)
  const summary = screen.getByText(copy.playlistTitle)
  expect(reads).toHaveLength(0)
  const details = summary.closest('details')!
  await act(async () => { details.open = true; fireEvent(details, new Event('toggle')) })
  fireEvent.click(within(details).getByRole('button', { name: copy.playlistPlay }))
  await waitFor(() => expect(play).toHaveBeenCalledOnce())
  expect(decodeURIComponent(reads[0]!)).toContain('"kind":"audio"')
  const before = pause.mock.calls.length
  await act(async () => { details.open = false; fireEvent(details, new Event('toggle')) })
  expect(pause.mock.calls.length).toBeGreaterThan(before); expect(details.querySelector('audio')).toBeNull()
})

it('does not restart after an explicit pause, and cancels a disabled timer', async () => {
  const { play } = media(), view = playlist()
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay })); await waitFor(() => expect(play).toHaveBeenCalledOnce())
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPause })); fireEvent.ended(view.audio)
  expect(play).toHaveBeenCalledOnce()
  vi.useFakeTimers()
  fireEvent.change(screen.getByLabelText(copy.playlistTimer), { target: { value: '10' } }); expect(vi.getTimerCount()).toBe(1)
  fireEvent.change(screen.getByLabelText(copy.playlistTimer), { target: { value: '0' } }); expect(vi.getTimerCount()).toBe(0)
})
it('cancels an in-flight audio read when the sleep timer expires', async () => {
  vi.useFakeTimers()
  const { play } = media()
  let finish!: (value: { mediaType: string; data: string }) => void
  const loadAudio = vi.fn((_recording, _signal) => new Promise<{ mediaType: string; data: string }>(resolve => { finish = resolve }))
  const view = playlist(loadAudio)
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay }))
  fireEvent.change(screen.getByLabelText(copy.playlistTimer), { target: { value: '10' } })
  await act(async () => { vi.advanceTimersByTime(600_000) })
  expect(loadAudio.mock.calls[0]?.[1].aborted).toBe(true)
  await act(async () => finish({ mediaType: 'audio/wav', data: 'YQ==' }))
  expect(play).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0)
  view.unmount()
})
it('shows playback failures and allows retry without recording learning evidence', async () => {
  const { play } = media(), loadAudio = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ mediaType: 'audio/wav', data: 'YQ==' })
  playlist(loadAudio)
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay })); await screen.findByRole('alert')
  expect(play).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay })); await waitFor(() => expect(play).toHaveBeenCalledOnce())
  expect(screen.queryByRole('alert')).toBeNull()
})

it('resumes a paused playlist at the same position without fetching the track again', async () => {
  const { play } = media(), { audio, loadAudio } = playlist()
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay }))
  await waitFor(() => expect(play).toHaveBeenCalledOnce())
  audio.currentTime = 4.5
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPause }))
  expect(audio.currentTime).toBe(4.5)
  fireEvent.ended(audio)
  fireEvent.click(screen.getByRole('button', { name: copy.playlistPlay }))
  await waitFor(() => expect(play).toHaveBeenCalledTimes(2))
  expect(loadAudio).toHaveBeenCalledOnce()
  expect(audio.currentTime).toBe(4.5)
  fireEvent.click(screen.getByRole('button', { name: copy.playlistStop }))
  expect(audio.currentTime).toBe(0)
  expect(audio.getAttribute('src')).toBeNull()
})

it('uses server vocabulary states and treats an absent summary as unknown', async () => {
  const command = vi.fn(async () => ({ entries: [entry('apple'), entry('banana')] }))
  const view = render(panel(command, { states: { apple: 'weak' } }))
  await screen.findByText(en.wordsWeak)
  expect(screen.getByText(en.wordsUnknown)).toBeTruthy()
  view.rerender(panel(command))
  expect(screen.queryByText(en.wordsWeak)).toBeNull()
  expect(screen.getAllByText(en.wordsUnknown)).toHaveLength(2)
})
