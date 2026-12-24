/** Deterministic builder for Chinese grid-ruled dictation and poem/passage recitation paper drafts. */
import { dictationSentence } from './dictation-sources.ts'
import type { ChineseWordEntry } from '../chinese-wordbook/schema.ts'
import type { Mistake } from '../mistakes/schema.ts'
import { maskChineseRecitation, type RecitationSegment } from '../tutoring/recitation.ts'
import {
  examPageRanges,
  examVersionSchema,
  SUBJECT_ANSWER_RULES,
  type ChineseDictationPaperRequest,
  type ExamConcept,
  type ExamQuestion,
  type ExamVersion,
} from './schema.ts'

const HAN_CHAR = /[㐀-鿿豈-﫿]/u

function hanLength(text: string): number {
  const count = [...text].filter(char => HAN_CHAR.test(char)).length
  return Math.max(1, Math.min(24, count || [...text.trim()].length || 1))
}

function maskedContextCue(term: string, allTerms: readonly string[], sentence?: string, meaning?: string): string | undefined {
  const cleanTerm = term.trim()
  if (sentence && sentence.includes(cleanTerm)) {
    let cleaned = sentence.replace(/^#{1,6}\s+[^\n]*?(?=\s+[㐀-鿿豈-﫿])/u, '').replace(/^#{1,6}\s+/u, '').trim()
    const terms = [...new Set([cleanTerm, ...allTerms.map(item => item.trim()).filter(Boolean)])].sort((a, b) => b.length - a.length)
    for (const target of terms) {
      if (cleaned.includes(target)) cleaned = cleaned.replaceAll(target, '□'.repeat(Math.max(1, [...target].length)))
    }
    return cleaned.slice(0, 200)
  }
  return meaning?.trim().slice(0, 200) || undefined
}

/** Assemble and validate a deterministic dictation or recitation ExamVersion with sealed exam rules and pagination. */
export function buildDictationExamVersion(
  input: { paperId: string; title: string; bookId: string; firstMode: ExamVersion['firstMode'] },
  subject: 'chinese' | 'english',
  scopeTitle: string,
  questions: ExamQuestion[],
): ExamVersion {
  const totalPoints = Math.round(questions.reduce((sum, question) => sum + question.maxPoints, 0) * 100) / 100
  return examVersionSchema.parse({
    paperId: input.paperId,
    title: input.title,
    subject,
    bookId: input.bookId,
    firstMode: input.firstMode,
    scopeTitle,
    rules: { kind: 'exam', feedback: 'after-submit', timeLimitMinutes: null, hintsAllowed: false },
    questions,
    pageRanges: examPageRanges({ questions }),
    totalPoints,
  })
}

/**
 * Deterministically construct an editable Chinese dictation or recitation ExamVersion without invoking a model.
 * @param input - Validated parent request specifying wordbook or lesson source and print grid style.
 * @param scope - Verified lesson title and concept reference bound to the current textbook revision.
 * @param items - Confirmed Chinese wordbook entries (for wordbook dictation) or segmented passage lines (for recitation).
 * @returns Validated ExamVersion draft ready for parent inspection, sealing and A4 grid printing.
 */
export function buildChineseDictationDraft(
  input: ChineseDictationPaperRequest,
  scope: { scopeTitle: string; concept: ExamConcept; entryConcepts?: ReadonlyMap<string, ExamConcept> },
  items: { entries?: readonly ChineseWordEntry[]; segments?: readonly RecitationSegment[]; mistakes?: readonly Mistake[] },
): ExamVersion {
  const questions: ExamQuestion[] = []
  const pushQuestion = (q: Omit<ExamQuestion, 'id' | 'options' | 'maxPoints' | 'normalizeSpaces' | 'caseSensitive' | 'answerRules'> & { spokenText: string }) => {
    const { spokenText, ...rest } = q
    questions.push({
      id: `q${questions.length + 1}`,
      options: [],
      maxPoints: input.pointsPerQuestion,
      normalizeSpaces: true,
      caseSensitive: false,
      answerRules: { ...SUBJECT_ANSWER_RULES.chinese },
      ...(input.includeAudioPrompt ? { audioPrompt: { kind: 'tts' as const, text: spokenText.slice(0, 1200), showText: false } } : {}),
      ...rest,
    })
  }

  if (input.source === 'wordbook') {
    const entries = items.entries ?? []
    if (!entries.length) throw new Error('未找到可生成听写卷的语文字词')
    const allTerms = entries.map(item => item.term)
    for (const [index, entry] of entries.entries()) {
      const concept = scope.entryConcepts?.get(entry.id) ?? scope.concept
      const cue = maskedContextCue(entry.term, allTerms, dictationSentence(entry, concept), entry.meaning)
      const pinyin = entry.pinyin.trim() || undefined
      const gridCount = hanLength(entry.term)
      pushQuestion({
        kind: 'dictation',
        prompt: input.style === 'pinyin-tianzi' && pinyin
          ? `看拼音写词语：${pinyin}${cue ? `（提示：${cue}）` : ''}`
          : `听写第 ${index + 1} 词（共 ${gridCount} 字）${cue ? `｜语境提示：${cue}` : ''}`,
        acceptedAnswers: [entry.term],
        hint: cue ?? (pinyin ? `拼音提示：${pinyin}` : '注意笔画与偏旁结构'),
        spokenText: cue ? `请听写：${entry.term}。语境提示：${cue.replace(/□+/gu, entry.term)}` : `请听写：${entry.term}`,
        chineseSheet: { style: input.style, ...(pinyin ? { pinyin } : {}), ...(cue ? { cue } : {}), gridCount, wordbookEntryId: entry.id },
        rubric: `逐字核对「${entry.term}」的笔画、偏旁与字形，勿忽略错别字。`,
        concepts: [concept],
      })
    }
  } else if (input.source === 'mistakes') {
    const mistakes = items.mistakes ?? []
    if (!mistakes.length) throw new Error('未找到可生成错字复听卷的语文错题')
    const targets = mistakes.map(item => (item.reference.split('/')[0] ?? item.reference).trim() || item.stem.trim()).filter(Boolean)
    for (const [index, mistake] of mistakes.entries()) {
      const target = (mistake.reference.split('/')[0] ?? mistake.reference).trim()
      if (!target) continue
      const isRecitation = mistake.errorTags.includes('recitation') || [...target].length > 8
      const gridCount = hanLength(target)
      const safeStem = maskedContextCue(target, targets, mistake.stem)
      pushQuestion({
        kind: isRecitation ? 'recitation' : 'dictation',
        prompt: isRecitation
          ? `错题复默（${gridCount} 字）：${maskChineseRecitation(target, input.maskMode)}`
          : `错字复听第 ${index + 1} 词（共 ${gridCount} 字）${safeStem ? `｜提示：${safeStem}` : ''}`,
        acceptedAnswers: [target],
        hint: isRecitation ? maskChineseRecitation(target, 'clue') : `原错因提示：${mistake.note || '注意容易写错的笔画和偏旁'}`,
        spokenText: isRecitation ? `请复默：${target}` : `请复听错字：${target}`,
        chineseSheet: { style: isRecitation ? 'recitation-lines' : (input.style === 'recitation-lines' ? 'tianzi' : input.style), ...(safeStem ? { cue: safeStem.slice(0, 500) } : {}), gridCount },
        rubric: `逐字复核曾写错的「${target}」（上次记录：${mistake.answer || '空'}），确认字形无误。`,
        concepts: [scope.concept],
      })
    }
    if (!questions.length) throw new Error('所选语文错题缺少参考答案，请先补充参考答案后再生成复听卷')
  } else {
    const segments = items.segments ?? []
    if (!segments.length) throw new Error('未找到可生成默写卷的课文句子')
    for (const [index, segment] of segments.entries()) {
      const masked = maskChineseRecitation(segment.text, input.maskMode)
      const gridCount = hanLength(segment.text)
      pushQuestion({
        kind: 'recitation',
        prompt: input.maskMode === 'clue' ? `按提示默写：${masked}` : `背诵并默写第 ${index + 1} 句（共 ${gridCount} 字）`,
        acceptedAnswers: [segment.text],
        hint: maskChineseRecitation(segment.text, 'clue'),
        spokenText: `请默写：${segment.text}`,
        chineseSheet: { style: input.style === 'pinyin-tianzi' ? 'tianzi' : input.style, cue: masked.slice(0, 500), gridCount },
        rubric: `逐字核对默写内容「${segment.text}」，检查漏字、添字与错别字。`,
        concepts: [scope.concept],
      })
    }
  }

  return buildDictationExamVersion(input, 'chinese', scope.scopeTitle, questions)
}
