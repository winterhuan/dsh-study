/** Deterministic Chinese passage segmentation and three-tier recitation masking. */
const HAN_CHAR = /[㐀-鿿豈-﫿]/u;
const CLAUSE_SPLIT = /([，。！？；：、\n]+)/u;
const CHINESE_SUPPLEMENT_HEADINGS = /\n## (?:原页注音|识字表|写字表|词语表|多音字|注释|课后练习|日积月累|写话|习作)\n/u;
/**
 * Extract confirmed Chinese main-passage lines or paragraphs for recitation and dictation practice.
 * @param pages - Ordered confirmed Markdown contents of a Chinese lesson.
 * @returns Up to 60 non-empty deterministic segments, excluding folded supplementary tables and image syntax.
 */
export function splitChinesePassages(pages) {
    const segments = [];
    for (const raw of pages) {
        const stripped = raw.replace(/\n---\s*\n+印刷页码：[^\n]*\s*$/u, '');
        const cut = stripped.search(CHINESE_SUPPLEMENT_HEADINGS);
        const main = cut === -1 ? stripped : stripped.slice(0, cut);
        const lines = main.split(/\r?\n/u);
        for (const line of lines) {
            const cleaned = line
                .trim()
                .replace(/^#{1,6}\s+/u, '')
                .replace(/!\[[^\]]*\]\([^)]*\)/gu, '')
                .replace(/^(?:[-*+]\s+|\d+[.)]\s+)/u, '')
                .replace(/\*\*|__/gu, '')
                .trim();
            if (!cleaned || !HAN_CHAR.test(cleaned))
                continue;
            if (cleaned.length <= 80) {
                segments.push({ id: `seg-${segments.length + 1}`, text: cleaned });
            }
            else {
                const sentences = cleaned.match(/[^。！？；]+[。！？；]?/gu) ?? [cleaned];
                for (const sentence of sentences) {
                    const trimmed = sentence.trim();
                    if (!trimmed || !HAN_CHAR.test(trimmed))
                        continue;
                    segments.push({ id: `seg-${segments.length + 1}`, text: trimmed });
                    if (segments.length >= 60)
                        return segments;
                }
            }
            if (segments.length >= 60)
                return segments;
        }
    }
    return segments;
}
/**
 * Apply deterministic three-tier recitation masking to Chinese text while preserving punctuation.
 * @param text - Confirmed Chinese sentence or verse line.
 * @param mode - `full` (visible), `clue` (leading 1–2 characters per clause), or `blind` (all Chinese masked).
 * @returns Masked display string for self-review.
 */
export function maskChineseRecitation(text, mode) {
    if (mode === 'full')
        return text;
    if (mode === 'blind') {
        return [...text].map(char => HAN_CHAR.test(char) ? '□' : char).join('');
    }
    return text.split(CLAUSE_SPLIT).map(part => {
        if (!HAN_CHAR.test(part))
            return part;
        const chars = [...part];
        const hanTotal = chars.filter(char => HAN_CHAR.test(char)).length;
        const keep = hanTotal <= 3 ? 1 : 2;
        let seen = 0;
        return chars.map(char => {
            if (!HAN_CHAR.test(char))
                return char;
            seen += 1;
            return seen <= keep ? char : '□';
        }).join('');
    }).join('');
}
//# sourceMappingURL=recitation.js.map