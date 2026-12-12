const words = (text) => text.normalize('NFKC').toLowerCase().match(/[a-z]+(?:['’][a-z]+)*/gu) ?? [];
/** Extract prose without treating markup, images or page furniture as speech. */
export function extractReferenceSentences(markdown) {
    const clean = markdown.replace(/<!--[\s\S]*?-->/gu, '').replace(/!\[[^\]]*\]\([^)]*\)/gu, '').replace(/<[^>]*>/gu, '').replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1');
    const english = clean
        .replace(/\([^()]*[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}][^()]*\)|（[^（）]*[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}][^（）]*）/gu, '')
        .replace(/[^|\n]+/gu, cell => /[\p{Script=Han}]/u.test(cell) && !/[A-Za-z]/u.test(cell) ? '' : cell)
        .replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef]/gu, ' ');
    const sentences = english.split('\n').filter(line => !/^\s*(?:page\s*)?\d+\s*$/iu.test(line) && !/^\s*印刷页码/u.test(line)).flatMap(line => line.replace(/^\s*(?:#{1,6}\s+|>\s*|[-+*]\s+|\d+[.)]\s+)/u, '').replace(/[*_`~|]/gu, '').match(/[^.!?]+[.!?]+[”"']?|[^.!?]+$/gu) ?? []).map(sentence => sentence.replace(/\s+/gu, ' ').trim()).filter(sentence => words(sentence).length > 0);
    const unique = new Map();
    for (const sentence of sentences) {
        const key = words(sentence).join(' ');
        if (!unique.has(key))
            unique.set(key, sentence);
    }
    return [...unique.values()];
}
/** Repair high-confidence text only; measured timing is immutable. */
export function alignSegmentsWithReference(segments, reference) {
    const candidates = extractReferenceSentences(reference).map(text => ({ text, tokens: new Set(words(text)) }));
    return segments.map(segment => {
        const tokens = new Set(words(segment.text));
        let best, score = 0;
        for (const candidate of candidates) {
            const matched = [...tokens].filter(word => candidate.tokens.has(word)).length;
            const overlap = matched / (new Set([...tokens, ...candidate.tokens]).size || 1);
            if ((matched >= 2 || matched === 1 && tokens.size === 1 && candidate.tokens.size === 1) && overlap >= 0.65 && overlap > score) {
                best = candidate;
                score = overlap;
            }
        }
        if (!best)
            return segment;
        const { words: oldWords, ...rest } = segment;
        return { ...rest, text: best.text, ...(best.text === segment.text && oldWords ? { words: oldWords } : {}), note: '已对照课文参考句预填，请听原音核对' };
    });
}
//# sourceMappingURL=align-transcript.js.map