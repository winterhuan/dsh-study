/** Deterministic builder for English four-line/lined vocabulary dictation and mistake re-dictation drafts. */
import { buildDictationExamVersion } from './chinese-dictation.ts'
import { dictationSentence } from './dictation-sources.ts'
import type { VocabularyEntry } from '../vocabulary/schema.ts'
import type { Mistake } from '../mistakes/schema.ts'
import {
  SUBJECT_ANSWER_RULES,
  type EnglishDictationPaperRequest,
  type ExamConcept,
  type ExamQuestion,
  type ExamVersion,
} from './schema.ts'

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')

function maskEnglishTermInSentence(term: string, sentence?: string): string | undefined {
  if (!sentence?.trim()) return undefined
  const clean = sentence.replace(/^#{1,6}\s+/gmu, '').replace(/!\[[^\]]*\]\([^)]*\)/gu, '').replace(/\s+/gu, ' ').trim()
  if (!clean) return undefined
  const pattern = new RegExp(`(?<![A-Za-z])${escapeRegex(term.trim())}(?![A-Za-z])`, 'giu')
  if (!pattern.test(clean)) return undefined
  return clean.replace(pattern, '_'.repeat(Math.max(4, Math.min(14, term.trim().length + 2)))).slice(0, 260)
}

function firstLetterCue(term: string): string {
  return term.trim().split(/(\s+)/u)
    .map(part => /^[A-Za-z]/u.test(part) ? `${part[0]}${'_'.repeat(Math.max(1, part.length - 1))}` : part)
    .join('')
}

/**
 * Deterministically construct an editable English dictation/spelling ExamVersion without invoking a model.
 * Strictly hides target English spellings in student prompts while preserving optional TTS prompts and wordbook linkage.
 */
export function buildEnglishDictationDraft(
  input: EnglishDictationPaperRequest,
  scope: { scopeTitle: string; concept: ExamConcept; entryConcepts?: ReadonlyMap<string, ExamConcept> },
  items: { entries?: readonly VocabularyEntry[]; mistakes?: readonly Mistake[] },
): ExamVersion {
  const questions: ExamQuestion[] = []
  const pushQuestion = (q: Omit<ExamQuestion, 'id' | 'kind' | 'options' | 'maxPoints' | 'normalizeSpaces' | 'caseSensitive' | 'answerRules'> & { spokenText: string }) => {
    const { spokenText, ...rest } = q
    questions.push({
      id: `q${questions.length + 1}`,
      kind: 'dictation',
      options: [],
      maxPoints: input.pointsPerQuestion,
      normalizeSpaces: true,
      caseSensitive: false,
      answerRules: { ...SUBJECT_ANSWER_RULES.english },
      ...(input.includeAudioPrompt ? { audioPrompt: { kind: 'tts' as const, text: spokenText.slice(0, 1200), showText: false } } : {}),
      ...rest,
    })
  }

  if (input.source === 'wordbook') {
    const entries = items.entries ?? []
    if (!entries.length) throw new Error('未找到可生成听写卷的英语生词')
    for (const [index, entry] of entries.entries()) {
      const concept = scope.entryConcepts?.get(entry.id) ?? scope.concept
      const sentence = dictationSentence(entry, concept)
      const meaning = entry.meaning.trim()
      const cloze = maskEnglishTermInSentence(entry.term, sentence)
      const clue = firstLetterCue(entry.term)
      let prompt: string
      let cue: string | undefined
      if (input.mode === 'meaning-spell') {
        prompt = meaning ? `看中文写英文：${meaning}` : cloze ? `根据句意拼写（释义待补充）：${cloze}` : `按首字母拼写第 ${index + 1} 词（释义待补充）：${clue}`
        cue = meaning || cloze || clue
      } else if (input.mode === 'context-cloze') {
        prompt = cloze ? `补全句子拼写：${cloze}${meaning ? `（${meaning}）` : ''}` : `听音或看义拼写第 ${index + 1} 词${meaning ? `（${meaning}）` : `（提示：${clue}）`}`
        cue = cloze || meaning || clue
      } else {
        prompt = `Listen and spell #${index + 1}${input.includeMeaningPrompt && meaning ? `（${meaning}）` : ''}`
        cue = input.includeMeaningPrompt && meaning ? meaning : undefined
      }
      pushQuestion({
        prompt,
        acceptedAnswers: [entry.term],
        hint: `首字母提示：${clue}${entry.reading ? ` · /${entry.reading}/` : ''}`,
        spokenText: cloze && input.mode === 'context-cloze' ? `${entry.term}. ${sentence?.replace(/\s+/gu, ' ').trim() ?? ''}`.trim() : entry.term,
        englishSheet: { style: input.style, mode: input.mode, ...(cue ? { cue: cue.slice(0, 500) } : {}), lineCount: entry.term.length > 18 ? 2 : 1, wordbookEntryId: entry.id },
        rubric: `逐字母核对「${entry.term}」拼写与大小写${meaning ? `（${meaning}）` : ''}。`,
        concepts: [concept],
      })
    }
  } else {
    const mistakes = items.mistakes ?? []
    if (!mistakes.length) throw new Error('未找到可生成错词复听卷的英语错题')
    for (const [index, mistake] of mistakes.entries()) {
      const target = (mistake.reference.split('/')[0] ?? mistake.reference).trim()
      if (!target) continue
      const cloze = maskEnglishTermInSentence(target, mistake.stem)
      const clue = firstLetterCue(target)
      pushQuestion({
        prompt: cloze ? `错词复听第 ${index + 1} 题：${cloze}` : `错词复听第 ${index + 1} 题（提示：${clue}）`,
        acceptedAnswers: mistake.reference.split(/\r?\n|\s*\/\s*/u).map(item => item.trim()).filter(Boolean).slice(0, 10),
        hint: `首字母提示：${clue}${mistake.note ? ` · ${mistake.note.slice(0, 160)}` : ''}`,
        spokenText: target,
        englishSheet: { style: input.style, mode: input.mode, cue: (cloze ?? clue).slice(0, 500), lineCount: target.length > 18 ? 2 : 1 },
        rubric: `逐字母复核曾写错的「${target}」（上次记录：${mistake.answer || '空'}），注意拼写与词形。`,
        concepts: [scope.concept],
      })
    }
    if (!questions.length) throw new Error('所选英语错题缺少参考答案，请先补充参考答案后再生成复听卷')
  }

  return buildDictationExamVersion(input, 'english', scope.scopeTitle, questions)
}
