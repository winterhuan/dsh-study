/** Deterministic zero-LLM primary math paper generator (mental math, column arithmetic, fill-box, compare, mixed ops). */
import { z } from 'zod';
import { examVersionSchema, QUESTIONS_PER_EXAM_PAGE } from "./schema.js";
/** Twelve grade-covering deterministic primary-math calculation templates. */
export const MENTAL_MATH_TEMPLATES = [
    'add-sub-20',
    'mul-div-table',
    'multi-digit-add-sub',
    'multi-digit-mul-div',
    'division-remainder',
    'decimal-fraction',
    'unit-conversion',
    'column-add-sub',
    'column-mul-div',
    'fill-box',
    'compare-ops',
    'mixed-ops',
];
/** Validated options for building a deterministic primary-math paper draft. */
export const mentalMathDraftSchema = z.object({
    paperId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u),
    title: z.string().trim().min(1).max(200),
    bookId: z.string().min(1).max(160),
    scopeTitle: z.string().trim().min(1).max(4000),
    firstMode: z.enum(['online', 'paper']).default('paper'),
    rules: z.object({
        kind: z.enum(['quiz', 'exam']),
        feedback: z.enum(['per-question', 'after-submit']),
        timeLimitMinutes: z.number().int().min(0).max(600).nullable(),
        hintsAllowed: z.boolean(),
    }).strict(),
    template: z.enum(MENTAL_MATH_TEMPLATES),
    count: z.number().int().min(3).max(36).default(18),
    totalPoints: z.number().positive().max(1000).default(100),
    seed: z.number().int().min(1).max(2_147_483_646).default(2026),
}).strict();
function createRng(seed) {
    let state = seed >>> 0 || 1;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}
function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
}
function gcd(a, b) {
    let x = Math.abs(a), y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x || 1;
}
function buildOneItem(template, rng, index) {
    if (template === 'add-sub-20') {
        const add = index % 2 === 0;
        if (add) {
            const a = randInt(rng, 2, 12), b = randInt(rng, Math.max(1, 10 - a), 20 - a);
            return { kind: 'mental-math', prompt: `$${a} + ${b} = $`, acceptedAnswers: [String(a + b)], hint: '可以先凑十，再加剩下的数', rubric: `${a} + ${b} = ${a + b}` };
        }
        const minuend = randInt(rng, 11, 20), sub = randInt(rng, Math.max(2, minuend - 9), minuend - 1);
        return { kind: 'mental-math', prompt: `$${minuend} - ${sub} = $`, acceptedAnswers: [String(minuend - sub)], hint: '可以用破十法或想加算减', rubric: `${minuend} - ${sub} = ${minuend - sub}` };
    }
    if (template === 'mul-div-table') {
        const a = randInt(rng, 2, 9), b = randInt(rng, 2, 9);
        if (index % 2 === 0)
            return { kind: 'mental-math', prompt: `$${a} \\times ${b} = $`, acceptedAnswers: [String(a * b)], hint: '想对应的乘法口诀', rubric: `${a} × ${b} = ${a * b}` };
        return { kind: 'mental-math', prompt: `$${a * b} \\div ${a} = $`, acceptedAnswers: [String(b)], hint: `想 ${a} 乘几等于 ${a * b}`, rubric: `${a * b} ÷ ${a} = ${b}` };
    }
    if (template === 'multi-digit-add-sub') {
        if (index % 2 === 0) {
            const a = randInt(rng, 120, 680), b = randInt(rng, 35, 290);
            return { kind: 'mental-math', prompt: `$${a} + ${b} = $`, acceptedAnswers: [String(a + b)], hint: '相同数位对齐，满十向前一位进 1', rubric: `${a} + ${b} = ${a + b}` };
        }
        const a = randInt(rng, 210, 950), b = randInt(rng, 45, a - 20);
        return { kind: 'mental-math', prompt: `$${a} - ${b} = $`, acceptedAnswers: [String(a - b)], hint: '不够减时向前一位退 1 当 10', rubric: `${a} - ${b} = ${a - b}` };
    }
    if (template === 'multi-digit-mul-div') {
        if (index % 2 === 0) {
            const a = randInt(rng, 12, 48), b = randInt(rng, 3, 9);
            return { kind: 'mental-math', prompt: `$${a} \\times ${b} = $`, acceptedAnswers: [String(a * b)], hint: '分别用个位和十位相乘，再把积相加', rubric: `${a} × ${b} = ${a * b}` };
        }
        const divisor = randInt(rng, 3, 9), quotient = randInt(rng, 11, 45);
        const dividend = divisor * quotient;
        return { kind: 'mental-math', prompt: `$${dividend} \\div ${divisor} = $`, acceptedAnswers: [String(quotient)], hint: '从高位除起，商写在对应数位上', rubric: `${dividend} ÷ ${divisor} = ${quotient}` };
    }
    if (template === 'division-remainder') {
        const divisor = randInt(rng, 3, 9), quotient = randInt(rng, 2, 12), rem = randInt(rng, 1, divisor - 1);
        const dividend = divisor * quotient + rem;
        return {
            kind: 'mental-math',
            prompt: `$${dividend} \\div ${divisor} = $（写商和余数）`,
            acceptedAnswers: [`${quotient}……${rem}`, `${quotient}...${rem}`, `${quotient}余${rem}`],
            hint: '记住余数一定要比除数小',
            rubric: `${dividend} ÷ ${divisor} = ${quotient}……${rem}（余数 ${rem} < ${divisor}）`,
        };
    }
    if (template === 'decimal-fraction') {
        if (index % 2 === 0) {
            const a10 = randInt(rng, 12, 85), b10 = randInt(rng, 5, 45);
            const add = index % 4 === 0;
            const res10 = add ? a10 + b10 : Math.max(a10, b10) - Math.min(a10, b10);
            const left = add ? a10 : Math.max(a10, b10), right = add ? b10 : Math.min(a10, b10);
            const fmt = (n) => (n / 10).toFixed(1).replace(/\.0$/u, '');
            return {
                kind: 'mental-math',
                prompt: `$${(left / 10).toFixed(1)} ${add ? '+' : '-'} ${(right / 10).toFixed(1)} = $`,
                acceptedAnswers: [fmt(res10)],
                hint: '先把小数点对齐，再按整数加减法计算',
                rubric: `${(left / 10).toFixed(1)} ${add ? '+' : '-'} ${(right / 10).toFixed(1)} = ${fmt(res10)}`,
            };
        }
        const den = [4, 5, 6, 8, 10][randInt(rng, 0, 4)];
        const a = randInt(rng, 1, den - 2), b = randInt(rng, 1, den - a);
        const num = a + b, d = gcd(num, den), rn = num / d, rd = den / d;
        const reduced = rd === 1 ? String(rn) : `${rn}/${rd}`;
        const unreduced = `${num}/${den}`;
        return {
            kind: 'mental-math',
            prompt: `$\\frac{${a}}{${den}} + \\frac{${b}}{${den}} = $`,
            acceptedAnswers: reduced === unreduced ? [reduced] : [reduced, unreduced],
            hint: '同分母分数相加，分母不变，分子相加并化简',
            rubric: `${a}/${den} + ${b}/${den} = ${unreduced}${reduced !== unreduced ? ` = ${reduced}` : ''}`,
        };
    }
    if (template === 'column-add-sub') {
        if (index % 2 === 0) {
            // Ensure carry on ones place for authentic column practice.
            const aOnes = randInt(rng, 4, 9), bOnes = randInt(rng, 10 - aOnes, 9);
            const a = randInt(rng, 12, 68) * 10 + aOnes, b = randInt(rng, 11, 29) * 10 + bOnes;
            return { kind: 'written-calculation', prompt: `列竖式计算：$${a} + ${b} = $`, acceptedAnswers: [String(a + b)], hint: '相同数位对齐，个位满十向十位进 1，别忘了加上进位 1', rubric: `竖式对齐，${a} + ${b} = ${a + b}` };
        }
        // Ensure borrow on ones place.
        const aOnes = randInt(rng, 0, 5), bOnes = randInt(rng, aOnes + 1, 9);
        const aTens = randInt(rng, 35, 92), bTens = randInt(rng, 11, aTens - 10);
        const a = aTens * 10 + aOnes, b = bTens * 10 + bOnes;
        return { kind: 'written-calculation', prompt: `列竖式计算：$${a} - ${b} = $`, acceptedAnswers: [String(a - b)], hint: '个位不够减向十位退 1 当 10，十位相减前先减去退走的 1', rubric: `竖式对齐并标记退位点，${a} - ${b} = ${a - b}` };
    }
    if (template === 'column-mul-div') {
        const a = randInt(rng, 23, 89), b = randInt(rng, 3, 9);
        return { kind: 'written-calculation', prompt: `列竖式计算：$${a} \\times ${b} = $`, acceptedAnswers: [String(a * b)], hint: '从个位乘起，满几十向前一位进几', rubric: `竖式计算 ${a} × ${b} = ${a * b}` };
    }
    if (template === 'fill-box') {
        const mode = index % 3;
        if (mode === 0) {
            const a = randInt(rng, 12, 48), x = randInt(rng, 13, 45);
            return { kind: 'mental-math', prompt: `填方框：$\\square + ${a} = ${a + x}$`, acceptedAnswers: [String(x)], hint: '用和减去已知加数求另一个加数', rubric: `${a + x} - ${a} = ${x}` };
        }
        if (mode === 1) {
            const sub = randInt(rng, 14, 39), diff = randInt(rng, 15, 48);
            return { kind: 'mental-math', prompt: `填方框：$\\square - ${sub} = ${diff}$`, acceptedAnswers: [String(sub + diff)], hint: '被减数 = 减数 + 差', rubric: `${sub} + ${diff} = ${sub + diff}` };
        }
        const tens = randInt(rng, 3, 8), subOnes = randInt(rng, 4, 9);
        return {
            kind: 'mental-math',
            prompt: `若 $${tens}\\square - ${subOnes}$ 是退位减法，$\\square$ 最大填（　）`,
            acceptedAnswers: [String(subOnes - 1)],
            hint: '退位减法要求被减数个位比减数个位小',
            rubric: `个位要小于 ${subOnes}，最大填 ${subOnes - 1}`,
        };
    }
    if (template === 'compare-ops') {
        const a = randInt(rng, 15, 48), b = randInt(rng, 12, 36);
        const leftVal = a + b;
        const delta = [-5, 0, 4][index % 3];
        const rightVal = leftVal + delta;
        const rel = leftVal > rightVal ? '>' : leftVal < rightVal ? '<' : '=';
        return {
            kind: 'mental-math',
            prompt: `在 $\\bigcirc$ 里填 $>$、$<$ 或 $=$：$${a} + ${b} \\bigcirc ${rightVal}$`,
            acceptedAnswers: [rel],
            hint: '先算出左边算式的得数，再和右边比较大小',
            rubric: `${a} + ${b} = ${leftVal}，所以填 ${rel}`,
        };
    }
    if (template === 'mixed-ops') {
        if (index % 2 === 0) {
            const a = randInt(rng, 15, 45), b = randInt(rng, 3, 8), c = randInt(rng, 4, 9);
            const val = a + b * c;
            return { kind: 'written-calculation', prompt: `脱式计算：$${a} + ${b} \\times ${c} = $`, acceptedAnswers: [String(val)], hint: '没有括号时先算乘法，再算加法', rubric: `${a} + ${b} × ${c} = ${a} + ${b * c} = ${val}` };
        }
        const b = randInt(rng, 12, 28), c = randInt(rng, 8, 22), k = randInt(rng, 2, 5);
        const val = (b + c) * k;
        return { kind: 'written-calculation', prompt: `脱式计算：$(${b} + ${c}) \\times ${k} = $`, acceptedAnswers: [String(val)], hint: '有小括号时先算括号里面的加法，再算乘法', rubric: `(${b} + ${c}) × ${k} = ${b + c} × ${k} = ${val}` };
    }
    const conversions = [
        { from: '米', to: '厘米', factor: 100, min: 2, max: 9 },
        { from: '分米', to: '厘米', factor: 10, min: 3, max: 18 },
        { from: '千米', to: '米', factor: 1000, min: 2, max: 8 },
        { from: '千克', to: '克', factor: 1000, min: 2, max: 7 },
        { from: '小时', to: '分钟', factor: 60, min: 2, max: 5 },
        { from: '平方米', to: '平方分米', factor: 100, min: 2, max: 9 },
    ];
    const unit = conversions[index % conversions.length];
    const value = randInt(rng, unit.min, unit.max);
    const result = value * unit.factor;
    return {
        kind: 'mental-math',
        prompt: `$${value}$ ${unit.from} $= $（　）${unit.to}`,
        acceptedAnswers: [String(result), `${result}${unit.to}`],
        hint: `先回忆 1 ${unit.from} 等于多少 ${unit.to}`,
        rubric: `1 ${unit.from} = ${unit.factor} ${unit.to}，所以 ${value} ${unit.from} = ${result} ${unit.to}`,
    };
}
/** Build a deterministic, exact-arithmetic math ExamVersion draft bound to one confirmed concept.
 * @param input - Template, count, scoring rules and paper metadata.
 * @param concept - Confirmed textbook concept reference from the active math book.
 * @returns Validated ExamVersion draft ready for parent review and sealing.
 */
export function buildDeterministicMentalMathDraft(input, concept) {
    const parsed = mentalMathDraftSchema.parse(input);
    const rng = createRng(parsed.seed);
    const seen = new Set();
    const generated = [];
    let attempts = 0;
    while (generated.length < parsed.count && attempts < parsed.count * 12) {
        attempts += 1;
        const item = buildOneItem(parsed.template, rng, generated.length);
        if (seen.has(item.prompt))
            continue;
        seen.add(item.prompt);
        generated.push(item);
    }
    const perQuestion = Math.floor((parsed.totalPoints / generated.length) * 100) / 100;
    const answerRules = {
        caseSensitive: false,
        ignoreSpaces: true,
        ignorePunctuation: false,
        ignoreHyphen: false,
        contractionInsensitive: false,
        normalizeMathOperators: true,
        normalizeTrailingZeros: true,
        normalizeRemainder: parsed.template === 'division-remainder',
        equivalentFractionDecimal: false,
        normalizeUnitAlias: parsed.template === 'unit-conversion',
    };
    const questions = generated.map((item, index) => ({
        id: `m${index + 1}`,
        kind: item.kind,
        prompt: item.prompt,
        options: [],
        maxPoints: index === generated.length - 1 ? Math.round((parsed.totalPoints - perQuestion * index) * 100) / 100 : perQuestion,
        acceptedAnswers: item.acceptedAnswers,
        hint: item.hint,
        normalizeSpaces: true,
        caseSensitive: false,
        answerRules,
        rubric: item.rubric,
        concepts: [concept],
    }));
    const isWritten = questions.every(q => q.kind === 'written-calculation');
    const pageSize = isWritten ? QUESTIONS_PER_EXAM_PAGE : 18;
    const pageRanges = [];
    for (let start = 0; start < questions.length; start += pageSize) {
        pageRanges.push({ start, end: Math.min(questions.length, start + pageSize) });
    }
    const rules = parsed.rules.kind === 'exam'
        ? { kind: 'exam', feedback: 'after-submit', timeLimitMinutes: parsed.rules.timeLimitMinutes, hintsAllowed: false }
        : parsed.rules;
    return examVersionSchema.parse({
        paperId: parsed.paperId,
        title: parsed.title,
        subject: 'math',
        bookId: parsed.bookId,
        firstMode: parsed.firstMode,
        scopeTitle: parsed.scopeTitle,
        rules,
        questions,
        pageRanges,
        totalPoints: parsed.totalPoints,
    });
}
//# sourceMappingURL=mental-math.js.map