/** Deterministic zero-LLM review paper builder combining period mistakes and companion workbook exercises. */
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { Mistake } from '../mistakes/schema.ts'
import { examVersionSchema, type ExamConcept, type ExamQuestion, type ExamVersion } from '../exams/schema.ts'
import type { WorkbookPage, WorkbookQuestion } from '../workbooks/schema.ts'
import type { CadencePaperRequest, CadencePeriod } from './schema.ts'

const PERIOD_LABELS: Record<CadencePeriod, string> = {
  daily: '每晚复盘',
  weekly: '周末复盘',
  monthly: '月末复盘',
}

const SUBJECT_LABELS = {
  math: '数学',
  chinese: '语文',
  english: '英语',
} as const

const DEFAULT_RULES = {
  math: {
    caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false,
    normalizeMathOperators: true, normalizeTrailingZeros: true, normalizeRemainder: true, equivalentFractionDecimal: false, normalizeUnitAlias: false,
  },
  english: {
    caseSensitive: false, ignoreSpaces: true, ignorePunctuation: true, ignoreHyphen: true, contractionInsensitive: true,
    normalizeMathOperators: false, normalizeTrailingZeros: false, normalizeRemainder: false, equivalentFractionDecimal: false, normalizeUnitAlias: false,
  },
  chinese: {
    caseSensitive: false, ignoreSpaces: true, ignorePunctuation: true, ignoreHyphen: false, contractionInsensitive: false,
    normalizeMathOperators: false, normalizeTrailingZeros: false, normalizeRemainder: false, equivalentFractionDecimal: false, normalizeUnitAlias: false,
  },
} as const

function inferQuestionKind(subject: 'math' | 'chinese' | 'english', prompt: string, reference: string): ExamQuestion['kind'] {
  if (subject === 'math') {
    if (/竖式|脱式/u.test(prompt)) return 'written-calculation'
    if (prompt.length >= 28 || /问[:：]|一共|还剩|原来|多少[个盆米元只本页]/u.test(prompt)) return 'word-problem'
    return 'calculation'
  }
  if (subject === 'chinese') {
    if (/看拼音|拼一拼|听写/u.test(prompt)) return 'dictation'
    if (/默写|背诵/u.test(prompt)) return 'recitation'
    if (/_{2,}|（\s*）|\(\s*\)/u.test(prompt)) return 'fill'
    return 'short-answer'
  }
  if (/_{2,}|\(\s*\)|（\s*）/u.test(prompt)) return 'fill'
  if (reference.split(/\s+/u).filter(Boolean).length >= 5 || /仿写|改写|回答|write|answer/iu.test(prompt)) return 'short-answer'
  return 'fill'
}

function defaultHintFor(subject: 'math' | 'chinese' | 'english'): string {
  if (subject === 'math') return '先圈画已知条件和运算符号，列式后再验算一遍'
  if (subject === 'chinese') return '先读清题目要求，注意字形、拼音声调和语句通顺'
  return '先读懂句意，注意单词拼写、单复数和句首大写'
}

function resolveConceptForLesson(book: KnowledgeBook, lessonId?: string, conceptId?: string, pageId?: string): ExamConcept {
  const index = book.index!
  const concept = (conceptId ? index.concepts.find(c => c.id === conceptId) : undefined)
    ?? (lessonId ? index.concepts.find(c => c.sources.some(s => s.lessonId === lessonId)) : undefined)
    ?? (pageId ? index.concepts.find(c => c.sources.some(s => s.pageId === pageId)) : undefined)
    ?? index.concepts[0]
  if (!concept || !concept.sources.length) throw new Error('教材暂无已审核知识点，无法生成复习卷')
  const src = (lessonId ? concept.sources.find(s => s.lessonId === lessonId) : undefined) ?? concept.sources[0]!
  const page = book.pages.find(p => p.id === (pageId ?? src.pageId))
  return {
    bookId: book.book.id,
    indexSha256: index.review.candidateSha256,
    lessonId: src.lessonId,
    conceptId: concept.id,
    conceptTitle: concept.name,
    ...(page?.id ? { pageId: page.id } : {}),
    ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
  }
}

/** One confirmed mistake candidate eligible for a cadence review paper. */
export interface CadencePaperMistakeSource {
  mistake: Mistake
  sourceTitle: string
}

/** One transcribed workbook question eligible for a cadence review paper. */
export interface CadencePaperWorkbookSource {
  page: WorkbookPage
  workbookTitle: string
  question: WorkbookQuestion
}

/** Build a validated ExamVersion draft from period mistakes (prioritized) and companion workbook questions. */
export function buildCadenceReviewPaper(
  request: CadencePaperRequest,
  book: KnowledgeBook,
  mistakeItems: readonly CadencePaperMistakeSource[],
  workbookItems: readonly CadencePaperWorkbookSource[],
): ExamVersion {
  if (!book.index || book.indexState !== 'current') throw new Error('请先启用已确认目录的教材后再生成复习卷')
  const subject = request.subject
  const maxQuestions = Math.min(20, Math.max(1, request.maxQuestions))
  const questions: ExamQuestion[] = []
  const seenPrompts = new Set<string>()
  const normalizeKey = (text: string) => text.normalize('NFKC').replace(/\s+/gu, '').toLowerCase().slice(0, 120)

  // 1. Prioritize period mistakes first (up to maxQuestions)
  for (const item of mistakeItems) {
    if (questions.length >= maxQuestions) break
    const stem = item.mistake.stem.trim().slice(0, 4000)
    if (!stem) continue
    const key = normalizeKey(stem)
    if (seenPrompts.has(key)) continue
    seenPrompts.add(key)

    const link = item.mistake.links.find(l => l.bookId === book.book.id) ?? item.mistake.links[0]
    const concept = resolveConceptForLesson(book, link?.lessonId, link?.conceptId, link?.pageId)
    const ref = item.mistake.reference.trim()
    const acceptedAnswers = ref
      ? ref.split(/\r?\n|\s*\/\s*/u).map(s => s.trim().slice(0, 400)).filter(Boolean).slice(0, 10)
      : ['[待家长核对标准答案]']

    questions.push({
      id: `c${questions.length + 1}`,
      kind: inferQuestionKind(subject, stem, ref),
      prompt: stem,
      options: [],
      maxPoints: 10,
      acceptedAnswers: acceptedAnswers.length ? acceptedAnswers : ['[待家长核对标准答案]'],
      hint: item.mistake.note.trim() ? `易错提醒：${item.mistake.note.trim().slice(0, 200)}` : defaultHintFor(subject),
      normalizeSpaces: true,
      caseSensitive: false,
      answerRules: { ...DEFAULT_RULES[subject] },
      rubric: `${ref ? `参考答案：${ref}。` : '请家长在封版前核对补充标准答案。'}来源：错题本 · ${item.sourceTitle}`.slice(0, 2000),
      concepts: [concept],
    })
  }

  // 2. Fill remaining slots with companion workbook questions from the period's lessons
  for (const item of workbookItems) {
    if (questions.length >= maxQuestions) break
    const prompt = item.question.prompt.trim().slice(0, 4000)
    if (!prompt) continue
    const key = normalizeKey(prompt)
    if (seenPrompts.has(key)) continue
    seenPrompts.add(key)

    const concept = resolveConceptForLesson(book, item.page.lessons[0])
    const ref = item.question.reference.trim()
    const acceptedAnswers = ref
      ? ref.split(/\r?\n|\s*\/\s*/u).map(s => s.trim().slice(0, 400)).filter(Boolean).slice(0, 10)
      : ['[待家长核对标准答案]']

    questions.push({
      id: `c${questions.length + 1}`,
      kind: inferQuestionKind(subject, prompt, ref),
      prompt,
      options: [],
      maxPoints: 10,
      acceptedAnswers: acceptedAnswers.length ? acceptedAnswers : ['[待家长核对标准答案]'],
      hint: defaultHintFor(subject),
      normalizeSpaces: true,
      caseSensitive: false,
      answerRules: { ...DEFAULT_RULES[subject] },
      rubric: `${ref ? `参考答案：${ref}。` : '来自配套练习册原题，请家长按需核对标准答案。'}来源：${item.workbookTitle} · 第 ${item.page.number} 页 ${item.question.number}`.slice(0, 2000),
      concepts: [concept],
    })
  }

  if (!questions.length) {
    throw new Error(`当前${PERIOD_LABELS[request.period]}暂无可用的${SUBJECT_LABELS[subject]}错题或练习册题目，请先完成对应课节的学习或练习`)
  }

  const periodLabel = PERIOD_LABELS[request.period]
  const title = request.title?.trim() || `${SUBJECT_LABELS[subject]}${periodLabel}卷 · ${request.windowKey}`
  const totalPoints = Math.round(questions.reduce((acc, q) => acc + q.maxPoints, 0) * 100) / 100

  return examVersionSchema.parse({
    paperId: request.paperId,
    title: title.slice(0, 160),
    subject,
    bookId: book.book.id,
    firstMode: request.firstMode,
    scopeTitle: `${periodLabel}（${request.windowKey} · 共 ${questions.length} 题）`,
    rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
    questions,
    totalPoints,
  })
}
