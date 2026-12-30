/** Deterministic zero-LLM bridge from workbook practice pages into the structured Exams paper engine. */
import { workbookExamSource } from '../workbooks/workbook-skills.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { inWorkbookLesson, settled, type Workbook, type WorkbookPage } from '../workbooks/schema.ts'
import {
  examVersionSchema, inferExamQuestionKind, SUBJECT_ANSWER_RULES,
  type ExamQuestion, type ExamVersion, type ExamWorkbookMode, type WorkbookPaperRequest,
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

function parseAcceptedAnswers(reference: string): string[] {
  const ref = reference.trim()
  return ref.split(/\r?\n|\s*\/\s*/u).map(item => item.trim().slice(0, 400)).filter(Boolean).slice(0, 10)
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
  if (workbook.archived || workbook.bookId !== book.book.id || sources.some(p => p.archived || p.workbookId !== workbook.id || p.indexHash !== book.index!.review.candidateSha256)) throw new Error('练习页或教材目录已变化，请重新核对关联')

  const collect = (onlyUnfinished: boolean) => sources.flatMap(page => page.questions
    .map((question, index) => ({ page, question, index }))
    .filter(({ question, index }) => question.prompt.trim() && (!request.lessonId || inWorkbookLesson(page,index,request.lessonId)) && (!onlyUnfinished || !settled(page).has(index)))
  )
  let candidates = request.onlyUnfinished ? collect(true) : []
  if (!candidates.length) candidates = collect(false)
  candidates = candidates.slice(0, MAX_QUESTIONS)
  if (!candidates.length) throw new Error('所选练习页暂无可加入练习纸的题目，请先核对或识别练习页')

  const subject = workbook.subject as 'math' | 'chinese' | 'english'
  const rules = { ...SUBJECT_ANSWER_RULES[subject] }
  const questions: ExamQuestion[] = candidates.map(({ page, question, index: questionIndex }, index) => {
    const prompt = question.prompt.trim().slice(0, 4000)
    const ref = question.reference.trim().slice(0, 800)
    const mode = classifyWorkbookActivity(prompt, ref)
    const printedPage = printedPages?.get(page.id)?.trim() || undefined
    const source = workbookExamSource(book, page, questionIndex, mode, printedPage)
    if (mode === 'oral' || mode === 'visual') {
      return {
        id: `c${index + 1}`, kind: 'short-answer' as const, prompt, options: [], maxPoints: 10,
        acceptedAnswers: [mode === 'oral' ? WORKBOOK_ORAL_DONE_ANSWER : WORKBOOK_VISUAL_DONE_ANSWER],
        hint: mode === 'oral' ? '请大声朗读或口头表达，完成后点击确认即可。' : '请看图完成连线或口头描述，完成后点击确认即可。',
        normalizeSpaces: true, caseSensitive: false, answerRules: rules,
        rubric: `${mode === 'oral' ? '口语表达练习' : '看图连线／口头描述练习'}，完成后一键打卡确认。${ref ? ` 参考答案：${ref}。` : ''}来源：${workbook.title} · 第 ${page.number} 页 ${question.number}`.slice(0, 2000),
        ...source,
      }
    }
    const acceptedAnswers = parseAcceptedAnswers(ref)
    return {
      id: `c${index + 1}`, kind: acceptedAnswers.length ? inferExamQuestionKind(subject, prompt, ref) : 'short-answer', prompt, options: [], maxPoints: 10,
      acceptedAnswers,
      hint: '请读清题目后作答。',
      normalizeSpaces: true, caseSensitive: false, answerRules: rules,
      rubric: `${ref ? `参考答案：${ref}。` : '来自配套练习册原题，请家长按需核对标准答案。'}来源：${workbook.title} · 第 ${page.number} 页 ${question.number}`.slice(0, 2000),
      ...source,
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
