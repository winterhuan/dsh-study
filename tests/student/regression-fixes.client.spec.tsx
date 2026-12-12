// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { WidgetCard } from '../../src/client/WidgetCard.tsx'
import { HEIGHT_EVENT_TYPE } from '../../src/client/shell.ts'
import { ListeningPractice } from '../../src/student/client/listening-practice.tsx'
import { LearningProfile } from '../../src/student/client/learning-profile.tsx'
import { createCompanionSpeechPlayer } from '../../src/student/client/companion/speech-player.ts'
import { examAddress, examProvider } from '../../src/student/client/exams-resource.ts'
import { mistakeAddress, mistakeProvider } from '../../src/student/client/mistakes-resource.ts'
import { en, type Translate } from '../../src/student/client/locales.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const t: Translate = key => en[key]

it('isolates modal height reports from the inline WidgetCard iframe height', async () => {
  const block = {
    kind: 'tool-result' as const,
    isError: false,
    content: [{ type: 'text' as const, text: 'Rendered' }],
    meta: { kind: 'openmaic-widget', html: '<html><body><div>Widget</div></body></html>', title: 'Sim', widgetType: 'simulation' },
  }
  const { container } = render(<WidgetCard callId="call-1" block={block as never} t={t} />)
  const inlineFrame = container.querySelector('iframe')!
  expect(inlineFrame.style.height).toBe('280px')

  window.dispatchEvent(new MessageEvent('message', { data: { type: HEIGHT_EVENT_TYPE, token: 'call-1', height: 420 } }))
  await waitFor(() => expect(inlineFrame.style.height).toBe('420px'))

  // Height messages from the expanded modal use a distinct token and must not overwrite inline height.
  window.dispatchEvent(new MessageEvent('message', { data: { type: HEIGHT_EVENT_TYPE, token: 'call-1:modal', height: 960 } }))
  expect(inlineFrame.style.height).toBe('420px')
})

it('renders timed reference words once instead of duplicating the sentence text', () => {
  render(
    <ListeningPractice
      src="data:audio/wav;base64,UklGRg=="
      transcript={{
        audioId: 'a1', sha256: 'a'.repeat(64), duration: 5, revision: 1, state: 'reviewed', reviewedAt: 1,
        segments: [{
          id: 's1', start: 0, end: 3, text: 'Good morning', note: '',
          words: [{ start: 0, end: 1.5, text: 'Good' }, { start: 1.5, end: 3, text: 'morning' }],
        }],
      }}
      requestId="req-1"
      storageKey="test-listening-dedupe"
      confirmReceipt={async () => false}
      submit={async () => {}}
      t={t}
    />,
  )
  const showBtn = screen.queryByRole('button', { name: en.listeningShow })
  if (showBtn) fireEvent.click(showBtn)
  expect(screen.getAllByText('Good')).toHaveLength(1)
  expect(screen.getAllByText('morning')).toHaveLength(1)
})

it('opens the source exam attempt when clicking an exam evidence item in WeeklyReview', () => {
  const sessionId = SessionId('main')
  const openExamAttempt = vi.fn()
  const examRow = {
    id: 'exam/att-1/q1', at: 1000, sessionId, title: 'Addition', question: '2+3=?', answer: '5', feedback: 'Good',
    recording: false, source: 'exam' as const, outcome: 'correct' as const, hint: 'independent' as const,
    exam: { attemptId: 'att-1', questionId: 'q1', versionId: 'v1', paperId: 'p1', bookId: 'b1', code: 'ABC', maxPoints: 5, conceptId: 'c1', lessonId: 'l1', indexSha256: 'a'.repeat(64), conceptTitle: 'Addition' },
  }
  const topic = { id: 't1', title: 'Addition', status: 'progress' as const, count: 1, latestAt: 1000, selection: null }
  const view = {
    profile: { revision: 1, fields: { name: 'Leo', grade: 'Grade 2', progress: '', goal: 'Daily practice' }, notes: [], lastCourseId: null },
    topics: [topic], evidence: [examRow], total: 1, offset: 0, partial: false,
    rewards: { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], total: 0, offset: 0, pending: [], pendingTotal: 0, agreementProgress: 0 },
    weekly: {
      from: 0, to: 1000, count: 1,
      improvements: [{ topic, before: examRow, after: examRow }],
      difficulties: [], suggestion: null,
    },
  }
  render(
    <LearningProfile
      sessionId={sessionId}
      data={view}
      available={true}
      page={0}
      setPage={() => {}}
      topicId=""
      selectTopic={() => {}}
      courseId=""
      evidenceId=""
      openCourse={() => {}}
      openExamAttempt={openExamAttempt}
      practice={async () => {}}
      actions={{ openSession: async () => {}, update: async () => view.profile }}
      notify={() => {}}
      t={t}
    />,
  )
  fireEvent.click(screen.getByRole('tab', { name: en.wkTab }))
  fireEvent.click(screen.getAllByRole('button', { name: en.wbOriginal })[0]!)
  expect(openExamAttempt).toHaveBeenCalledWith(sessionId, 'att-1')
})

it('closes AudioContext when host TTS audio playback ends', async () => {
  const close = vi.fn(async () => {})
  class FakeAudioContext {
    destination = {}
    createMediaElementSource() { return { connect() {} } }
    createAnalyser() { return { fftSize: 256, connect() {}, getByteTimeDomainData() {} } }
    close = close
  }
  let createdAudio: { playbackRate: number; onended?: () => void; play: () => Promise<void>; pause: () => void } | undefined
  class FakeAudio {
    playbackRate = 1
    onended?: () => void
    onerror?: () => void
    constructor() { createdAudio = this }
    play = vi.fn(async () => { queueMicrotask(() => this.onended?.()) })
    pause = vi.fn()
  }
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('Audio', FakeAudio)

  const player = createCompanionSpeechPlayer({
    synthesize: async () => ({ mode: 'audio', mediaType: 'audio/wav', data: 'UklGRg==', cached: false }),
    onMouth: () => {},
    onPlaying: () => {},
  })
  await player.play('Hello there', 1)
  expect(createdAudio?.play).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
  player.dispose()
})

it('yields exam lists and retries mistakes polling after a transient failure', async () => {
  const session = SessionId('main')
  const examsRemote = {
    exams: vi.fn(async () => ({ ok: true as const, value: { papers: [], attempts: [] } })),
    examImage: vi.fn(),
  }
  const examCtrl = new AbortController()
  const examIter = examProvider(examsRemote as never).open(examAddress(session, { kind: 'list' }), { signal: examCtrl.signal })
  const firstExam = await examIter.next()
  expect(firstExam.value).toEqual({ ok: true, value: { papers: [], attempts: [] } })
  examCtrl.abort()
  await examIter.return?.(undefined)

  vi.useFakeTimers()
  try {
    let calls = 0
    const mistakesRemote = {
      mistakes: vi.fn(async () => {
        calls++
        if (calls === 1) return { ok: false as const, error: new RemoteError('student/unavailable', 'temp', {}) }
        return { ok: true as const, value: { rows: [], cursor: 1, more: false } }
      }),
      mistakeImage: vi.fn(), mistakePreview: vi.fn(), examImage: vi.fn(),
    }
    const mistakeCtrl = new AbortController()
    const mistakeIter = mistakeProvider(mistakesRemote as never).open(mistakeAddress(session), { signal: mistakeCtrl.signal })
    const first = await mistakeIter.next()
    expect(first.value?.ok).toBe(false)
    const secondPromise = mistakeIter.next()
    await vi.advanceTimersByTimeAsync(3500)
    const second = await secondPromise
    expect(second.value).toEqual({ ok: true, value: { rows: [], links: [] } })
    mistakeCtrl.abort()
    await mistakeIter.return?.(undefined)
  } finally {
    vi.useRealTimers()
  }
})
