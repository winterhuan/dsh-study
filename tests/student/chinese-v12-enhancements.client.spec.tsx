// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DictationPlayer } from '../../src/student/client/dictation-player.tsx'
import { ChineseRubyText, hasConfirmedChinesePinyin, stripConfirmedChinesePinyin } from '../../src/student/client/knowledge/chinese-ruby.tsx'
import { ChineseWordbookPanel } from '../../src/student/client/chinese-wordbook-panel.tsx'
import { RecitationPractice } from '../../src/student/client/recitation-practice.tsx'
import { WritingPortfolio } from '../../src/student/client/writing-portfolio.tsx'
import { ExamPaper } from '../../src/student/client/exams-paper.tsx'
import { examEn } from '../../src/student/client/exams-copy.ts'
import { en as studentEn } from '../../src/student/client/locales.ts'
import type { ChineseWordEntry, ExamVersion, StudentSessionId } from '../../src/student/types.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const et = (key: keyof typeof examEn) => examEn[key]
const st = (key: keyof typeof studentEn) => studentEn[key]
const sessionId = 's-v12' as StudentSessionId
const digest = 'a'.repeat(64)
const indexDigest = 'b'.repeat(64)

describe('Chinese v1.2 UI enhancements', () => {
  it('adapts DictationPlayer defaults by learner grade and keeps Chinese answers hidden', () => {
    const questions: ExamVersion['questions'] = [{
      id: 'q1', kind: 'dictation', prompt: '看拼音写词：míng yuè', options: [], maxPoints: 10, acceptedAnswers: ['明月'],
      hint: '', normalizeSpaces: true, caseSensitive: false, rubric: '核对字形',
      audioPrompt: { kind: 'tts', text: '请听写：明月', showText: false },
      concepts: [{ bookId: 'zh-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '静夜思' }],
    }]
    const view = render(<DictationPlayer questions={questions} sessionId={sessionId} learnerGrade="二年级上册" t={et} />)
    expect(view.container.textContent).not.toContain('明月')
    expect((screen.getByLabelText(examEn.dictationPlayerRepeats) as HTMLSelectElement).value).toBe('3')
    expect((screen.getByLabelText(examEn.dictationPlayerPause) as HTMLSelectElement).value).toBe('10')

    view.rerender(<DictationPlayer questions={questions} sessionId={sessionId} learnerGrade="六年级下册" t={et} />)
    expect((screen.getByLabelText(examEn.dictationPlayerRepeats) as HTMLSelectElement).value).toBe('2')
    expect((screen.getByLabelText(examEn.dictationPlayerPause) as HTMLSelectElement).value).toBe('5')
  })

  it('renders confirmed inline Chinese pinyin as <ruby> and supports pinyin-free stripping', () => {
    const sample = '那是春天的眉毛（méi mao）吧？'
    expect(hasConfirmedChinesePinyin(sample)).toBe(true)
    expect(stripConfirmedChinesePinyin(sample)).toBe('那是春天的眉毛吧？')
    const view = render(<ChineseRubyText text={sample} showPinyin />)
    const rts = [...view.container.querySelectorAll('rt')].map(el => el.textContent)
    expect(rts).toEqual(['méi', 'mao'])
  })

  it('renders offline hanzi structure, lookalike and polyphone cards with grade-adapted review mode', async () => {
    const entries: ChineseWordEntry[] = [
      {
        id: 'w1', revision: 1, term: '晴', normalized: '晴', category: 'char-write', pinyin: 'qíng', meaning: '晴朗', note: '',
        sources: [{ bookId: 'zh-book', pageId: 'p1', lessonId: 'l1', contentSha256: digest, indexSha256: indexDigest }],
        createdAt: 1000, updatedAt: 1000,
      },
      {
        id: 'w2', revision: 1, term: '藏', normalized: '藏', category: 'polyphone', pinyin: 'cáng / zàng', meaning: 'cáng（躲藏）/ zàng（宝藏）', note: '',
        sources: [{ bookId: 'zh-book', pageId: 'p1', lessonId: 'l1', contentSha256: digest, indexSha256: indexDigest }],
        createdAt: 1000, updatedAt: 1000,
      },
    ]
    const actions = { command: vi.fn(async () => ({ entries })) }
    const useResource = (() => ({ status: 'live', value: { kind: 'catalog', books: [] } })) as never
    render(<ChineseWordbookPanel sessionId={sessionId} visible active useResource={useResource} actions={actions} learnerGrade="一年级下册" openExams={vi.fn()} notify={vi.fn()} t={st} />)
    expect(await screen.findByText(/左右结构/)).toBeTruthy()
    expect(screen.getByText(/有日天气晴/)).toBeTruthy()
    expect(screen.getByText(/cáng · 躲藏/)).toBeTruthy()
    expect(screen.getByRole('button', { name: studentEn.zhOpenDictationPaper })).toBeTruthy()
  })

  it('supports whole-passage keyword masking and records honest single-character peeks', async () => {
    const submit = vi.fn(async () => {})
    render(
      <RecitationPractice
        title="静夜思"
        segments={[{ id: 's1', text: '床前明月光，疑是地上霜。' }, { id: 's2', text: '举头望明月，低头思故乡。' }]}
        requestId="req-whole"
        contentSha256={digest}
        submit={submit}
        t={st}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: studentEn.reciteScopeWhole }))
    fireEvent.click(screen.getByRole('button', { name: studentEn.reciteMaskKeywords }))
    const blanks = screen.getAllByRole('button', { name: studentEn.recitePeekChar })
    expect(blanks.length).toBeGreaterThanOrEqual(4)
    fireEvent.click(blanks[0]!)
    fireEvent.click(blanks[1]!)
    fireEvent.change(screen.getByLabelText(studentEn.reciteWriteInput), { target: { value: '床前明月光' } })
    fireEvent.click(screen.getByRole('button', { name: studentEn.tutoringSend }))
    await waitFor(() => expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        source: { kind: 'recitation', requestId: 'req-whole', segmentId: '__whole__', contentSha256: digest },
        answer: '床前明月光（本次查看单字提示 2 处）',
      }),
      expect.any(String),
    ))
  })

  it('renders read-only Chinese writing draft-to-revision growth diff and shared exam passages', () => {
    const openSession = vi.fn()
    const view = render(
      <WritingPortfolio
        entries={[{
          id: 'zh:l1', title: '写话伴学 · 春天来了', bookId: 'zh-book', lessonId: 'l1',
          firstDraft: '春天花开了。', latestDraft: '春天桃花露出了笑脸。', draftCount: 2, firstAt: 1000, latestAt: 2000, sessionId,
        }]}
        openSession={openSession}
        t={st}
      />,
    )
    expect(view.container.querySelector('del')?.textContent).toBe('开')
    expect(view.container.querySelector('ins')?.textContent).toContain('桃')
    fireEvent.click(screen.getByRole('button', { name: studentEn.writingOpenSession }))
    expect(openSession).toHaveBeenCalledWith(sessionId)

    const passageVersion: ExamVersion = {
      paperId: 'p-read', title: '阅读题组', subject: 'chinese', bookId: 'zh-book', firstMode: 'paper', scopeTitle: '静夜思',
      rules: { kind: 'exam', feedback: 'after-submit', timeLimitMinutes: null, hintsAllowed: false },
      passages: [{ id: 'pas-1', title: '静夜思选段', content: '床前明月光，疑是地上霜。' }],
      questions: [
        { id: 'q1', kind: 'short-answer', passageId: 'pas-1', prompt: '第一问', options: [], maxPoints: 5, acceptedAnswers: ['明月'], hint: '', normalizeSpaces: true, caseSensitive: false, rubric: '要点', concepts: [{ bookId: 'zh-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '静夜思' }] },
        { id: 'q2', kind: 'short-answer', passageId: 'pas-1', prompt: '第二问', options: [], maxPoints: 5, acceptedAnswers: ['霜'], hint: '', normalizeSpaces: true, caseSensitive: false, rubric: '要点', concepts: [{ bookId: 'zh-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '静夜思' }] },
      ],
      totalPoints: 10,
    }
    const paperView = render(<ExamPaper version={passageVersion} t={et} />)
    expect(paperView.container.querySelectorAll('[data-exam-passage="pas-1"]')).toHaveLength(1)
    expect(paperView.container.textContent).toContain(examEn.sheetPassageContinued)
  })
})
