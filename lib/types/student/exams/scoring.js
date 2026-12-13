const UNIT_ALIASES = [
    [/平方千米/gu, 'km2'], [/平方米/gu, 'm2'], [/平方分米/gu, 'dm2'], [/平方厘米/gu, 'cm2'], [/平方毫米/gu, 'mm2'],
    [/立方米/gu, 'm3'], [/立方分米/gu, 'dm3'], [/立方厘米/gu, 'cm3'],
    [/千米|公里/gu, 'km'], [/分米/gu, 'dm'], [/厘米/gu, 'cm'], [/毫米/gu, 'mm'], [/米/gu, 'm'],
    [/千克|公斤/gu, 'kg'], [/毫克/gu, 'mg'], [/克/gu, 'g'], [/吨/gu, 't'],
    [/毫升/gu, 'ml'], [/升/gu, 'l'],
    [/小时/gu, 'h'], [/分钟/gu, 'min'], [/秒钟/gu, 's'],
];
function gcd(a, b) {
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
        let num = BigInt(frac[1]);
        let den = BigInt(frac[2]);
        if (den === 0n)
            return undefined;
        if (den < 0n) {
            num = -num;
            den = -den;
        }
        const d = gcd(num, den);
        return `${num / d}/${den / d}`;
    }
    const dec = clean.match(/^([+-]?)(\d+)(?:\.(\d+))?$/u);
    if (dec) {
        const sign = dec[1] === '-' ? -1n : 1n;
        const whole = dec[2];
        const part = dec[3] ?? '';
        const den = 10n ** BigInt(part.length);
        const num = sign * BigInt(whole + part);
        const d = gcd(num, den);
        return `${num / d}/${den / d}`;
    }
    return undefined;
}
function stripTrailingZeros(text) {
    return text.replace(/(\d+\.\d*?[1-9])0+(?!\d)/gu, '$1').replace(/(\d+)\.0+(?!\d)/gu, '$1');
}
function resolvedRules(question) {
    return {
        caseSensitive: question.answerRules?.caseSensitive ?? question.caseSensitive,
        ignoreSpaces: question.answerRules?.ignoreSpaces ?? question.normalizeSpaces,
        ignorePunctuation: question.answerRules?.ignorePunctuation ?? false,
        ignoreHyphen: question.answerRules?.ignoreHyphen ?? false,
        contractionInsensitive: question.answerRules?.contractionInsensitive ?? false,
        normalizeMathOperators: question.answerRules?.normalizeMathOperators ?? false,
        normalizeTrailingZeros: question.answerRules?.normalizeTrailingZeros ?? false,
        normalizeRemainder: question.answerRules?.normalizeRemainder ?? false,
        equivalentFractionDecimal: question.answerRules?.equivalentFractionDecimal ?? false,
        normalizeUnitAlias: question.answerRules?.normalizeUnitAlias ?? false,
    };
}
const UNAMBIGUOUS_ENGLISH_CONTRACTIONS = [
    [/\bi['’]m\b/gu, 'i am'],
    [/\byou['’]re\b/gu, 'you are'],
    [/\bwe['’]re\b/gu, 'we are'],
    [/\bthey['’]re\b/gu, 'they are'],
    [/\bisn['’]t\b/gu, 'is not'],
    [/\baren['’]t\b/gu, 'are not'],
    [/\bwasn['’]t\b/gu, 'was not'],
    [/\bweren['’]t\b/gu, 'were not'],
    [/\bdon['’]t\b/gu, 'do not'],
    [/\bdoesn['’]t\b/gu, 'does not'],
    [/\bdidn['’]t\b/gu, 'did not'],
    [/\bcan['’]t\b/gu, 'cannot'],
    [/\bcan\s+not\b/gu, 'cannot'],
    [/\bwon['’]t\b/gu, 'will not'],
    [/\bhaven['’]t\b/gu, 'have not'],
    [/\bhasn['’]t\b/gu, 'has not'],
    [/\bhadn['’]t\b/gu, 'had not'],
    [/\bwouldn['’]t\b/gu, 'would not'],
    [/\bcouldn['’]t\b/gu, 'could not'],
    [/\bshouldn['’]t\b/gu, 'should not'],
    [/\blet['’]s\b/gu, 'let us'],
    [/\bthat['’]s\b/gu, 'that is'],
    [/\bwhat['’]s\b/gu, 'what is'],
    [/\bwhere['’]s\b/gu, 'where is'],
    [/\bwho['’]s\b/gu, 'who is'],
    [/\bthere['’]s\b/gu, 'there is'],
    [/\bi['’]ve\b/gu, 'i have'],
    [/\byou['’]ve\b/gu, 'you have'],
    [/\bwe['’]ve\b/gu, 'we have'],
    [/\bthey['’]ve\b/gu, 'they have'],
    [/\bi['’]ll\b/gu, 'i will'],
    [/\byou['’]ll\b/gu, 'you will'],
    [/\bhe['’]ll\b/gu, 'he will'],
    [/\bshe['’]ll\b/gu, 'she will'],
    [/\bit['’]ll\b/gu, 'it will'],
    [/\bwe['’]ll\b/gu, 'we will'],
    [/\bthey['’]ll\b/gu, 'they will'],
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
    if (rules.contractionInsensitive) {
        text = expandUnambiguousContractions(text).replace(/['’]/gu, '');
    }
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
    if (question.kind === 'mental-math' && question.subItems?.length) {
        const parts = response.split(/\r?\n|[,，;；]+/u).map(item => item.trim()).filter(Boolean);
        let matched = 0;
        for (let index = 0; index < question.subItems.length; index += 1) {
            const sub = question.subItems[index];
            const learner = parts[index] ?? '';
            if (learner && sub.acceptedAnswers.some(expected => normalizedAnswer(question, expected) === normalizedAnswer(question, learner)))
                matched += 1;
        }
        const total = question.subItems.length;
        if (matched === total)
            return { questionId: question.id, response, status: 'correct', score: question.maxPoints, reason: `口算题组全部 ${total} 小题均匹配固定版本答案` };
        if (matched > 0) {
            const partialScore = Math.round((question.maxPoints * matched / total) * 100) / 100;
            return { questionId: question.id, response, status: 'partial', score: partialScore, reason: `口算题组匹配 ${matched} / ${total} 小题，请核对` };
        }
        return { questionId: question.id, response, status: 'incorrect', score: 0, reason: `口算题组匹配 0 / ${total} 小题，请核对` };
    }
    const normalize = (value) => normalizedAnswer(question, value);
    const matches = question.acceptedAnswers.some(value => normalize(value) === normalize(response));
    return {
        questionId: question.id,
        response,
        status: matches ? 'correct' : 'incorrect',
        score: matches ? question.maxPoints : 0,
        reason: matches ? '符合固定版本的可接受答案' : '未匹配固定版本的可接受答案，请核对',
    };
}
//# sourceMappingURL=scoring.js.map