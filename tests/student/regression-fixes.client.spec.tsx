import { PartialArguments } from '@deepseek-ai/dsh-util-values'
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { WidgetCard } from '../../src/client/WidgetCard.tsx'
import { StreamingWidgetPreview } from '../../src/client/StreamingWidgetPreview.tsx'
import { HEIGHT_EVENT_TYPE } from '../../src/client/shell.ts'
import { ListeningPractice } from '../../src/student/client/listening-practice.tsx'
import { LearningProfile } from '../../src/student/client/learning-profile.tsx'
import { MistakePreview, MistakeSources } from '../../src/student/client/mistakes-source.tsx'
import { JevSettings } from '../../src/student/client/jev-settings.tsx'
import { TtsSettings } from '../../src/student/client/tts-settings.tsx'
import { CompanionStage } from '../../src/student/client/companion/CompanionStage.tsx'
import { clearCompanionBus, updateCompanionPrefs } from '../../src/student/client/companion/companion-bus.ts'
import { createCompanionSpeechPlayer } from '../../src/student/client/companion/speech-player.ts'
import { examAddress, examProvider } from '../../src/student/client/exams-resource.ts'
import { mistakeAddress, mistakeProvider } from '../../src/student/client/mistakes-resource.ts'
import { ExamsPage } from '../../src/student/client/exams-view.tsx'
import { registerTutoringAudio } from '../../src/student/client/tutoring-audio.tsx'
import { markAudioAutoOpen } from '../../src/student/client/auto-open.ts'
import { en, type Translate } from '../../src/student/client/locales.ts'
import { en as mistakeEn } from '../../src/student/client/mistakes-copy.ts'
import { en as settingsEn } from '../../src/student/client/openmaic-settings-copy.ts'
import { examEn } from '../../src/student/client/exams-copy.ts'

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

it('renders StreamingWidgetPreview while openmaic_widget HTML streams', () => {
  const listeners = new Set<() => void>()
  let tools = [{ root: { phase: 'preparing', name: 'openmaic_widget', args: PartialArguments.fromText('{"html":"<div>hello') } }]
  const source = {
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    getSnapshot: () => tools,
  }
  const state = { views: new Map([['chat', { timeline: { turnOrder: [1] }, nodes: { turnDataSource: () => source } }]]) }
  render(<StreamingWidgetPreview useConversation={(sel: (s: typeof state) => unknown) => sel(state) as never} t={t} {...({} as never)} />)
  expect(screen.getByText('<div>hello')).toBeTruthy()
  act(() => {
    tools = [{ root: { phase: 'preparing', name: 'openmaic_widget', args: PartialArguments.fromText('{"html":"<div>hello world') } }]
    for (const listener of listeners) listener()
  })
  expect(screen.getByText('<div>hello world')).toBeTruthy()
  act(() => { tools = []; for (const listener of listeners) listener() })
  expect(screen.queryByText('<div>hello world')).toBeNull()
})

it('renders MistakePreview and MistakeSources with zoom and whole-photo crop action', () => {
  const session = SessionId('main')
  const batch = { id: 'b1', title: 'Unit 1 Quiz', subject: 'math' as const, date: '2026-12-12', closed: false, pages: [{ id: 'p1', sha256: 'a'.repeat(64), mediaType: 'image/png' as const, width: 400, height: 600, state: 'ready' as const, error: '', requestId: '' }] }
  const q = { id: 'q1', batchId: 'b1', number: '1', stem: '2+2', answer: '5', reference: '4', note: '', judgment: 'wrong' as const, grading: 'parent' as const, confirmed: false, regions: [{ pageId: 'p1', x: 0.1, y: 0.1, width: 0.5, height: 0.3 }], links: [] }
  const useResource = vi.fn(() => ({ status: 'live' as const, value: { rows: [], links: [], image: { data: 'AAAA', mediaType: 'image/png' } } }))
  const onRegions = vi.fn()
  const mt = (key: keyof typeof mistakeEn) => mistakeEn[key]

  render(<>
    <MistakePreview session={session} batch={batch} q={q} useResource={useResource as never} active={true} t={mt} />
    <MistakeSources session={session} batch={batch} regions={q.regions} onRegions={onRegions} useResource={useResource as never} active={true} t={mt} />
  </>)
  fireEvent.click(screen.getByRole('button', { name: mistakeEn.wholePhoto }))
  expect(onRegions).toHaveBeenCalledWith([{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }])
})

it('shows configured state after saving Jev and TTS API keys', async () => {
  const st = (key: keyof typeof settingsEn) => settingsEn[key]
  const jevForm = { state: { status: 'ready' as const, value: { textbooks: { jevBaseUrl: 'https://api.typesafe.ai' } }, base: {}, user: {}, revision: 1, writable: true }, mutate: vi.fn(async () => true) }
  render(<JevSettings form={jevForm} t={st} notify={() => {}} />)
  fireEvent.change(screen.getByLabelText(settingsEn.jevApiKey), { target: { value: 'secret-jev' } })
  fireEvent.click(screen.getByRole('button', { name: settingsEn.jevSave }))
  await waitFor(() => expect(screen.getByText(settingsEn.configured)).toBeTruthy())

  cleanup()
  const ttsForm = { state: { status: 'ready' as const, value: { tts: { mode: 'external', baseUrl: 'https://tts.example', model: 'tts-1' } }, base: {}, user: {}, revision: 1, writable: true }, mutate: vi.fn(async () => true) }
  render(<TtsSettings form={ttsForm} t={st} notify={() => {}} />)
  fireEvent.change(screen.getByLabelText(settingsEn.ttsApiKey), { target: { value: 'secret-tts' } })
  fireEvent.click(screen.getByRole('button', { name: settingsEn.ttsSave }))
  await waitFor(() => expect(screen.getAllByText(settingsEn.configured).length).toBeGreaterThanOrEqual(1))
})

it('keeps 2D fallback mouth sync working when 3D avatar falls back', async () => {
  clearCompanionBus()
  updateCompanionPrefs({ renderMode: '3d', placement: 'sidebar', collapsed: false })
  const origWebGL = (globalThis as Record<string, unknown>).WebGLRenderingContext
  ;(globalThis as Record<string, unknown>).WebGLRenderingContext = undefined
  try {
    render(
      <CompanionStage
        sessionId="main"
        visible={true}
        working={false}
        pendingRewards={0}
        showOnboarding={false}
        onAction={() => {}}
        t={t}
      />,
    )
    // In jsdom without WebGL, LazyThreeCompanionAvatar falls back to SvgCompanionAvatar cleanly without crashing.
    await waitFor(() => expect(screen.getByRole('region', { name: en.compTitle })).toBeTruthy())
  } finally {
    ;(globalThis as Record<string, unknown>).WebGLRenderingContext = origWebGL
  }
})

it('preserves dirty exam drafts (including reverting to prior value) across 3s polling and submits only dirty questions', async () => {
  const sessionId = SessionId('main')
  const concept = { bookId: 'b1', indexSha256: 'a'.repeat(64), conceptId: 'c1', conceptTitle: 'Add', lessonId: 'l1', pageId: 'p1', contentSha256: 'b'.repeat(64) }
  const version = {
    paperId: 'p1', title: 'Math Quiz', subject: 'math' as const, bookId: 'b1', firstMode: 'online' as const, scopeTitle: 'Unit 1',
    rules: { kind: 'quiz' as const, feedback: 'after-submit' as const, hintsAllowed: false, timeLimitMinutes: null }, totalPoints: 10,
    questions: [
      { id: 'q1', kind: 'fill' as const, prompt: '1+1=?', options: [], acceptedAnswers: ['2'], hint: '', maxPoints: 5, rubric: '2', normalizeSpaces: true, caseSensitive: false, concepts: [concept] },
      { id: 'q2', kind: 'fill' as const, prompt: '2+2=?', options: [], acceptedAnswers: ['4'], hint: '', maxPoints: 5, rubric: '4', normalizeSpaces: true, caseSensitive: false, concepts: [concept] },
    ],
  }
  const initialAttempt = {
    id: 'att-1', paperId: 'p1', versionId: 'v1', code: 'CODE1', expectedPageCount: 1, versionNumber: 1, title: 'Math Quiz', subject: 'math' as const, scopeTitle: 'Unit 1',
    mode: 'online' as const, state: 'in-progress' as const, startedAt: Date.now(),
    hintedQuestionIds: [], answers: [{ questionId: 'q1', response: '2', hintCount: 0, updatedAt: 1 }],
    review: [], photos: [], rowRevision: 1,
  }
  let polledAttempts = [initialAttempt]
  const command = vi.fn(async (_sid: unknown, req: { action: string; answer?: { questionId: string; response: string } }) => {
    if (req.action === 'get-attempt') return initialAttempt
    if (req.action === 'get-version') return { paperId: 'p1', versionId: 'v1', versionNumber: 1, sealed: true, version, revision: 1 }
    if (req.action === 'answer') return { ...initialAttempt, rowRevision: 3, answers: [{ questionId: req.answer!.questionId, response: req.answer!.response, hintCount: 0, updatedAt: 2 }] }
    if (req.action === 'submit') return { ...initialAttempt, state: 'review', rowRevision: 4, review: [{ questionId: 'q1', response: '2', status: 'correct', score: 5, reason: '' }, { questionId: 'q2', response: '', status: 'blank', score: 0, reason: '' }] }
    return { papers: [], attempts: polledAttempts }
  })
  const sessionList = [{ id: sessionId, cwd: '/ws', projectionValues: { agentPreset: 'student' } }]
  const useSessions = (selector: (state: { ids: typeof sessionId[]; byId: Record<string, typeof sessionList[0]> }) => unknown) => selector({ ids: [sessionId], byId: { [sessionId]: sessionList[0]! } })
  const useNavigation = <T,>(selector: (value: { attemptId: string; sequence: number }) => T) => selector({ attemptId: 'att-1', sequence: 1 })
  const useResource = (address: string) => {
    if (address.includes('student-exams')) return { status: 'live' as const, value: { papers: [], attempts: polledAttempts } }
    return { status: 'live' as const, value: { kind: 'catalog' as const, books: [] } }
  }
  const et = (key: keyof typeof examEn) => examEn[key]
  const { rerender } = render(
    <ExamsPage
      useSessions={useSessions as never}
      useNavigation={useNavigation as never}
      useResource={useResource as never}
      examActions={{ command: command as never, generate: vi.fn(), pair: vi.fn(), image: vi.fn(), recognize: vi.fn() }}
      t={et}
      onMistakes={() => {}}
      onProfile={() => {}}
    />,
  )
  const inputs = await screen.findAllByLabelText(examEn.answerInput) as HTMLInputElement[]
  expect(inputs[0]!.value).toBe('2')
  // User edits q1 from '2' -> '9' -> back to '2' before poll arrives with stale remote '9'.
  fireEvent.change(inputs[0]!, { target: { value: '9' } })
  fireEvent.change(inputs[0]!, { target: { value: '2' } })
  polledAttempts = [{ ...initialAttempt, rowRevision: 2, answers: [{ questionId: 'q1', response: '9', hintCount: 0, updatedAt: 2 }] }]
  rerender(
    <ExamsPage
      useSessions={useSessions as never}
      useNavigation={useNavigation as never}
      useResource={useResource as never}
      examActions={{ command: command as never, generate: vi.fn(), pair: vi.fn(), image: vi.fn(), recognize: vi.fn() }}
      t={et}
      onMistakes={() => {}}
      onProfile={() => {}}
    />,
  )
  // Local reverted value '2' must survive polling update carrying remote '9'.
  expect((screen.getAllByLabelText(examEn.answerInput)[0] as HTMLInputElement).value).toBe('2')

  // Clicking submit with q2 blank must not send an 'answer' RPC for untouched blank q2.
  command.mockClear()
  fireEvent.click(screen.getByRole('button', { name: examEn.submit }))
  fireEvent.click(await screen.findByRole('button', { name: examEn.submitConfirm }))
  await waitFor(() => expect(command).toHaveBeenCalledWith(sessionId, expect.objectContaining({ action: 'submit' })))
  const answeredIds = command.mock.calls.filter(call => call[1].action === 'answer').map(call => call[1].answer?.questionId)
  expect(answeredIds).not.toContain('q2')
})

it('auto-loads TutoringAudio once and guards against stale transcript responses', async () => {
  const sessionId = SessionId('main')
  let capturedComponent: ((props: Record<string, unknown>) => unknown) | undefined
  let capturedInject: (() => Record<string, unknown>) | undefined
  let resolveFirst!: (value: { ok: true; value: null }) => void
  const firstTranscript = new Promise<{ ok: true; value: null }>(resolve => { resolveFirst = resolve })
  let calls = 0
  const fakeCtx = {
    slots: {
      inject: (_slot: string, fn: () => unknown) => fn(),
      register: (meta: { inject: () => Record<string, unknown> }, comp: (props: Record<string, unknown>) => unknown) => {
        capturedInject = meta.inject
        capturedComponent = comp
        return () => {}
      },
    },
    remote: {
      student: {
        checkReading: vi.fn(),
        tutoringReceipt: vi.fn(async () => ({ ok: true as const, value: false })),
        learningTranscript: vi.fn(async () => {
          calls += 1
          if (calls === 1) return firstTranscript
          return { ok: true as const, value: null }
        }),
        answerTutoring: vi.fn(async () => ({ ok: true as const })),
      },
    },
    layout: { selectPanel: vi.fn() },
  }
  registerTutoringAudio(fakeCtx as never, vi.fn(async () => ({ mode: 'browser' as const })))
  expect(capturedComponent).toBeDefined()
  markAudioAutoOpen('rpc-auto-1')
  const Comp = capturedComponent as React.ComponentType<Record<string, unknown>>
  const injected = capturedInject!()
  const source = { rpcId: 'rpc-auto-1', studentLearning: { title: 'Unit 1' }, studentAudio: { bookId: 'b1', audioId: 'a1', sha256: 'a'.repeat(64) } }
  const useResource = () => ({ status: 'live' as const, value: { kind: 'audio' as const, mediaType: 'audio/wav', data: 'UklGRg==' } })

  const { unmount } = render(<Comp {...injected} source={source} sessionId={sessionId} useSessions={() => '/books'} useResource={useResource} t={t} />)
  await waitFor(() => expect(calls).toBe(1))
  // Unmounting before the transcript promise resolves must not trigger state errors.
  unmount()
  resolveFirst({ ok: true, value: null })
  await Promise.resolve()
})
