/** Deterministic builder for Chinese grid-ruled dictation and poem/passage recitation paper drafts. */
import { dictationSentence } from "./dictation-sources.js";
import { maskChineseRecitation } from "../tutoring/recitation.js";
import { examPageRanges, examVersionSchema, } from "./schema.js";
const HAN_CHAR = /[㐀-鿿豈-﫿]/u;
function hanLength(text) {
    const count = [...text].filter(char => HAN_CHAR.test(char)).length;
    return Math.max(1, Math.min(24, count || [...text.trim()].length || 1));
}
function maskedContextCue(term, allTerms, sentence, meaning) {
    const cleanTerm = term.trim();
    if (sentence && sentence.includes(cleanTerm)) {
        let cleaned = sentence.replace(/^#{1,6}\s+[^\n]*?(?=\s+[㐀-鿿豈-﫿])/u, '').replace(/^#{1,6}\s+/u, '').trim();
        const terms = [...new Set([cleanTerm, ...allTerms.map(item => item.trim()).filter(Boolean)])].sort((a, b) => b.length - a.length);
        for (const target of terms) {
            if (cleaned.includes(target))
                cleaned = cleaned.replaceAll(target, '□'.repeat(Math.max(1, [...target].length)));
        }
        return cleaned.slice(0, 200);
    }
    if (meaning?.trim())
        return meaning.trim().slice(0, 200);
    return undefined;
}
/**
 * Deterministically construct an editable Chinese dictation or recitation ExamVersion without invoking a model.
 * @param input - Validated parent request specifying wordbook or lesson source and print grid style.
 * @param scope - Verified lesson title and concept reference bound to the current textbook revision.
 * @param items - Confirmed Chinese wordbook entries (for wordbook dictation) or segmented passage lines (for recitation).
 * @returns Validated ExamVersion draft ready for parent inspection, sealing and A4 grid printing.
 */
export function buildChineseDictationDraft(input, scope, items) {
    const questions = [];
    const baseRules = {
        caseSensitive: false,
        ignoreSpaces: true,
        ignorePunctuation: true,
        ignoreHyphen: false,
        contractionInsensitive: false,
        normalizeMathOperators: false,
        normalizeTrailingZeros: false,
        normalizeRemainder: false,
        equivalentFractionDecimal: false,
        normalizeUnitAlias: false,
    };
    if (input.source === 'wordbook') {
        const entries = items.entries ?? [];
        if (!entries.length)
            throw new Error('未找到可生成听写卷的语文字词');
        const allTerms = entries.map(item => item.term);
        for (const [index, entry] of entries.entries()) {
            const concept = scope.entryConcepts?.get(entry.id) ?? scope.concept;
            const sentence = dictationSentence(entry, concept);
            const cue = maskedContextCue(entry.term, allTerms, sentence, entry.meaning);
            const pinyin = entry.pinyin.trim() || undefined;
            const gridCount = hanLength(entry.term);
            const prompt = input.style === 'pinyin-tianzi' && pinyin
                ? `看拼音写词语：${pinyin}${cue ? `（提示：${cue}）` : ''}`
                : `听写第 ${index + 1} 词（共 ${gridCount} 字）${cue ? `｜语境提示：${cue}` : ''}`;
            const spokenText = cue ? `请听写：${entry.term}。语境提示：${cue.replace(/□+/gu, entry.term)}` : `请听写：${entry.term}`;
            questions.push({
                id: `q${index + 1}`,
                kind: 'dictation',
                prompt,
                options: [],
                maxPoints: input.pointsPerQuestion,
                acceptedAnswers: [entry.term],
                hint: cue ?? (pinyin ? `拼音提示：${pinyin}` : '注意笔画与偏旁结构'),
                normalizeSpaces: true,
                caseSensitive: false,
                answerRules: baseRules,
                ...(input.includeAudioPrompt ? { audioPrompt: { kind: 'tts', text: spokenText.slice(0, 1200), showText: false } } : {}),
                chineseSheet: {
                    style: input.style,
                    ...(pinyin ? { pinyin } : {}),
                    ...(cue ? { cue } : {}),
                    gridCount,
                    wordbookEntryId: entry.id,
                },
                rubric: `逐字核对「${entry.term}」的笔画、偏旁与字形，勿忽略错别字。`,
                concepts: [concept],
            });
        }
    }
    else if (input.source === 'mistakes') {
        const mistakes = items.mistakes ?? [];
        if (!mistakes.length)
            throw new Error('未找到可生成错字复听卷的语文错题');
        const targets = mistakes.map(item => (item.reference.split('/')[0] ?? item.reference).trim() || item.stem.trim()).filter(Boolean);
        for (const [index, mistake] of mistakes.entries()) {
            const target = (mistake.reference.split('/')[0] ?? mistake.reference).trim();
            if (!target)
                continue;
            const isRecitation = mistake.errorTags.includes('recitation') || [...target].length > 8;
            const gridCount = hanLength(target);
            const safeStem = maskedContextCue(target, targets, mistake.stem);
            const prompt = isRecitation
                ? `错题复默（${gridCount} 字）：${maskChineseRecitation(target, input.maskMode)}`
                : `错字复听第 ${index + 1} 词（共 ${gridCount} 字）${safeStem ? `｜提示：${safeStem}` : ''}`;
            const spokenText = isRecitation ? `请复默：${target}` : `请复听错字：${target}`;
            questions.push({
                id: `q${questions.length + 1}`,
                kind: isRecitation ? 'recitation' : 'dictation',
                prompt,
                options: [],
                maxPoints: input.pointsPerQuestion,
                acceptedAnswers: [target],
                hint: isRecitation ? maskChineseRecitation(target, 'clue') : `原错因提示：${mistake.note || '注意容易写错的笔画和偏旁'}`,
                normalizeSpaces: true,
                caseSensitive: false,
                answerRules: baseRules,
                ...(input.includeAudioPrompt ? { audioPrompt: { kind: 'tts', text: spokenText.slice(0, 1200), showText: false } } : {}),
                chineseSheet: {
                    style: isRecitation ? 'recitation-lines' : (input.style === 'recitation-lines' ? 'tianzi' : input.style),
                    ...(safeStem ? { cue: safeStem.slice(0, 500) } : {}),
                    gridCount,
                },
                rubric: `逐字复核曾写错的「${target}」（上次记录：${mistake.answer || '空'}），确认字形无误。`,
                concepts: [scope.concept],
            });
        }
        if (!questions.length)
            throw new Error('所选语文错题缺少参考答案，请先补充参考答案后再生成复听卷');
    }
    else {
        const segments = items.segments ?? [];
        if (!segments.length)
            throw new Error('未找到可生成默写卷的课文句子');
        for (const [index, segment] of segments.entries()) {
            const masked = maskChineseRecitation(segment.text, input.maskMode);
            const gridCount = hanLength(segment.text);
            const prompt = input.maskMode === 'clue'
                ? `按提示默写：${masked}`
                : `背诵并默写第 ${index + 1} 句（共 ${gridCount} 字）`;
            questions.push({
                id: `q${index + 1}`,
                kind: 'recitation',
                prompt,
                options: [],
                maxPoints: input.pointsPerQuestion,
                acceptedAnswers: [segment.text],
                hint: maskChineseRecitation(segment.text, 'clue'),
                normalizeSpaces: true,
                caseSensitive: false,
                answerRules: baseRules,
                ...(input.includeAudioPrompt ? { audioPrompt: { kind: 'tts', text: `请默写：${segment.text}`.slice(0, 1200), showText: false } } : {}),
                chineseSheet: {
                    style: input.style === 'pinyin-tianzi' ? 'tianzi' : input.style,
                    cue: masked.slice(0, 500),
                    gridCount,
                },
                rubric: `逐字核对默写内容「${segment.text}」，检查漏字、添字与错别字。`,
                concepts: [scope.concept],
            });
        }
    }
    const totalPoints = Math.round(questions.reduce((sum, question) => sum + question.maxPoints, 0) * 100) / 100;
    const pageRanges = examPageRanges({ questions });
    return examVersionSchema.parse({
        paperId: input.paperId,
        title: input.title,
        subject: 'chinese',
        bookId: input.bookId,
        firstMode: input.firstMode,
        scopeTitle: scope.scopeTitle,
        rules: { kind: 'exam', feedback: 'after-submit', timeLimitMinutes: null, hintsAllowed: false },
        questions,
        pageRanges,
        totalPoints,
    });
}
//# sourceMappingURL=chinese-dictation.js.map