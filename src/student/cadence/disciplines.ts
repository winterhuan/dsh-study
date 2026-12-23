/** Three-subject discipline trackers: Math depth (variant mastery), English daily streak, and Chinese reading volume. */
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { Capture, Mistake } from '../mistakes/schema.ts'
import type { LearningEvidence } from '../profile/schema.ts'
import type { Workbook, WorkbookPage } from '../workbooks/schema.ts'
import { computeGenreBalance } from '../reading/parse.ts'
import type { ReadingPassage, ShelfBook } from '../reading/schema.ts'
import type {
  CadenceDisciplines,
  ChineseReadingPassage,
  ChineseReadingSummary,
  EnglishDayDot,
  EnglishStreakSummary,
  EnglishTouch,
  MathMasteryItem,
  MathMasteryStage,
  MathMasterySummary,
  ReadingEntry,
} from './schema.ts'
import { calendarWindows, localDateKey } from './derive.ts'

const DAY_MS = 86_400_000

function normalizePrompt(text: string): string {
  return text.normalize('NFKC').replace(/\s+/gu, '').toLowerCase()
}

/** Determine whether one evidence row represents a transfer-variant attempt distinct from the original mistake stem. */
export function isVariantEvidence(row: LearningEvidence, originalStem: string): boolean {
  if (/同类变式|变式/u.test(row.title)) return true
  const qNorm = normalizePrompt(row.question)
  const sNorm = normalizePrompt(originalStem)
  if (!qNorm || !sNorm) return false
  return qNorm !== sNorm && !qNorm.includes(sNorm.slice(0, 40)) && !sNorm.includes(qNorm.slice(0, 40))
}

/** Derive four-step Math mastery ("透") across all confirmed math mistakes. */
export function deriveMathMastery(
  mistakes: readonly { question: Mistake; revision: number }[],
  batches: readonly Capture[],
  evidenceByMistake: ReadonlyMap<string, LearningEvidence[]>,
  now: number,
): { summary: MathMasterySummary; stageByMistakeId: Map<string, MathMasteryStage> } {
  const batchById = new Map(batches.map(b => [b.id, b]))
  const stageByMistakeId = new Map<string, MathMasteryStage>()
  let uncorrected = 0, redoneAwaitingVariant = 0, mastered = 0, rechecked = 0
  const items: MathMasteryItem[] = []

  for (const { question, revision } of mistakes) {
    if (!question.confirmed) continue
    const batch = batchById.get(question.batchId)
    if (batch?.subject !== 'math') continue

    const rows = (evidenceByMistake.get(question.id) ?? [])
      .filter(r => r.at === null || r.at <= now)
      .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))

    const latest = rows[0]
    const latestFailed = !!latest && (latest.outcome === 'incorrect' || latest.hint === 'assisted')
    const independentCorrect = rows.filter(r => r.outcome === 'correct' && r.hint === 'independent')
    const originalPassed = !latestFailed && independentCorrect.length > 0
    const variantCorrect = independentCorrect.filter(r => isVariantEvidence(r, question.stem))
    const distinctCorrectPrompts = new Set(independentCorrect.map(r => normalizePrompt(r.question)).filter(Boolean)).size
    const variantPassed = originalPassed && (variantCorrect.length > 0 || distinctCorrectPrompts >= 2)

    const datedCorrect = independentCorrect.filter(r => r.at !== null).sort((a, b) => a.at! - b.at!)
    const spanDays = datedCorrect.length >= 2 ? (datedCorrect[datedCorrect.length - 1]!.at! - datedCorrect[0]!.at!) / DAY_MS : 0

    let stage: MathMasteryStage
    if (!originalPassed) {
      stage = 'uncorrected'
      uncorrected += 1
    } else if (!variantPassed) {
      stage = 'redone'
      redoneAwaitingVariant += 1
    } else if (spanDays >= 7) {
      stage = 'rechecked'
      rechecked += 1
    } else {
      stage = 'mastered'
      mastered += 1
    }

    stageByMistakeId.set(question.id, stage)
    items.push({
      mistakeId: question.id,
      revision,
      sourceTitle: batch.title,
      number: question.number,
      stemExcerpt: question.stem.replace(/\s+/gu, ' ').trim().slice(0, 110),
      stage,
      originalPassed,
      variantPassed,
    })
  }

  const priority: Record<MathMasteryStage, number> = { redone: 0, uncorrected: 1, mastered: 2, rechecked: 3 }
  const focusItems = items
    .filter(item => item.stage === 'redone' || item.stage === 'uncorrected')
    .sort((a, b) => priority[a.stage] - priority[b.stage] || a.mistakeId.localeCompare(b.mistakeId))
    .slice(0, 8)

  return {
    summary: {
      totalMistakes: items.length,
      uncorrected,
      redoneAwaitingVariant,
      mastered,
      rechecked,
      focusItems,
    },
    stageByMistakeId,
  }
}

/** Derive English daily continuity ("勤"): consecutive active days, gap warning, and 7-day dot strip. */
export function deriveEnglishStreak(
  books: readonly KnowledgeBook[],
  evidence: readonly LearningEvidence[],
  batches: readonly Capture[],
  mistakes: readonly { question: Mistake; revision: number }[],
  touches: readonly EnglishTouch[],
  dueVocabCount: number,
  now: number,
): EnglishStreakSummary {
  const englishBookIds = new Set(books.filter(b => b.book.subject === 'english' && b.book.enabled !== false).map(b => b.book.id))
  const englishBatchIds = new Set(batches.filter(b => b.subject === 'english').map(b => b.id))
  const englishMistakeIds = new Set(mistakes.filter(m => englishBatchIds.has(m.question.batchId)).map(m => m.question.id))

  const activeDates = new Set<string>()
  for (const touch of touches) activeDates.add(touch.date)

  let latestLesson: { bookId: string; lessonId: string; at: number } | undefined
  for (const row of evidence) {
    if (row.at === null || row.at > now) continue
    const sel = row.selection
    const isEnglish = (row.exam && englishBookIds.has(row.exam.bookId))
      || (sel && 'bookId' in sel && englishBookIds.has(sel.bookId))
      || sel?.kind === 'vocabulary'
      || (sel?.kind === 'mistake' && englishMistakeIds.has(sel.mistakeId))
      || (sel?.kind === 'mistakes' && englishBookIds.has(sel.group.bookId))
      || (row.courseMaterial && englishBookIds.has(row.courseMaterial.bookId))
    if (!isEnglish) continue
    activeDates.add(localDateKey(row.at))
    if (sel && 'bookId' in sel && 'lessonId' in sel && englishBookIds.has(sel.bookId)) {
      if (!latestLesson || row.at > latestLesson.at) {
        latestLesson = { bookId: sel.bookId, lessonId: sel.lessonId, at: row.at }
      }
    }
  }

  const base = new Date(now)
  const dayDate = (offset: number) => localDateKey(new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset).getTime())
  const todayKey = dayDate(0)
  const todayDone = activeDates.has(todayKey)

  const recentDays: EnglishDayDot[] = []
  for (let i = -6; i <= 0; i++) {
    const date = dayDate(i)
    recentDays.push({ date, done: activeDates.has(date) })
  }

  // Count consecutive streak ending today (or yesterday if today not yet done)
  let streakDays = 0
  let cursor = todayDone ? 0 : -1
  while (activeDates.has(dayDate(cursor)) && streakDays < 365) {
    streakDays += 1
    cursor -= 1
  }

  const sortedDates = [...activeDates].filter(d => d <= todayKey).sort()
  const lastActiveDate = sortedDates.length ? sortedDates[sortedDates.length - 1]! : null
  let gapDays: number | null = null
  if (lastActiveDate) {
    const [ly, lm, ld] = lastActiveDate.split('-').map(Number)
    const lastMs = new Date(ly!, lm! - 1, ld!).getTime()
    const todayMs = new Date(base.getFullYear(), base.getMonth(), base.getDate()).getTime()
    gapDays = Math.max(0, Math.round((todayMs - lastMs) / DAY_MS))
  }

  // Resolve a recommended English lesson for 5-minute quick jump
  let recommendedLesson: EnglishStreakSummary['recommendedLesson']
  const englishBook = books.find(b => b.book.subject === 'english' && b.book.enabled !== false && b.indexState === 'current' && b.index)
  if (englishBook?.index) {
    const targetLesson = (latestLesson && latestLesson.bookId === englishBook.book.id
      ? englishBook.index.lessons.find(l => l.id === latestLesson!.lessonId && !l.supplemental)
      : undefined) ?? englishBook.index.lessons.find(l => !l.supplemental)
    if (targetLesson) {
      recommendedLesson = { bookId: englishBook.book.id, lessonId: targetLesson.id, title: targetLesson.title }
    }
  }

  return {
    todayDone,
    streakDays,
    gapDays,
    lastActiveDate,
    recentDays,
    dueVocabCount,
    ...(recommendedLesson ? { recommendedLesson } : {}),
  }
}

function extractPassageTitle(prompt: string, fallbackLessonTitle: string, pageNumber: number): string {
  const guillemet = /《([^》]{2,32})》/u.exec(prompt)
  if (guillemet?.[1]) return `《${guillemet[1].trim()}》`
  const bracketed = /【(?:短文|资料袋|拓展阅读|阅读)[^】]*】\s*([^\n。！？；，,：:]{2,24})/u.exec(prompt)
  if (bracketed?.[1]) return bracketed[1].trim()
  const lines = prompt.split('\n').map(l => l.trim()).filter(Boolean)
  for (const line of lines.slice(1, 5)) {
    if (line.length >= 2 && line.length <= 20 && !/[。！？，,（(0-9]/u.test(line) && !/^[a-zāáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ\s]+$/iu.test(line)) {
      return line
    }
  }
  return `${fallbackLessonTitle || '语文拓展阅读'} · 第 ${pageNumber} 页`
}

function countChineseReadableChars(text: string): number {
  const han = text.match(/[\p{Script=Han}]/gu)?.length ?? 0
  return han > 0 ? han : text.replace(/\s+/gu, '').length
}

/** Extract reading passages from Chinese companion workbooks and aggregate reading accumulation ("堆"). */
export function deriveChineseReading(
  workbooks: readonly Workbook[],
  workbookPages: readonly WorkbookPage[],
  readings: readonly ReadingEntry[],
  now: number,
  shelfBooks: readonly ShelfBook[] = [],
  libraryPassages: readonly Pick<ReadingPassage, 'genre' | 'readCount'>[] = [],
): ChineseReadingSummary {
  const windows = calendarWindows(now)
  const chineseWbIds = new Set(workbooks.filter(w => !w.archived && w.subject === 'chinese').map(w => w.id))
  const readSourceKeys = new Set(readings.map(r => r.sourceKey).filter((k): k is string => Boolean(k)))

  const allPassages: ChineseReadingPassage[] = []
  const seenKeys = new Set<string>()
  const sortedPages = [...workbookPages]
    .filter(p => !p.archived && chineseWbIds.has(p.workbookId) && p.questions.length > 0)
    .sort((a, b) => a.number - b.number)

  for (const page of sortedPages) {
    for (const q of page.questions) {
      if (q.prompt.length < 120) continue
      if (!/读短文|阅读|拓展新空间|儿歌|故事|古诗|资料袋|短文/u.test(q.prompt)) continue
      const sourceKey = `wb:${page.id}:${q.number}`
      if (seenKeys.has(sourceKey)) continue
      seenKeys.add(sourceKey)
      const chars = countChineseReadableChars(q.prompt)
      if (chars < 50) continue
      const title = extractPassageTitle(q.prompt, page.title, page.number)
      allPassages.push({
        sourceKey,
        title,
        lessonTitle: page.title || `第 ${page.number} 页`,
        pageNumber: page.number,
        chars,
        excerpt: q.prompt.replace(/\s+/gu, ' ').trim().slice(0, 90),
        content: q.prompt.trim().slice(0, 2500),
      })
    }
  }

  let todayCount = 0, weekCount = 0, weekChars = 0, monthCount = 0, monthChars = 0, totalChars = 0, totalPages = 0
  for (const entry of readings) {
    totalChars += entry.chars
    totalPages += entry.pages
    if (entry.date === windows.daily.windowKey) todayCount += 1
    if (entry.date >= windows.weekly.fromDate && entry.date <= windows.weekly.toDate) {
      weekCount += 1
      weekChars += entry.chars
    }
    if (entry.date >= windows.monthly.fromDate && entry.date <= windows.monthly.toDate) {
      monthCount += 1
      monthChars += entry.chars
    }
  }

  const workbookPassageRead = allPassages.filter(p => readSourceKeys.has(p.sourceKey)).length
  const recommendedPassages = allPassages.filter(p => !readSourceKeys.has(p.sourceKey)).slice(0, 4)
  const activeBooks = shelfBooks.filter(b => b.status === 'reading').slice(0, 3)
  const booksReading = shelfBooks.filter(b => b.status === 'reading').length
  const booksFinished = shelfBooks.filter(b => b.status === 'finished').length
  const explicitGenres = [
    ...shelfBooks.filter(b => b.currentPage > 0).map(b => b.genre),
    ...libraryPassages.filter(p => p.readCount > 0).map(p => p.genre),
  ]
  const balance = computeGenreBalance(readings, explicitGenres)

  return {
    todayCount,
    weekCount,
    weekChars,
    monthCount,
    monthChars,
    totalCount: readings.length,
    totalChars,
    totalPages,
    workbookPassageTotal: allPassages.length,
    workbookPassageRead,
    booksReading,
    booksFinished,
    libraryPassageCount: libraryPassages.length,
    genreCounts: balance.counts,
    leastReadGenre: balance.leastReadGenre,
    activeBooks,
    recommendedPassages,
    recentReadings: readings.slice(0, 8),
  }
}

/** Combine all three discipline trackers into one summary block. */
export function deriveCadenceDisciplines(params: {
  now: number
  books: readonly KnowledgeBook[]
  evidence: readonly LearningEvidence[]
  mistakes: readonly { question: Mistake; revision: number }[]
  batches: readonly Capture[]
  evidenceByMistake: ReadonlyMap<string, LearningEvidence[]>
  workbooks: readonly Workbook[]
  workbookPages: readonly WorkbookPage[]
  englishTouches: readonly EnglishTouch[]
  readings: readonly ReadingEntry[]
  shelfBooks?: readonly ShelfBook[]
  libraryPassages?: readonly Pick<ReadingPassage, 'genre' | 'readCount'>[]
  dueVocabCount: number
}): { disciplines: CadenceDisciplines; mathStageByMistakeId: Map<string, MathMasteryStage> } {
  const { summary: math, stageByMistakeId: mathStageByMistakeId } = deriveMathMastery(
    params.mistakes,
    params.batches,
    params.evidenceByMistake,
    params.now,
  )
  const english = deriveEnglishStreak(
    params.books,
    params.evidence,
    params.batches,
    params.mistakes,
    params.englishTouches,
    params.dueVocabCount,
    params.now,
  )
  const chinese = deriveChineseReading(
    params.workbooks,
    params.workbookPages,
    params.readings,
    params.now,
    params.shelfBooks,
    params.libraryPassages,
  )
  return { disciplines: { math, english, chinese }, mathStageByMistakeId }
}
