/** Deterministic zero-LLM bridge from workbook practice pages into the structured Exams paper engine. */
import type { KnowledgeBook, KnowledgeConcept } from '../knowledge/schema.ts'
import { settled, type Workbook, type WorkbookPage } from '../workbooks/schema.ts'
import {
  examVersionSchema, inferExamQuestionKind, SUBJECT_ANSWER_RULES,
  type ExamConcept, type ExamQuestion, type ExamVersion, type ExamWorkbookMode, type WorkbookPaperRequest,
} from './schema.ts'

/** Canonical accepted answer recorded when a learner confirms an oral workbook activity. */
export const WORKBOOK_ORAL_DONE_ANSWER = '已完成口头练习'
/** Canonical accepted answer recorded when a learner confirms a visual-matching workbook activity. */
export const WORKBOOK_VISUAL_DONE_ANSWER = '已完成看图练习'

const ORAL_PROMPT = /Exercise for speaking|Read aloud|Listen and repeat|Say and act|Role[- ]?play|口语练习|大声朗读|读一读|跟读|朗读下列/iu
const VISUAL_PROMPT = /Match and say|Look and match|Point and say|Listen and point|连一连|看图说|圈一圈|涂一涂|画一画|【图中|【左列.*右列配图/iu
const VISUAL_MODE_PROMPT = /Match and say|Look and match|Point and say|Listen and point|连一连|看图说|圈一圈|涂一涂|画一画/iu
const WRITTEN_MARKERS = /_{2,}|（\s*）|\(\s*\)/u
const MAX_QUESTIONS = 100

/** Classify a workbook prompt into the practice mode the Exams engine should run it in. */
export function classifyWorkbookActivity(prompt: string, reference = ''): ExamWorkbookMode {
  const ref = reference.trim()
  if (ORAL_PROMPT.test(prompt) && !(WRITTEN_MARKERS.test(prompt) && ref)) return 'oral'
  if (VISUAL_PROMPT.test(prompt) && (!ref || VISUAL_MODE_PROMPT.test(prompt))) return 'visual'
  return 'written'
}

function resolveConcept(book: KnowledgeBook, lessonId?: string, pageId?: string): ExamConcept {
  const index = book.index!
  const concept: KnowledgeConcept | undefined = (lessonId ? index.concepts.find(c => c.sources.some(s => s.lessonId === lessonId)) : undefined)
    ?? (pageId ? index.concepts.find(c => c.sources.some(s => s.pageId === pageId)) : undefined)
    ?? index.concepts.find(c => c.sources.length > 0)
    ?? index.concepts[0]
  if (!concept || !concept.sources.length) throw new Error('教材暂无已审核知识点，无法生成同步练习纸')
  const src = (lessonId ? concept.sources.find(s => s.lessonId === lessonId) : undefined)
    ?? (pageId ? concept.sources.find(s => s.pageId === pageId) : undefined)
    ?? concept.sources[0]!
  const page = book.pages.find(p => p.id === (pageId ?? src.pageId))
  return {
    bookId: book.book.id, indexSha256: index.review.candidateSha256, lessonId: src.lessonId,
    conceptId: concept.id, conceptTitle: concept.name,
    ...(page?.id ? { pageId: page.id } : {}), ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
  }
}

function parseAcceptedAnswers(reference: string): string[] {
  const ref = reference.trim()
  if (!ref) return ['[待家长核对标准答案]']
  const answers = ref.split(/\r?\n|\s*\/\s*/u).map(item => item.trim().slice(0, 400)).filter(Boolean).slice(0, 10)
  return answers.length ? answers : ['[待家长核对标准答案]']
}

/** Build a validated ExamVersion draft from workbook practice pages without any model calls. */
export function buildWorkbookPaper(
  request: WorkbookPaperRequest,
  book: KnowledgeBook,
  workbook: Workbook,
  pages: readonly WorkbookPage[],
  printedPages?: ReadonlyMap<string, string>,
): ExamVersion {
  if (!book.index || book.indexState !== 'current') throw new Error('请先启用已确认目录的教材后再生成同步练习纸')
  const sources = [...pages].sort((a, b) => a.number - b.number)
  if (!sources.length) throw new Error('请至少选择 1 页练习页')

  const collect = (onlyUnfinished: boolean) => sources.flatMap(page => page.questions
    .map((question, index) => ({ page, question, index }))
    .filter(({ question, index }) => question.prompt.trim() && (!onlyUnfinished || !settled(page).has(index)))
  )
  let candidates = request.onlyUnfinished ? collect(true) : []
  if (!candidates.length) candidates = collect(false)
  candidates = candidates.slice(0, MAX_QUESTIONS)
  if (!candidates.length) throw new Error('所选练习页暂无可加入练习纸的题目，请先核对或识别练习页')

  const subject = workbook.subject as 'math' | 'chinese' | 'english'
  const rules = { ...SUBJECT_ANSWER_RULES[subject] }
  const questions: ExamQuestion[] = candidates.map(({ page, question }, index) => {
    const prompt = question.prompt.trim().slice(0, 4000)
    const ref = question.reference.trim().slice(0, 800)
    const mode = classifyWorkbookActivity(prompt, ref)
    const printedPage = printedPages?.get(page.id)?.trim() || undefined
    const workbookRef = {
      workbookId: workbook.id, pageId: page.id, photoId: page.sourceId, pageNumber: page.number,
      ...(printedPage ? { printedPage } : {}), mode,
    }
    const concept = resolveConcept(book, request.lessonId ?? page.lessons[0])
    if (mode === 'oral' || mode === 'visual') {
      return {
        id: `c${index + 1}`, kind: 'short-answer' as const, prompt, options: [], maxPoints: 10,
        acceptedAnswers: [mode === 'oral' ? WORKBOOK_ORAL_DONE_ANSWER : WORKBOOK_VISUAL_DONE_ANSWER],
        hint: mode === 'oral' ? '请结合练习册原页大声朗读或口头表达，完成后点击确认即可。' : '请点开练习册原页看图完成连线或口头描述，完成后点击确认即可。',
        normalizeSpaces: true, caseSensitive: false, answerRules: rules,
        rubric: `${mode === 'oral' ? '口语表达练习' : '看图连线／口头描述练习'}，完成后一键打卡确认。${ref ? ` 参考答案：${ref}。` : ''}来源：${workbook.title} · 第 ${page.number} 页 ${question.number}`.slice(0, 2000),
        workbookRef,
        concepts: [concept],
      }
    }
    return {
      id: `c${index + 1}`, kind: inferExamQuestionKind(subject, prompt, ref), prompt, options: [], maxPoints: 10,
      acceptedAnswers: parseAcceptedAnswers(ref),
      hint: '请结合练习册原页核对题目后完成作答。',
      normalizeSpaces: true, caseSensitive: false, answerRules: rules,
      rubric: `${ref ? `参考答案：${ref}。` : '来自配套练习册原题，请家长按需核对标准答案。'}来源：${workbook.title} · 第 ${page.number} 页 ${question.number}`.slice(0, 2000),
      workbookRef,
      concepts: [concept],
    }
  })

  const totalPoints = Math.round(questions.reduce((sum, q) => sum + q.maxPoints, 0) * 100) / 100
  const fallbackTitle = `${workbook.title} · 同步练习纸`
  return examVersionSchema.parse({
    paperId: request.paperId, title: (request.title?.trim() || fallbackTitle).slice(0, 160),
    subject: workbook.subject, bookId: book.book.id, firstMode: request.firstMode,
    scopeTitle: `${workbook.title} · 共 ${questions.length} 题`,
    rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
    questions, totalPoints,
  })
}
