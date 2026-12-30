/** Fixed-version answer matching shared by online submissions and transcribed paper answers. */
import { makeAnswerRules } from "./schema.js";
const UNIT_ALIASES = [
    [/平方千米/gu, 'km2'], [/平方米/gu, 'm2'], [/平方分米/gu, 'dm2'], [/平方厘米/gu, 'cm2'], [/平方毫米/gu, 'mm2'],
    [/立方米/gu, 'm3'], [/立方分米/gu, 'dm3'], [/立方厘米/gu, 'cm3'],
    [/千米|公里/gu, 'km'], [/分米/gu, 'dm'], [/厘米/gu, 'cm'], [/毫米/gu, 'mm'], [/米/gu, 'm'],
    [/千克|公斤/gu, 'kg'], [/毫克/gu, 'mg'], [/克/gu, 'g'], [/吨/gu, 't'],
    [/毫升/gu, 'ml'], [/升/gu, 'l'],
    [/小时/gu, 'h'], [/分钟/gu, 'min'], [/秒钟/gu, 's'],
];
/** Compute positive greatest common divisor for two bigints (returning `1n` when both are zero). */
export function bigintGcd(a, b) {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y !== 0n) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x || 1n;
}
/** Parse a plain integer, decimal or simple fraction (`a/b`) into a canonical reduced rational string `p/q`. */
function parseSimpleRational(text) {
    const clean = text.trim();
    const frac = clean.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/u);
    if (frac) {
        let num = BigInt(frac[1]), den = BigInt(frac[2]);
        if (den === 0n)
            return undefined;
        if (den < 0n) {
            num = -num;
            den = -den;
        }
        const d = bigintGcd(num, den);
        return `${num / d}/${den / d}`;
    }
    const dec = clean.match(/^([+-]?)(\d+)(?:\.(\d+))?$/u);
    if (!dec)
        return undefined;
    const sign = dec[1] === '-' ? -1n : 1n;
    const part = dec[3] ?? '';
    const den = 10n ** BigInt(part.length), num = sign * BigInt(dec[2] + part), d = bigintGcd(num, den);
    return `${num / d}/${den / d}`;
}
const stripTrailingZeros = (text) => text.replace(/(\d+\.\d*?[1-9])0+(?!\d)/gu, '$1').replace(/(\d+)\.0+(?!\d)/gu, '$1');
function resolvedRules(question) {
    return makeAnswerRules({
        caseSensitive: question.answerRules?.caseSensitive ?? question.caseSensitive,
        ignoreSpaces: question.answerRules?.ignoreSpaces ?? question.normalizeSpaces,
        ...(question.answerRules ?? {}),
    });
}
const UNAMBIGUOUS_ENGLISH_CONTRACTIONS = [
    [/\bi['’]m\b/gu, 'i am'], [/\b(you|we|they)['’]re\b/gu, '$1 are'],
    [/\b(is|are|was|were|do|does|did|have|has|had|would|could|should)n['’]t\b/gu, '$1 not'],
    [/\b(?:can['’]t|can\s+not)\b/gu, 'cannot'], [/\bwon['’]t\b/gu, 'will not'], [/\blet['’]s\b/gu, 'let us'],
    [/\b(that|what|where|who|there)['’]s\b/gu, '$1 is'],
    [/\b(i|you|we|they)['’]ve\b/gu, '$1 have'], [/\b(i|you|he|she|it|we|they)['’]ll\b/gu, '$1 will'],
];
function expandUnambiguousContractions(text) {
    let out = text;
    for (const [pattern, replacement] of UNAMBIGUOUS_ENGLISH_CONTRACTIONS)
        out = out.replace(pattern, replacement);
    return out;
}
/** Normalize one candidate or learner answer string strictly according to the sealed question rules. */
export function normalizedAnswer(question, value) {
    const rules = resolvedRules(question);
    let text = value.normalize('NFKC').trim();
    if (rules.normalizeMathOperators) {
        text = text
            .replace(/\s*\[(?:退位点|进位):[^\]]+\]\s*$/u, '')
            .replace(/[×·✕✖＊*]/gu, '*')
            .replace(/[÷∕／/]/gu, '/')
            .replace(/[∶：]/gu, ':')
            .replace(/[＝=]/gu, '=')
            .replace(/[－−–—]/gu, '-')
            .replace(/[＋]/gu, '+')
            .replace(/[＜]/gu, '<')
            .replace(/[＞]/gu, '>');
    }
    if (rules.normalizeRemainder) {
        text = text.replace(/^\s*([+-]?\d+)\s*(?:……|\.{3,}|…+|余|余数|r)\s*(\d+)\s*$/iu, '$1...$2');
    }
    if (rules.normalizeUnitAlias) {
        for (const [pattern, replacement] of UNIT_ALIASES)
            text = text.replace(pattern, replacement);
    }
    if (!rules.caseSensitive)
        text = text.toLowerCase();
    if (rules.contractionInsensitive)
        text = expandUnambiguousContractions(text).replace(/['’]/gu, '');
    if (rules.ignoreHyphen)
        text = text.replace(/[-‐‑‒–—]/gu, ' ');
    if (rules.ignorePunctuation)
        text = text.replace(/[.,;:!?"“”‘’()[\]{}，。！？；：、（）《》【】「」『』……—·]/gu, ' ');
    text = rules.ignoreSpaces ? text.replace(/\s+/gu, '') : text.replace(/\s+/gu, ' ').trim();
    if (rules.normalizeTrailingZeros)
        text = stripTrailingZeros(text);
    if (rules.equivalentFractionDecimal) {
        const rational = parseSimpleRational(text);
        if (rational)
            return `Q:${rational}`;
    }
    return text;
}
/** Only the sealed rules determine a suggestion; final results require parent confirmation. */
export function scoreExamAnswer(question, response) {
    if (!response.trim())
        return { questionId: question.id, response, status: 'blank', score: 0, reason: '已确认未作答' };
    if (question.kind === 'short-answer') {
        return { questionId: question.id, response, status: 'pending', score: null, reason: '简答／仿写题需由家长对照参考答案与采分要点核验打分' };
    }
    if ((question.kind === 'mental-math' || question.kind === 'fill') && question.subItems?.length) {
        const parts = response.split(/\r?\n|[,，;；、]+/u).map(item => item.trim()).filter(Boolean);
        let matched = 0;
        for (let index = 0; index < question.subItems.length; index += 1) {
            const sub = question.subItems[index];
            const learner = parts[index] ?? '';
            if (learner && sub.acceptedAnswers.some(expected => normalizedAnswer(question, expected) === normalizedAnswer(question, learner)))
                matched += 1;
        }
        const total = question.subItems.length;
        if (matched === total)
            return { questionId: question.id, response, status: 'correct', score: question.maxPoints, reason: `全部 ${total} 个分项均匹配固定版本答案` };
        if (matched > 0) {
            const partialScore = Math.round((question.maxPoints * matched / total) * 100) / 100;
            return { questionId: question.id, response, status: 'partial', score: partialScore, reason: `匹配 ${matched} / ${total} 个分项，请核对` };
        }
        return { questionId: question.id, response, status: 'incorrect', score: 0, reason: `匹配 0 / ${total} 个分项，请核对` };
    }
    const matches = question.acceptedAnswers.some(value => normalizedAnswer(question, value) === normalizedAnswer(question, response));
    // A historical key may be a worked explanation. A text mismatch alone cannot settle a reused original.
    if (!matches && (question.mistakeRef?.mode === 'redo' || question.workbookRef || question.bankQuestionId)) {
        return { questionId: question.id, response, status: 'pending', score: null, reason: '作答和原题参考答案的文字不一致，请核对解题过程和结果。' };
    }
    return {
        questionId: question.id,
        response,
        status: matches ? 'correct' : 'incorrect',
        score: matches ? question.maxPoints : 0,
        reason: matches ? '符合固定版本的可接受答案' : '未匹配固定版本的可接受答案，请核对',
    };
}
//# sourceMappingURL=scoring.js.map