/** Deterministic builder for English four-line/lined vocabulary dictation and mistake re-dictation drafts. */
import { dictationSentence } from "./dictation-sources.js";
import { examPageRanges, examVersionSchema, } from "./schema.js";
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}
function maskEnglishTermInSentence(term, sentence) {
    if (!sentence?.trim())
        return undefined;
    const clean = sentence
        .replace(/^#{1,6}\s+/gmu, '')
        .replace(/!\[[^\]]*\]\([^)]*\)/gu, '')
        .replace(/\s+/gu, ' ')
        .trim();
    if (!clean)
        return undefined;
    const pattern = new RegExp(`(?<![A-Za-z])${escapeRegex(term.trim())}(?![A-Za-z])`, 'giu');
    if (!pattern.test(clean))
        return undefined;
    const blank = '_'.repeat(Math.max(4, Math.min(14, term.trim().length + 2)));
    return clean.replace(pattern, blank).slice(0, 260);
}
function firstLetterCue(term) {
    return term
        .trim()
        .split(/(\s+)/u)
        .map(part => /^[A-Za-z]/u.test(part) ? `${part[0]}${'_'.repeat(Math.max(1, part.length - 1))}` : part)
        .join('');
}
/**
 * Deterministically construct an editable English dictation/spelling ExamVersion without invoking a model.
 * Strictly hides target English spellings in student prompts while preserving optional TTS prompts and wordbook linkage.
 */
export function buildEnglishDictationDraft(input, scope, items) {
    const questions = [];
    const baseRules = {
        caseSensitive: false,
        ignoreSpaces: true,
        ignorePunctuation: true,
        ignoreHyphen: true,
        contractionInsensitive: true,
        normalizeMathOperators: false,
        normalizeTrailingZeros: false,
        normalizeRemainder: false,
        equivalentFractionDecimal: false,
        normalizeUnitAlias: false,
    };
    if (input.source === 'wordbook') {
        const entries = items.entries ?? [];
        if (!entries.length)
            throw new Error('未找到可生成听写卷的英语生词');
        for (const [index, entry] of entries.entries()) {
            const concept = scope.entryConcepts?.get(entry.id) ?? scope.concept;
            const sentence = dictationSentence(entry, concept);
            const meaning = entry.meaning.trim();
            const cloze = maskEnglishTermInSentence(entry.term, sentence);
            const clue = firstLetterCue(entry.term);
            let prompt;
            let cue;
            if (input.mode === 'meaning-spell') {
                if (meaning) {
                    prompt = `看中文写英文：${meaning}`;
                    cue = meaning;
                }
                else if (cloze) {
                    prompt = `根据句意拼写（释义待补充）：${cloze}`;
                    cue = cloze;
                }
                else {
                    prompt = `按首字母拼写第 ${index + 1} 词（释义待补充）：${clue}`;
                    cue = clue;
                }
            }
            else if (input.mode === 'context-cloze') {
                if (cloze) {
                    prompt = `补全句子拼写：${cloze}${meaning ? `（${meaning}）` : ''}`;
                    cue = cloze;
                }
                else {
                    prompt = `听音或看义拼写第 ${index + 1} 词${meaning ? `（${meaning}）` : `（提示：${clue}）`}`;
                    cue = meaning || clue;
                }
            }
            else {
                prompt = `Listen and spell #${index + 1}${input.includeMeaningPrompt && meaning ? `（${meaning}）` : ''}`;
                cue = input.includeMeaningPrompt && meaning ? meaning : undefined;
            }
            const spokenText = cloze && input.mode === 'context-cloze'
                ? `${entry.term}. ${sentence?.replace(/\s+/gu, ' ').trim() ?? ''}`.trim()
                : entry.term;
            questions.push({
                id: `q${index + 1}`,
                kind: 'dictation',
                prompt,
                options: [],
                maxPoints: input.pointsPerQuestion,
                acceptedAnswers: [entry.term],
                hint: `首字母提示：${clue}${entry.reading ? ` · /${entry.reading}/` : ''}`,
                normalizeSpaces: true,
                caseSensitive: false,
                answerRules: baseRules,
                ...(input.includeAudioPrompt ? { audioPrompt: { kind: 'tts', text: spokenText.slice(0, 1200), showText: false } } : {}),
                englishSheet: {
                    style: input.style,
                    mode: input.mode,
                    ...(cue ? { cue: cue.slice(0, 500) } : {}),
                    lineCount: entry.term.length > 18 ? 2 : 1,
                    wordbookEntryId: entry.id,
                },
                rubric: `逐字母核对「${entry.term}」拼写与大小写${meaning ? `（${meaning}）` : ''}。`,
                concepts: [concept],
            });
        }
    }
    else {
        const mistakes = items.mistakes ?? [];
        if (!mistakes.length)
            throw new Error('未找到可生成错词复听卷的英语错题');
        for (const [index, mistake] of mistakes.entries()) {
            const target = (mistake.reference.split('/')[0] ?? mistake.reference).trim();
            if (!target)
                continue;
            const cloze = maskEnglishTermInSentence(target, mistake.stem);
            const clue = firstLetterCue(target);
            const prompt = cloze
                ? `错词复听第 ${index + 1} 题：${cloze}`
                : `错词复听第 ${index + 1} 题（提示：${clue}）`;
            questions.push({
                id: `q${questions.length + 1}`,
                kind: 'dictation',
                prompt,
                options: [],
                maxPoints: input.pointsPerQuestion,
                acceptedAnswers: mistake.reference.split(/\r?\n|\s*\/\s*/u).map(item => item.trim()).filter(Boolean).slice(0, 10),
                hint: `首字母提示：${clue}${mistake.note ? ` · ${mistake.note.slice(0, 160)}` : ''}`,
                normalizeSpaces: true,
                caseSensitive: false,
                answerRules: baseRules,
                ...(input.includeAudioPrompt ? { audioPrompt: { kind: 'tts', text: target.slice(0, 1200), showText: false } } : {}),
                englishSheet: {
                    style: input.style,
                    mode: input.mode,
                    ...(cloze ? { cue: cloze.slice(0, 500) } : { cue: clue }),
                    lineCount: target.length > 18 ? 2 : 1,
                },
                rubric: `逐字母复核曾写错的「${target}」（上次记录：${mistake.answer || '空'}），注意拼写与词形。`,
                concepts: [scope.concept],
            });
        }
        if (!questions.length)
            throw new Error('所选英语错题缺少参考答案，请先补充参考答案后再生成复听卷');
    }
    const totalPoints = Math.round(questions.reduce((sum, question) => sum + question.maxPoints, 0) * 100) / 100;
    const pageRanges = examPageRanges({ questions });
    return examVersionSchema.parse({
        paperId: input.paperId,
        title: input.title,
        subject: 'english',
        bookId: input.bookId,
        firstMode: input.firstMode,
        scopeTitle: scope.scopeTitle,
        rules: { kind: 'exam', feedback: 'after-submit', timeLimitMinutes: null, hintsAllowed: false },
        questions,
        pageRanges,
        totalPoints,
    });
}
//# sourceMappingURL=english-dictation.js.map