// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { TranscriptEditor } from '../../src/student/client/learning-transcript.tsx'
import { MistakeSuggestions } from '../../src/student/client/mistake-suggestions.tsx'
import { en as audioCopy } from '../../src/student/client/knowledge/copy.ts'
import { en as mistakeCopy } from '../../src/student/client/mistakes-copy.ts'
import type { LessonAudio } from '../../src/student/types.ts'
import type { Mistake } from '../../src/student/mistakes/schema.ts'
afterEach(() => { cleanup(); vi.restoreAllMocks() })
const recording: LessonAudio = { id: 'audio', bookId: 'book', lessonId: 'lesson', pageIds: ['page'], title: 'Reading', description: '', filename: 'reading.wav', path: 'reading.wav', sha256: 'a'.repeat(64), mediaType: 'audio/wav', duration: 10, byteLength: 100, createdAt: 1 }

it('keeps generated text unreviewed, blocks regeneration of unsaved edits and saves before review', async () => {
  const draft = { audioId: recording.id, sha256: recording.sha256, duration: 10, revision: 1, state: 'draft' as const, reviewedAt: null, segments: [{ id: 'one', start: 0, end: 2, text: 'Hello.' }] }
  const transcript = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(draft).mockResolvedValueOnce({ ...draft, revision: 2, segments: [{ ...draft.segments[0], text: 'Hello, Lily.' }] }).mockResolvedValueOnce({ ...draft, revision: 3, state: 'reviewed', reviewedAt: 1 })
  render(<TranscriptEditor recording={recording} sessionId={SessionId('session')} transcript={transcript} onChange={vi.fn()} t={key => audioCopy[key]} />)
  fireEvent.click(screen.getByRole('button', { name: audioCopy.audioTranscript }))
  await screen.findByText(audioCopy.audioGenerateHelp)
  fireEvent.click(screen.getByRole('button', { name: audioCopy.audioGenerate }))
  await waitFor(() => expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('0 | 2 | Hello.'))
  expect(screen.queryByText(audioCopy.audioTranscriptReviewed)).toBeNull()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '0 | 2 | Hello, Lily.' } })
  expect((screen.getByRole('button', { name: audioCopy.audioGenerate }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByRole('button', { name: audioCopy.audioTranscriptReview }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: audioCopy.audioTranscriptSave }))
  await waitFor(() => expect((screen.getByRole('button', { name: audioCopy.audioTranscriptReview }) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: audioCopy.audioTranscriptReview }))
  await screen.findByText(audioCopy.audioTranscriptReviewed)
  expect(transcript.mock.calls[2]?.[1]).toMatchObject({ action: 'save', revision: 1, segments: [{ text: 'Hello, Lily.' }] })
  expect(transcript.mock.calls[3]?.[1]).toMatchObject({ action: 'review', revision: 2 })
})
it('ignores cancelled suggestion results and requires an explicit link choice', async () => {
  const question: Mistake = { id: 'question', batchId: 'batch', number: '1', stem: '27+8?', answer: '', reference: '', note: '', judgment: 'unknown', grading: 'self', confirmed: false, links: [], regions: [{ pageId: 'photo', x: 0, y: 0, width: 1, height: 1 }] }
  const link = { bookId: 'book', pageId: 'page', contentSha256: 'a'.repeat(64), label: 'Addition' }
  const suggestion = [{ link, quote: 'Make ten.', reason: 'Addition strategy' }]
  let resolve!: (value: typeof suggestion) => void
  const suggest = vi.fn().mockImplementationOnce(() => new Promise(done => { resolve = done })).mockResolvedValue(suggestion), choose = vi.fn()
  render(<MistakeSuggestions question={question} revision={1} suggest={suggest} choose={choose} preview={link => <p>{link.label}</p>} t={key => mistakeCopy[key]} />)
  fireEvent.click(screen.getByRole('button', { name: mistakeCopy.suggestLinks }))
  fireEvent.click(screen.getByRole('button', { name: mistakeCopy.cancel }))
  resolve(suggestion)
  await waitFor(() => expect(suggest.mock.calls[0]?.[2].aborted).toBe(true))
  expect(screen.queryByText('Make ten.')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: mistakeCopy.suggestLinks }))
  await screen.findByText('Make ten.')
  expect(choose).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: mistakeCopy.link }))
  expect(choose).toHaveBeenCalledExactlyOnceWith(link)
})
