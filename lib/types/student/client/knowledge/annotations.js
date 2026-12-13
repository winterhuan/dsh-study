/** Separate source-page pronunciation and supplementary sections from the main passage in textbook readers. */
const ENGLISH_ANNOTATIONS = /\n## (?:原页注音|词汇|单词表|Vocabulary|IPA)\n/u;
const CHINESE_ANNOTATIONS = /\n## (?:原页注音|识字表|写字表|词语表|多音字|注释|课后练习|日积月累|写话|习作)\n/u;
const MATH_ANNOTATIONS = /\n## (?:做一做|练一练|思考题|你知道吗)\n/u;
const SOLUTION_LINE = /^(?:[-*+]\s*|\d+[.、]\s*)?(?:\*\*)?(?:解|解答|解析|分析|答案|答|方法[一二三四1-4]?|思路)(?:\*\*)?[：:]/u;
/**
 * Keep the annotation section available for an independently collapsed disclosure.
 * @param text - Original page Markdown.
 * @param subjectOrEnglish - Textbook subject or boolean indicating English vocabulary headings.
 * @returns Main passage and optional annotation section, without changing their text.
 */
export function splitPageAnnotations(text, subjectOrEnglish = false) {
    const mode = subjectOrEnglish === true ? 'english' : subjectOrEnglish === false ? 'other' : subjectOrEnglish;
    const at = mode === 'english'
        ? text.search(ENGLISH_ANNOTATIONS)
        : mode === 'chinese'
            ? text.search(CHINESE_ANNOTATIONS)
            : mode === 'math'
                ? text.search(MATH_ANNOTATIONS)
                : text.indexOf('\n## 原页注音\n');
    return { text: at === -1 ? text : text.slice(0, at), annotation: at === -1 ? '' : text.slice(at) };
}
/**
 * Deterministically split worked-example solution blocks from a math passage when solution masking is enabled.
 * @param text - Math textbook passage Markdown.
 * @returns Masked Markdown with solution blocks separated into hidden excerpts for on-demand reveal.
 */
export function maskWorkedExampleSolutions(text) {
    const lines = text.split(/\r?\n/u);
    const out = [];
    const hidden = [];
    let activeSolution = null;
    function flush() {
        if (!activeSolution)
            return;
        const block = activeSolution.join('\n').trim();
        if (block) {
            hidden.push(block);
            out.push(`> [例题解答已遮盖 · 第 ${hidden.length} 处]`);
        }
        activeSolution = null;
    }
    for (const line of lines) {
        const trimmed = line.trim();
        if (/^#{1,6}\s+/u.test(trimmed)) {
            flush();
            out.push(line);
            continue;
        }
        if (!activeSolution && SOLUTION_LINE.test(trimmed)) {
            activeSolution = [line];
            continue;
        }
        if (activeSolution) {
            if (trimmed === '') {
                flush();
                out.push(line);
            }
            else {
                activeSolution.push(line);
            }
            continue;
        }
        out.push(line);
    }
    flush();
    return { masked: out.join('\n'), hiddenCount: hidden.length, hidden };
}
//# sourceMappingURL=annotations.js.map