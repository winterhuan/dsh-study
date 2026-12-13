// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { KnowledgeContent } from '../../src/student/client/knowledge/library.tsx'
import { en as knowledgeEn } from '../../src/student/client/knowledge/copy.ts'
import { en as studentEn } from '../../src/student/client/locales.ts'
import { examEn } from '../../src/student/client/exams-copy.ts'
import { ExamPaper } from '../../src/student/client/exams-paper.tsx'
import { ExamDraftEditor } from '../../src/student/client/exams-setup.tsx'
import { MathNotebookPanel } from '../../src/student/client/math-notebook-panel.tsx'
import { MathSymbolBar } from '../../src/student/client/math-symbol-bar.tsx'
import { MathDiagramSvg } from '../../src/student/client/math-diagram-svg.tsx'
import { MathColumnCalcInput } from '../../src/student/client/math-column-calc.tsx'
import { MATH_DIAGRAM_PRESETS } from '../../src/student/exams/math-diagram.ts'
import { parseColumnArithmetic } from '../../src/student/exams/column-calc.ts'
import { TutoringAnswerForm } from '../../src/student/client/tutoring-answer.tsx'
import { LearningProfile } from '../../src/student/client/learning-profile.tsx'
import { buildDeterministicMentalMathDraft } from '../../src/student/exams/mental-math.ts'
import type { ExamConcept, ExamVersion, KnowledgeBook, LearningProfileView, MathNotebookEntry, StudentSessionId } from '../../src/student/types.ts'
import { useRef, useState } from 'react'

afterEach(() => { cleanup(); vi.restoreAllMocks(); window.localStorage.clear() })

const sessionId = 'session-math' as StudentSessionId
const kt = (key: keyof typeof knowledgeEn) => knowledgeEn[key]
const st = (key: keyof typeof studentEn) => studentEn[key]
const et = (key: keyof typeof examEn) => examEn[key]
const digest = 'a'.repeat(64)
const indexDigest = 'b'.repeat(64)

function mathBook(): KnowledgeBook {
  return {
    book: { format: 1, id: 'math-book', title: '数学三年级上', subject: 'math', expectedPages: 1, revision: 1, enabled: true },
    pages: [{ id: 'p1', position: 1, printedPage: '12', status: 'confirmed', revision: 1, hasContent: true, contentSha256: digest }],
    indexState: 'current',
    index: {
      format: 1,
      bookId: 'math-book',
      pages: [{ id: 'p1', position: 1, sha256: digest, contentPath: 'p1.md', contentSha256: digest }],
      lessons: [{ id: 'l1', unit: '第三单元', title: '长方形的周长', supplemental: false, pageIds: ['p1'] }],
      concepts: [{ id: 'c1', name: '周长公式', definition: '封闭图形一周的长度', example: '(6+4)×2=20', foundation: '加法与乘法', sources: [{ pageId: 'p1', lessonId: 'l1' }], related: [] }],
      review: { model: 'jev', candidateSha256: indexDigest, at: '2026-01-01T00:00:00Z', requests: [], minimumScore: 1, threshold: 0.8 },
    },
  }
}

const sampleConcept: ExamConcept = {
  bookId: 'math-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '周长公式', pageId: 'p1', contentSha256: digest,
}

function SymbolHarness() {
  const ref = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('34')
  return <div>
    <input ref={ref} aria-label="expr" value={value} onChange={e => setValue(e.target.value)} />
    <MathSymbolBar targetRef={ref} value={value} onChange={setValue} toggleLabel="Symbols" toolbarLabel="Math toolbar" />
  </div>
}

describe('Math client UI: symbol bar, work attachment, reader masking, exams, notebook and profile', () => {
  it('inserts math symbols at the active cursor position', () => {
    render(<SymbolHarness />)
    const input = screen.getByLabelText('expr') as HTMLInputElement
    input.setSelectionRange(1, 1)
    fireEvent.click(screen.getByRole('button', { name: 'Symbols' }))
    fireEvent.click(screen.getByRole('button', { name: '×' }))
    expect(input.value).toBe('3×4')
  })

  it('submits tutoring answers with an uploaded math work photo and math symbol insertion', async () => {
    const submit = vi.fn(async () => {})
    const { container } = render(
      <TutoringAnswerForm callId="call-m1" submit={submit} t={st}>
        <div>Card</div>
      </TutoringAnswerForm>,
    )
    fireEvent.click(screen.getByRole('button', { name: studentEn.mathSymbolsToggle }))
    fireEvent.click(screen.getByRole('button', { name: '÷' }))
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], 'work.png', { type: 'image/png' })
    fireEvent.change(fileInput, { target: { files: [pngFile] } })
    await waitFor(() => expect(screen.getByAltText(studentEn.mathWorkPhotoPreview)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: studentEn.tutoringSend }))
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    const sent = submit.mock.calls[0]![0]
    expect(sent.answer).toBe('÷')
    expect(sent.workImage?.mediaType).toBe('image/png')
  })

  it('renders math reader with folded exercises, worked-example masking and step/variant tutoring buttons', async () => {
    const startTutoring = vi.fn(async () => {})
    const mathNotebook = { command: vi.fn(async () => ({ entry: undefined })) }
    const markdown = '## 例题\n长 6 厘米、宽 4 厘米的长方形周长是多少？\n\n解答：(6 + 4) × 2 = 20 厘米\n\n## 做一做\n计算周长'
    const useResource = (() => ({ status: 'live', value: { kind: 'page', markdown } })) as never
    render(
      <KnowledgeContent
        books={[mathBook()]}
        sessionId={sessionId}
        useResource={useResource}
        startTutoring={startTutoring}
        mathNotebook={mathNotebook}
        t={kt}
        refresh={0}
        retry={() => {}}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '数学三年级上' }))
    expect(await screen.findByText(knowledgeEn.mathExampleStep)).toBeTruthy()
    expect(screen.getByText(knowledgeEn.mathVariantPractice)).toBeTruthy()
    expect(screen.getByText(/Practice & extension sections/)).toBeTruthy()

    // Toggle worked-example solution masking.
    fireEvent.click(screen.getByRole('button', { name: knowledgeEn.mathMaskSolutions }))
    expect(await screen.findByText(/Reveal masked solutions \(1\)/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: knowledgeEn.mathExampleStep }))
    await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, expect.objectContaining({ kind: 'math-example', bookId: 'math-book', lessonId: 'l1' }), expect.any(String)))
  })

  it('renders compact 3-column mental-math sheets, alignment grids, word boxes and arithmetic draft warnings', () => {
    const mental = buildDeterministicMentalMathDraft({
      paperId: 'p-mental', title: '口算练习', bookId: 'math-book', scopeTitle: '第三单元', firstMode: 'paper',
      rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: 5, hintsAllowed: true },
      template: 'add-sub-20', count: 12, totalPoints: 60, seed: 7,
    }, sampleConcept)
    const { container, rerender } = render(<ExamPaper version={mental} t={et} />)
    expect(container.querySelector('[data-exam-layout="mental"]')).toBeTruthy()
    expect(container.querySelectorAll('[data-exam-print-page]')).toHaveLength(1)

    const mixed: ExamVersion = {
      paperId: 'p-mixed', title: '单元测验', subject: 'math', bookId: 'math-book', firstMode: 'paper', scopeTitle: '第三单元',
      rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
      questions: [
        { id: 'q1', kind: 'written-calculation', prompt: '竖式计算 $27 + 15 =$', options: [], maxPoints: 10, acceptedAnswers: ['40'], hint: '', normalizeSpaces: true, caseSensitive: false, rubric: '27+15=42', concepts: [sampleConcept] },
        { id: 'q2', kind: 'word-problem', prompt: '买 3 支笔每支 4 元共几元？', options: [], maxPoints: 10, acceptedAnswers: ['12元'], hint: '', normalizeSpaces: true, caseSensitive: false, rubric: '3×4=12', concepts: [sampleConcept] },
      ],
      totalPoints: 20,
    }
    rerender(<ExamPaper version={mixed} t={et} />)
    expect(container.querySelector('[data-exam-answer="grid"]')).toBeTruthy()
    expect(container.querySelector('[data-exam-answer="word"]')).toBeTruthy()

    cleanup()
    const editor = render(<ExamDraftEditor version={mixed} book={mathBook()} change={() => {}} t={et} />)
    const alertEl = editor.container.querySelector('[role="alert"]')
    expect(alertEl?.textContent).toContain(examEn.mathDraftWarnTitle)
    expect(screen.getAllByText(examEn.ruleMathOperators)).toHaveLength(2)
    expect(screen.getAllByText(examEn.ruleFractionDecimal)).toHaveLength(2)
  })

  it('lists math notebook entries, starts mode-selected review and renders descriptive math profile summary', async () => {
    const entry: MathNotebookEntry = {
      id: 'mn1', revision: 1, title: '长方形周长', normalized: '长方形周长', category: 'formula',
      expression: '$C = (a + b) \\times 2$', example: '(6+4)×2=20', note: '',
      sources: [{ bookId: 'math-book', pageId: 'p1', lessonId: 'l1', indexSha256: indexDigest, contentSha256: digest }],
      createdAt: 1, updatedAt: 1,
    }
    const startTutoring = vi.fn(async () => {})
    const actions = { command: vi.fn(async () => ({ entries: [entry] })) }
    const useResource = (() => ({ status: 'live', value: { kind: 'catalog', books: [mathBook()] } })) as never
    render(
      <MathNotebookPanel
        useResource={useResource}
        sessionId={sessionId}
        visible
        active
        actions={actions}
        startTutoring={startTutoring}
        notify={() => {}}
        t={st}
        states={{ mn1: 'weak' }}
      />,
    )
    expect(await screen.findByText('长方形周长')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: studentEn.mathModeFlaw }))
    fireEvent.click(screen.getByRole('button', { name: studentEn.wordsDailyStart }))
    await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, expect.objectContaining({ kind: 'math-notebook', mode: 'flaw', entryIds: ['mn1'] }), expect.any(String)))

    const profile: LearningProfileView = {
      profile: { revision: 1, fields: { name: '琪琪', grade: '三年级', progress: '', goal: '' }, notes: [], lastCourseId: null },
      topics: [], evidence: [], total: 0, offset: 0, partial: false,
      rewards: { settings: { theme: 'star', goal: '', agreement: '', revision: 1 }, total: 0, pendingTotal: 0, unlocked: [], history: [], agreementCount: 0, page: 0, hasMore: false },
      math: {
        practiceAttempts: 7, practiceLessons: 3, notebook: 4,
        notebookByCategory: { formula: 2, unit: 1, method: 1, pitfall: 0 },
        mistakeTags: { calculation: 3, 'reading-condition': 2 },
      },
    }
    render(
      <LearningProfile
        sessionId={sessionId}
        data={profile}
        available
        actions={{ update: vi.fn(), openSession: vi.fn() }}
        topicId=""
        selectTopic={() => {}}
        page={0}
        setPage={() => {}}
        practice={vi.fn()}
        openCourse={() => {}}
        notify={() => {}}
        t={st}
      />,
    )
    const card = screen.getByLabelText(studentEn.wbMath)
    expect(card.textContent).toContain('7 practice & exam answers · 3 lessons')
    expect(card.textContent).toContain('4 formula/method entries')
    expect(card.textContent).toContain('Calculation slip 3')
    expect(card.textContent).toContain('Missed condition 2')
  })

  it('renders all six deterministic SVG math diagrams, interactive column arithmetic and profile prerequisites', () => {
    for (const preset of Object.values(MATH_DIAGRAM_PRESETS)) {
      const { container, unmount } = render(<MathDiagramSvg diagram={preset} />)
      expect(container.querySelector(`[data-math-diagram="${preset.kind}"]`)).toBeTruthy()
      unmount()
    }

    const problem = parseColumnArithmetic('列竖式计算：70 - 26 =')!
    const onChange = vi.fn()
    render(<MathColumnCalcInput problem={problem} value="" onChange={onChange} markHint="Column" />)
    fireEvent.click(screen.getByRole('button', { name: '十退位点' }))
    fireEvent.change(screen.getByLabelText('个位数字'), { target: { value: '4' } })
    expect(onChange).toHaveBeenCalled()

    const practice = vi.fn(async () => {})
    const prereqTopic = { id: 't-pre', title: '两位数数位组成', lessonTitle: '不退位减法', subject: 'math', status: 'unknown' as const, evidenceCount: 0, latestAt: null, selection: { kind: 'passage' as const, bookId: 'math-book', lessonId: 'l1', indexSha256: indexDigest } }
    const weakTopic = {
      id: 't-cur', title: '退位减法竖式', lessonTitle: '退位减法', subject: 'math', status: 'weak' as const, evidenceCount: 1, latestAt: 1000,
      selection: { kind: 'passage' as const, bookId: 'math-book', lessonId: 'l1', indexSha256: indexDigest },
      prerequisites: [{ topicId: 't-pre', title: '两位数数位组成', lessonTitle: '不退位减法', status: 'unknown' as const, selectable: true }],
    }
    const profile: LearningProfileView = {
      profile: { revision: 1, fields: { name: '琪琪', grade: '二年级', progress: '', goal: '' }, notes: [], lastCourseId: null },
      topics: [weakTopic, prereqTopic], evidence: [], total: 1, offset: 0, partial: false,
      rewards: { settings: { theme: 'star', goal: '', agreement: '', revision: 1 }, total: 0, pendingTotal: 0, unlocked: [], history: [], agreementCount: 0, page: 0, hasMore: false },
    }
    cleanup()
    render(<LearningProfile sessionId={sessionId} data={profile} available actions={{ update: vi.fn(), openSession: vi.fn() }} topicId="" selectTopic={() => {}} page={0} setPage={() => {}} practice={practice} openCourse={() => {}} notify={() => {}} t={st} />)
    fireEvent.click(screen.getByRole('button', { name: `${studentEn.wbPrereqPractice}：两位数数位组成` }))
    expect(practice).toHaveBeenCalledWith(prereqTopic)
  })
})
