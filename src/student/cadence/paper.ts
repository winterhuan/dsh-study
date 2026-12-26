/** Deterministic zero-LLM review paper builder combining period mistakes and companion workbook exercises. */
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { Mistake } from '../mistakes/schema.ts'
import { examVersionSchema, inferExamQuestionKind, SUBJECT_ANSWER_RULES, type ExamConcept, type ExamQuestion, type ExamVersion } from '../exams/schema.ts'
import type { WorkbookPage, WorkbookQuestion } from '../workbooks/schema.ts'
import type { CadencePaperRequest, CadencePeriod } from './schema.ts'

const PERIOD_LABELS: Record<CadencePeriod, string> = { daily: '每晚复盘', weekly: '周末复盘', monthly: '月末复盘' }
const SUBJECT_LABELS = { math: '数学', chinese: '语文', english: '英语' } as const
const DEFAULT_HINTS = {
  math: '先圈画已知条件和运算符号，列式后再验算一遍',
  chinese: '先读清题目要求，注意字形、拼音声调和语句通顺',
  english: '先读懂句意，注意单词拼写、单复数和句首大写',
} as const

function resolveConceptForLesson(book: KnowledgeBook, lessonId?: string, conceptId?: string, pageId?: string): ExamConcept | undefined {
  const index = book.index!
  const concept = (conceptId ? index.concepts.find(c => c.id === conceptId) : undefined)
    ?? (lessonId ? index.concepts.find(c => c.sources.some(s => s.lessonId === lessonId)) : undefined)
    ?? (pageId ? index.concepts.find(c => c.sources.some(s => s.pageId === pageId)) : undefined)
    ?? (pageId ? index.concepts.find(c => c.sources.some(s => s.pageId === pageId)) : undefined)
  if (!concept) return undefined
  const src = (lessonId ? concept.sources.find(s => s.lessonId === lessonId) : undefined) ?? (pageId ? concept.sources.find(s => s.pageId === pageId) : undefined)
  if (!src) return undefined
  const page = book.pages.find(p => p.id === (pageId ?? src.pageId))
  return {
    bookId: book.book.id, indexSha256: index.review.candidateSha256, lessonId: src.lessonId,
    conceptId: concept.id, conceptTitle: concept.name,
    ...(page?.id ? { pageId: page.id } : {}), ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
  }
}

/** One confirmed mistake candidate eligible for a cadence review paper. */
export interface CadencePaperMistakeSource { mistake: Mistake; sourceTitle: string }

/** One transcribed workbook question eligible for a cadence review paper. */
export interface CadencePaperWorkbookSource { page: WorkbookPage; workbookTitle: string; question: WorkbookQuestion }

/** Build a validated ExamVersion draft from period mistakes (prioritized) and companion workbook questions. */
export function buildCadenceReviewPaper(
  request: CadencePaperRequest,
  book: KnowledgeBook,
  mistakeItems: readonly CadencePaperMistakeSource[],
  workbookItems: readonly CadencePaperWorkbookSource[],
): ExamVersion {
  if (!book.index || book.indexState !== 'current') throw new Error('请先启用已确认目录的教材后再生成复习卷')
  const { subject } = request
  const maxQuestions = Math.min(20, Math.max(1, request.maxQuestions))
  const questions: ExamQuestion[] = []
  const seenPrompts = new Set<string>()
  const normalizeKey = (text: string) => text.normalize('NFKC').replace(/\s+/gu, '').toLowerCase().slice(0, 120)

  const candidates = [
    ...mistakeItems.map(item => {
      const link = item.mistake.links.find(l => l.bookId === book.book.id) ?? item.mistake.links[0]
      return {
        prompt: item.mistake.stem,
        reference: item.mistake.reference,
        hint: item.mistake.note.trim() ? `易错提醒：${item.mistake.note.trim().slice(0, 200)}` : DEFAULT_HINTS[subject],
        emptyRefNote: '请家长在封版前核对补充标准答案。',
        sourceLabel: `错题本 · ${item.sourceTitle}`,
        concept: () => resolveConceptForLesson(book, link?.lessonId, link?.conceptId, link?.pageId),
      }
    }),
    ...workbookItems.map(item => ({
      prompt: item.question.prompt,
      reference: item.question.reference,
      hint: DEFAULT_HINTS[subject],
      emptyRefNote: '来自配套练习册原题，请家长按需核对标准答案。',
      sourceLabel: `${item.workbookTitle} · 第 ${item.page.number} 页 ${item.question.number}`,
      concept: () => resolveConceptForLesson(book, item.page.lessons[0]),
    })),
  ]

  for (const item of candidates) {
    if (questions.length >= maxQuestions) break
    const prompt = item.prompt.trim().slice(0, 4000)
    if (!prompt) continue
    const key = normalizeKey(prompt)
    if (seenPrompts.has(key)) continue
    seenPrompts.add(key)
    const ref = item.reference.trim()
    const acceptedAnswers = ref ? ref.split(/\r?\n|\s*\/\s*/u).map(s => s.trim().slice(0, 400)).filter(Boolean).slice(0, 10) : ['[待家长核对标准答案]']
    questions.push({
      id: `c${questions.length + 1}`,
      kind: inferExamQuestionKind(subject, prompt, ref),
      prompt, options: [], maxPoints: 10,
      acceptedAnswers: acceptedAnswers.length ? acceptedAnswers : ['[待家长核对标准答案]'],
      hint: item.hint, normalizeSpaces: true, caseSensitive: false,
      answerRules: { ...SUBJECT_ANSWER_RULES[subject] },
      rubric: `${ref ? `参考答案：${ref}。` : item.emptyRefNote}来源：${item.sourceLabel}`.slice(0, 2000),
      concepts: item.concept() ? [item.concept()!] : [],
    })
  }

  if (!questions.length) {
    throw new Error(`当前${PERIOD_LABELS[request.period]}暂无可用的${SUBJECT_LABELS[subject]}错题或练习册题目，请先完成对应课节的学习或练习`)
  }
  const periodLabel = PERIOD_LABELS[request.period]
  const title = request.title?.trim() || `${SUBJECT_LABELS[subject]}${periodLabel}卷 · ${request.windowKey}`
  const totalPoints = Math.round(questions.reduce((acc, q) => acc + q.maxPoints, 0) * 100) / 100
  return examVersionSchema.parse({
    paperId: request.paperId, title: title.slice(0, 160), subject, bookId: book.book.id, firstMode: request.firstMode,
    scopeTitle: `${periodLabel}（${request.windowKey} · 共 ${questions.length} 题）`,
    rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
    questions, totalPoints,
  })
}
