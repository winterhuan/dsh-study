import { normalizedAnswer } from "./scoring.js";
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
function makeRational(num, den) {
    if (den === 0n)
        return undefined;
    if (den < 0n) {
        num = -num;
        den = -den;
    }
    const d = gcd(num, den);
    return { num: num / d, den: den / d };
}
function formatRational(value) {
    if (value.den === 1n)
        return value.num.toString();
    // Check terminating decimal (denominator only has factors 2 and 5).
    let d = value.den;
    let twos = 0, fives = 0;
    while (d % 2n === 0n) {
        d /= 2n;
        twos += 1;
    }
    while (d % 5n === 0n) {
        d /= 5n;
        fives += 1;
    }
    if (d === 1n) {
        const scale = Math.max(twos, fives);
        const mult = (2n ** BigInt(scale - twos)) * (5n ** BigInt(scale - fives));
        const scaled = value.num * mult;
        const neg = scaled < 0n ? '-' : '';
        const digits = (scaled < 0n ? -scaled : scaled).toString().padStart(scale + 1, '0');
        const intPart = digits.slice(0, digits.length - scale);
        const fracPart = digits.slice(digits.length - scale).replace(/0+$/u, '');
        return fracPart ? `${neg}${intPart}.${fracPart}` : `${neg}${intPart}`;
    }
    return `${value.num}/${value.den}`;
}
/** Safely evaluate a pure arithmetic expression (`+ - * / ()` with integers or decimals) using exact rationals. */
export function evaluatePureArithmetic(raw) {
    const cleaned = raw
        .replace(/\\times/gu, '*')
        .replace(/\\div/gu, '/')
        .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/gu, '(($1)/($2))')
        .replace(/[×·✕✖＊]/gu, '*')
        .replace(/[÷∕／]/gu, '/')
        .replace(/[－−–—]/gu, '-')
        .replace(/[＋]/gu, '+')
        .replace(/[（]/gu, '(')
        .replace(/[）]/gu, ')')
        .replace(/[$]/gu, '')
        .replace(/\s+/gu, '');
    if (!cleaned || !/^[0-9.+\-*/()]+$/u.test(cleaned) || !/[+\-*/]/u.test(cleaned))
        return undefined;
    let pos = 0;
    function parseExpr() {
        let left = parseTerm();
        if (!left)
            return undefined;
        while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
            const op = cleaned[pos++];
            const right = parseTerm();
            if (!right)
                return undefined;
            left = makeRational(op === '+' ? left.num * right.den + right.num * left.den : left.num * right.den - right.num * left.den, left.den * right.den);
            if (!left)
                return undefined;
        }
        return left;
    }
    function parseTerm() {
        let left = parseFactor();
        if (!left)
            return undefined;
        while (pos < cleaned.length && (cleaned[pos] === '*' || cleaned[pos] === '/')) {
            const op = cleaned[pos++];
            const right = parseFactor();
            if (!right)
                return undefined;
            left = op === '*'
                ? makeRational(left.num * right.num, left.den * right.den)
                : makeRational(left.num * right.den, left.den * right.num);
            if (!left)
                return undefined;
        }
        return left;
    }
    function parseFactor() {
        if (cleaned[pos] === '+') {
            pos += 1;
            return parseFactor();
        }
        if (cleaned[pos] === '-') {
            pos += 1;
            const inner = parseFactor();
            return inner ? makeRational(-inner.num, inner.den) : undefined;
        }
        if (cleaned[pos] === '(') {
            pos += 1;
            const inner = parseExpr();
            if (!inner || cleaned[pos] !== ')')
                return undefined;
            pos += 1;
            return inner;
        }
        const match = cleaned.slice(pos).match(/^(\d+)(?:\.(\d+))?/u);
        if (!match)
            return undefined;
        pos += match[0].length;
        const frac = match[2] ?? '';
        return makeRational(BigInt(match[1] + frac), 10n ** BigInt(frac.length));
    }
    const result = parseExpr();
    if (!result || pos !== cleaned.length)
        return undefined;
    return formatRational(result);
}
/** Extract a standalone pure-arithmetic expression from a short calculation prompt if unambiguous. */
function extractPureExpression(prompt) {
    if (/余|写商|约等于|≈|估算|多少|米|厘米|克|元|时|分/u.test(prompt))
        return undefined;
    const stripped = prompt
        .replace(/^(?:计算|口算|竖式计算|脱式计算|列竖式计算|直接写出得数|求值)[：:\s]*/u, '')
        .replace(/[$]/gu, '')
        .trim()
        .replace(/[=＝]\s*(?:（\s*）|\(\s*\)|□|\?|？|_+)?\s*$/u, '')
        .trim();
    if (stripped.length > 80)
        return undefined;
    return evaluatePureArithmetic(stripped) !== undefined ? stripped : undefined;
}
/** Check pure arithmetic questions in a math draft and return mismatch warnings for parent inspection. */
export function verifyMathDraftQuestions(questions) {
    const warnings = [];
    for (const question of questions) {
        if (question.kind === 'single-choice' || question.kind === 'true-false' || question.kind === 'word-problem')
            continue;
        const expression = extractPureExpression(question.prompt);
        if (!expression)
            continue;
        const computed = evaluatePureArithmetic(expression);
        if (!computed)
            continue;
        const ruleCheck = {
            ...question,
            answerRules: {
                caseSensitive: false,
                ignoreSpaces: true,
                ignorePunctuation: false,
                ignoreHyphen: false,
                contractionInsensitive: false,
                normalizeMathOperators: true,
                normalizeTrailingZeros: true,
                normalizeRemainder: false,
                equivalentFractionDecimal: true,
                normalizeUnitAlias: false,
            },
        };
        const expectedNorm = normalizedAnswer(ruleCheck, computed);
        const matches = question.acceptedAnswers.some(answer => normalizedAnswer(ruleCheck, answer) === expectedNorm);
        if (!matches) {
            warnings.push({
                questionId: question.id,
                expression,
                computed,
                acceptedAnswers: question.acceptedAnswers,
                message: `纯算术验算结果 ${computed} 与当前标准答案（${question.acceptedAnswers.join(' / ')}）不一致，请家长核对`,
            });
        }
    }
    return warnings;
}
//# sourceMappingURL=math-check.js.map