// @vitest-environment jsdom
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { VocabularyPanel } from '../../src/student/client/vocabulary-panel.tsx'
import { KnowledgeContent } from '../../src/student/client/knowledge/library.tsx'
import { TutoringAnswerForm } from '../../src/student/client/tutoring-answer.tsx'
import { ExamDraftEditor } from '../../src/student/client/exams-setup.tsx'
import { ExamListeningPrompt } from '../../src/student/client/exams-audio.tsx'
import { ExamPaper } from '../../src/student/client/exams-paper.tsx'
import { ExamsPage } from '../../src/student/client/exams-view.tsx'
import { en } from '../../src/student/client/locales.ts'
import { en as knowledgeEn } from '../../src/student/client/knowledge/copy.ts'
import { examEn } from '../../src/student/client/exams-copy.ts'
import type { ExamVersion, ExamAttemptView, ExamCommand } from '../../src/student/exams/schema.ts'
import { book, entry, source, recording } from './english-p1-fixtures.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const sessionId = SessionId('p2-main')
const t = (key: keyof typeof en) => en[key]
const kt = (key: keyof typeof knowledgeEn) => knowledgeEn[key]
const et = (key: keyof typeof examEn) => examEn[key]
const idle = () => ({ status: 'idle', value: undefined, failure: undefined }) as never
const version: ExamVersion = {
  paperId: 'paper', title: 'Listening quiz', subject: 'english', bookId: source.bookId, firstMode: 'online', scopeTitle: 'Unit 1',
  rules: { kind: 'exam', feedback: 'after-submit', hintsAllowed: false, timeLimitMinutes: null }, totalPoints: 10,
  questions: [{ id: 'q1', kind: 'fill', prompt: 'Listen and write.', options: [], acceptedAnswers: ['secret word'], hint: '', rubric: 'Correct word', normalizeSpaces: true, caseSensitive: false, maxPoints: 10,
    audioPrompt: { kind: 'tts', text: 'secret word', showText: false },
    concepts: [{ bookId: source.bookId, indexSha256: source.indexSha256!, conceptId: 'c1', conceptTitle: 'Words', lessonId: source.lessonId }],
  }],
}
function media() {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  return vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
}
it('shows bounded word phonics in vocabulary cards and selected English reading text', async () => {
  const command = vi.fn(async () => ({ entries: [entry('ship'), entry('中文B'), entry('a'.repeat(41))] }))
  const view = render(<VocabularyPanel useResource={(() => ({ status: 'live', value: { kind: 'catalog', books: [book()] } })) as never} sessionId={sessionId} visible active actions={{ command }} t={t} notify={vi.fn()} />)
  const chips = await screen.findByRole('group', { name: en.phonics })
  expect(chips.textContent).toBe('ship')
  expect(chips.querySelector('[data-kind="digraph"]')?.textContent).toBe('sh')
  expect(screen.getAllByRole('group', { name: en.phonics })).toHaveLength(1)
  view.unmount()
  render(<KnowledgeContent books={[book()]} sessionId={sessionId} useResource={(() => ({ status: 'live', value: { kind: 'page', markdown: 'ship' } })) as never} refresh={0} retry={vi.fn()} t={kt} navigation={{ value: { bookId: source.bookId, lessonId: source.lessonId, pageId: source.pageId, view: 'reading', mode: 'read' }, select: vi.fn() }} />)
  const paragraph = await screen.findByText('ship')
  const range = document.createRange(); range.selectNodeContents(paragraph)
  window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(range)
  fireEvent.mouseUp(paragraph)
  expect(within(screen.getByRole('region', { name: knowledgeEn.wordAdd })).getByRole('group', { name: en.phonics }).textContent).toBe('ship')
})
it('starts verified English role-play with either hint mode and hides it for other subjects', async () => {
  const startTutoring = vi.fn(async () => {}), current = book()
  const props = { sessionId, useResource: idle, refresh: 0, retry: vi.fn(), t: kt, startTutoring, navigation: { value: { bookId: source.bookId, lessonId: source.lessonId, pageId: source.pageId, view: 'reading' as const, mode: 'read' as const }, select: vi.fn() } }
  const view = render(<KnowledgeContent books={[current]} {...props} />)
  fireEvent.click(screen.getByRole('button', { name: knowledgeEn.roleplayScript }))
  await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, { kind: 'roleplay', mode: 'script', bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256 }, expect.any(String)))
  fireEvent.click(screen.getByRole('button', { name: knowledgeEn.roleplayBlind }))
  await waitFor(() => expect(startTutoring).toHaveBeenLastCalledWith(sessionId, expect.objectContaining({ kind: 'roleplay', mode: 'blind' }), expect.any(String)))
  view.rerender(<KnowledgeContent books={[{ ...current, book: { ...current.book, subject: 'math' } }]} {...props} />)
  expect(screen.queryByRole('button', { name: knowledgeEn.roleplayScript })).toBeNull()
})
it('retries a recorded aid response and clears its recording before the next iframe answer', async () => {
  const stop = vi.fn(), submit = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
  class Recorder {
    static isTypeSupported() { return true }
    mimeType = 'audio/webm'; state = 'inactive'
    ondataavailable?: (event: { data: Blob }) => void; onstop?: () => void
    start() { this.state = 'recording' }
    stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['actual response'], { type: this.mimeType }) }); this.onstop?.() }
  }
  vi.stubGlobal('MediaRecorder', Recorder)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop }] })) } })
  render(<TutoringAnswerForm callId="roleplay-card" submit={submit} t={t} autoSubmitFromFrame><iframe title="roleplay-card" data-openmaic-call="roleplay-card" /></TutoringAnswerForm>)
  fireEvent.click(screen.getByRole('button', { name: en.tutoringRecord }))
  await screen.findByRole('button', { name: en.listeningStop })
  expect((screen.getByRole('button', { name: en.tutoringSend }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: en.listeningStop }))
  await screen.findByLabelText(en.listeningReplay)
  expect(stop).toHaveBeenCalledOnce(); expect(submit).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend })); await screen.findByText('offline')
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend })); await screen.findByText(en.tutoringSaved)
  expect(submit.mock.calls[0]).toEqual(submit.mock.calls[1])
  expect(submit.mock.calls[0]![0]).toEqual({ source: { kind: 'aid', callId: 'roleplay-card', question: '' }, answer: '', recording: { mediaType: 'audio/webm', data: btoa('actual response') } })
  expect(screen.queryByLabelText(en.listeningReplay)).toBeNull()
  const frame = screen.getByTitle('roleplay-card') as HTMLIFrameElement
  fireEvent(window, new MessageEvent('message', { source: frame.contentWindow!, data: { type: 'dsh-openmaic:answer', token: 'roleplay-card', question: 'Second question', answer: 'Second answer' } }))
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(3))
  expect(submit.mock.calls[2]![0]).toEqual({ source: { kind: 'aid', callId: 'roleplay-card', question: 'Second question' }, answer: 'Second answer' })

})
it('releases a microphone granted after the aid form unmounts', async () => {
  const stop = vi.fn(); let grant!: (value: object) => void
  vi.stubGlobal('MediaRecorder', class {})
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => new Promise(resolve => { grant = resolve }) } })
  const view = render(<TutoringAnswerForm callId="aid" submit={vi.fn()} t={t}>{null}</TutoringAnswerForm>)
  fireEvent.click(screen.getByRole('button', { name: en.tutoringRecord })); view.unmount()
  await act(async () => grant({ getTracks: () => [{ stop }] }))
  expect(stop).toHaveBeenCalledOnce()
})
it('edits optional TTS and recording prompts including timing and student visibility', () => {
  const change = vi.fn(), current = { ...book(), audio: [recording('one')] }
  function Editor() {
    const [draft, setDraft] = useState(version)
    return <ExamDraftEditor version={draft} book={current} change={value => { change(value); setDraft(value) }} t={et} />
  }
  render(<Editor />)
  fireEvent.change(screen.getByLabelText(examEn.listeningText), { target: { value: 'Hello learner' } })
  fireEvent.click(screen.getByLabelText(examEn.listeningShowText))
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ questions: [expect.objectContaining({ audioPrompt: { kind: 'tts', text: 'Hello learner', showText: true } })] }))
  fireEvent.change(screen.getByLabelText(examEn.listeningKind), { target: { value: 'recording' } })
  fireEvent.change(screen.getByLabelText(examEn.listeningBind), { target: { value: 'one' } })
  fireEvent.change(screen.getByLabelText(examEn.listeningStart), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText(examEn.listeningEnd), { target: { value: '3' } })
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ questions: [expect.objectContaining({ audioPrompt: { kind: 'recording', audioId: 'one', sha256: 'c'.repeat(64), startSeconds: 1, endSeconds: 3, showText: false } })] }))
  fireEvent.change(screen.getByLabelText(examEn.listeningKind), { target: { value: '' } })
  expect(change.mock.calls.at(-1)![0].questions[0].audioPrompt).toBeUndefined()
})
it('hides TTS text in student previews and print, exposes it in parent review, and speaks at both speeds', async () => {
  media()
  const synthesizeSpeech = vi.fn(async () => ({ mode: 'audio' as const, mediaType: 'audio/wav', data: 'YQ==', cached: false }))
  const props = { question: version.questions[0]!, bookId: version.bookId, sessionId, useResource: idle, t: et, synthesizeSpeech }
  const view = render(<ExamListeningPrompt {...props} />)
  expect(view.container.textContent).not.toContain('secret word')
  expect(view.container.innerHTML).not.toContain('secret word')
  fireEvent.click(screen.getByRole('button', { name: examEn.listeningPlay }))
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenLastCalledWith(sessionId, { text: 'secret word', language: 'en', rate: 1 }, expect.any(AbortSignal)))
  fireEvent.click(screen.getByRole('button', { name: examEn.listeningSlow }))
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenLastCalledWith(sessionId, { text: 'secret word', language: 'en', rate: 0.72 }, expect.any(AbortSignal)))
  view.rerender(<ExamListeningPrompt {...props} parent />); expect(screen.getByText('secret word')).toBeTruthy()
  view.rerender(<ExamListeningPrompt {...props} question={{ ...props.question, audioPrompt: { ...props.question.audioPrompt!, showText: true } }} />); expect(screen.getByText('secret word')).toBeTruthy()
  view.rerender(<ExamPaper version={version} t={et} />)
  expect(screen.getByText(examEn.listeningMarker)).toBeTruthy(); expect(view.container.innerHTML).not.toContain('secret word')
})
it('plays only the requested recording and stops at the selected end, with 0.75 speed', async () => {
  const play = media(), reads: string[] = []
  const useResource = (address: string) => { if (address) reads.push(address); return { status: 'live', value: address ? { kind: 'audio', data: 'YQ==', mediaType: 'audio/wav' } : undefined } as never }
  const question = { ...version.questions[0]!, audioPrompt: { kind: 'recording' as const, audioId: 'one', sha256: 'c'.repeat(64), startSeconds: 1, endSeconds: 3, showText: false, text: 'secret recording text' } }
  const view = render(<ExamListeningPrompt question={question} bookId={version.bookId} sessionId={sessionId} useResource={useResource} t={et} />)
  expect(reads).toHaveLength(0); expect(view.container.innerHTML).not.toContain('secret recording text')
  fireEvent.click(screen.getByRole('button', { name: examEn.listeningPlay }))
  const audio = view.container.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { value: 10, configurable: true })
  fireEvent.loadedMetadata(audio); await waitFor(() => expect(play).toHaveBeenCalledOnce())
  expect(audio.currentTime).toBe(1)
  expect(decodeURIComponent(reads[0]!)).toContain('"audioId":"one"')
  fireEvent.change(screen.getByLabelText(examEn.listeningSpeed), { target: { value: '0.75' } }); expect(audio.playbackRate).toBe(0.75)
  audio.currentTime = 3; fireEvent.timeUpdate(audio); expect(audio.currentTime).toBe(1)
})
it('keeps hidden listening text out of the online attempt while admitting actual answers', async () => {
  media()
  const attempt: ExamAttemptView = { id: 'attempt', code: 'P21234', paperId: 'paper', versionId: 'v1', versionNumber: 1, title: version.title, subject: 'english', scopeTitle: version.scopeTitle, mode: 'online', state: 'in-progress', startedAt: Date.now(), expectedPageCount: 1, submittedAt: null, hintedQuestionIds: [], answers: [], review: [], photos: [], rowRevision: 1 }
  const command = vi.fn(async (_id: string, request: ExamCommand) => {
    if (request.action === 'get-version') return { paperId: 'paper', versionId: 'v1', versionNumber: 1, sealed: true, version, revision: 1 }
    if (request.action === 'answer') return { ...attempt, answers: [request.answer] }
    return attempt
  })
  const session = { id: sessionId, cwd: '/workspace/p2', projectionValues: { agentPreset: 'student' } }
  const useSessions = (selector: Function) => selector({ ids: [sessionId], byId: { [sessionId]: session } })
  const useNavigation = (selector: Function) => selector({ sequence: 0 })
  const useResource = (address: string) => address.includes('student-exams') ? { status: 'live', value: { papers: [], attempts: [attempt], workspaceId: 'ws' } } : { status: 'live', value: { kind: 'catalog', books: [] } }
  const view = render(<ExamsPage useSessions={useSessions as never} useNavigation={useNavigation as never} useResource={useResource as never} examActions={{ command, generate: vi.fn(), pair: vi.fn(), image: vi.fn(), recognize: vi.fn() }} t={et} onMistakes={vi.fn()} onProfile={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: examEn.continueAnswering }))
  const answer = await screen.findByLabelText(examEn.answerInput)
  expect(view.container.innerHTML).not.toContain('secret word')
  fireEvent.change(answer, { target: { value: 'my real answer' } }); fireEvent.blur(answer)
  await waitFor(() => expect(command).toHaveBeenCalledWith(sessionId, expect.objectContaining({ action: 'answer', answer: expect.objectContaining({ response: 'my real answer' }) })))
})
