/** Deterministic Chinese passage segmentation and three-tier recitation masking. */
const HAN_CHAR = /[㐀-鿿豈-﫿]/u;
const CLAUSE_SPLIT = /([，。！？；：、\n]+)/u;
const INLINE_PINYIN = /\s*[（(][a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê\s'’]+[）)]/gu;
const CHINESE_SUPPLEMENT_HEADINGS = /\n## (?:原页注音|识字表|写字表|词语表|多音字|注释|课后练习|日积月累|写话|习作)\n/u;
const ENGLISH_SUPPLEMENT_HEADINGS = /\n## (?:原页注音|词汇|单词表|Vocabulary|IPA)\n/u;
const ENGLISH_WORD = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/u;
const ENGLISH_STOP_WORDS = new Set([
    'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'to', 'of', 'in', 'on', 'at', 'for', 'by', 'with',
    'and', 'or', 'but', 'it', 'this', 'that', 'i', 'you', 'he', 'she', 'we', 'they', 'my', 'your', 'his', 'her',
    'our', 'their', 'me', 'him', 'us', 'them', 'do', 'does', 'did', 'not', 'no', 'yes', 'so', 'as', 'from',
]);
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
                .replace(INLINE_PINYIN, '')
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
 * Build interactive character slots for deterministic four-tier recitation masking while preserving punctuation.
 * @param text - Confirmed Chinese sentence, verse or whole passage.
 * @param mode - `full` (visible), `keywords` (mask trailing rhyme/key characters per clause), `clue` (leading 1–2 chars per clause), or `blind` (all Chinese masked).
 * @returns Character slots indicating which Chinese characters are masked and peekable.
 */
export function buildRecitationSlots(text, mode) {
    const slots = [];
    let index = 0;
    if (mode === 'full') {
        for (const char of [...text])
            slots.push({ index: index++, char, masked: false });
        return slots;
    }
    if (mode === 'blind') {
        for (const char of [...text])
            slots.push({ index: index++, char, masked: HAN_CHAR.test(char) });
        return slots;
    }
    for (const part of text.split(CLAUSE_SPLIT)) {
        const chars = [...part];
        if (!HAN_CHAR.test(part)) {
            for (const char of chars)
                slots.push({ index: index++, char, masked: false });
            continue;
        }
        const hanTotal = chars.filter(char => HAN_CHAR.test(char)).length;
        const keep = mode === 'clue'
            ? (hanTotal <= 3 ? 1 : 2)
            : Math.max(1, Math.ceil(hanTotal * 0.6));
        let seen = 0;
        for (const char of chars) {
            if (!HAN_CHAR.test(char)) {
                slots.push({ index: index++, char, masked: false });
            }
            else {
                seen += 1;
                slots.push({ index: index++, char, masked: seen > keep });
            }
        }
    }
    return slots;
}
/**
 * Apply deterministic four-tier recitation masking to Chinese text while preserving punctuation.
 * @param text - Confirmed Chinese sentence or verse line.
 * @param mode - `full`, `keywords`, `clue`, or `blind`.
 * @returns Masked display string for self-review.
 */
export function maskChineseRecitation(text, mode) {
    return buildRecitationSlots(text, mode).map(slot => slot.masked ? '□' : slot.char).join('');
}
/**
 * Extract confirmed English dialogue lines or sentences for text-backed reading and recitation practice.
 * Strips folded vocabulary tables, inline Chinese glosses, page furniture and image references.
 */
export function splitEnglishPassages(pages) {
    const segments = [];
    for (const raw of pages) {
        const stripped = raw.replace(/\n---\s*\n+印刷页码：[^\n]*\s*$/u, '');
        const cut = stripped.search(ENGLISH_SUPPLEMENT_HEADINGS);
        const main = cut === -1 ? stripped : stripped.slice(0, cut);
        for (const line of main.split(/\r?\n/u)) {
            if (/^\s*(?:```|\||<!--|!\[|page\s*\d+\s*$|\d+\s*$)/iu.test(line))
                continue;
            const cleaned = line
                .trim()
                .replace(/^#{1,6}\s+/u, '')
                .replace(/!\[[^\]]*\]\([^)]*\)/gu, '')
                .replace(/^(?:[-*+]\s+|\d+[.)]\s+)/u, '')
                .replace(/\*\*|__/gu, '')
                .replace(/\([^()]*[㐀-鿿][^()]*\)|（[^（）]*[㐀-鿿][^（）]*）/gu, '')
                .replace(/[㐀-鿿　-〿＀-￯]+/gu, ' ')
                .replace(/\s+/gu, ' ')
                .trim();
            if (!cleaned || !/[A-Za-z]{2,}/u.test(cleaned))
                continue;
            if (/^(?:unit|lesson|part|page)\s*\d*$/iu.test(cleaned))
                continue;
            if (cleaned.length <= 120) {
                segments.push({ id: `seg-${segments.length + 1}`, text: cleaned });
            }
            else {
                const sentences = cleaned.match(/[^.!?]+[.!?]+["'”]?|[^.!?]+$/gu) ?? [cleaned];
                for (const sentence of sentences) {
                    const trimmed = sentence.trim();
                    if (!trimmed || !/[A-Za-z]{2,}/u.test(trimmed))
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
 * Build interactive word-level slots for deterministic four-tier English recitation masking.
 * Preserves punctuation, spaces and speaker labels (`Name:`).
 */
export function buildEnglishRecitationSlots(text, mode, focusWords) {
    const tokens = text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*|[^A-Za-z]+/gu) ?? [];
    const slots = [];
    let index = 0;
    if (mode === 'full') {
        for (const token of tokens)
            slots.push({ index: index++, char: token, masked: false });
        return slots;
    }
    // Identify speaker labels like "Sarah:" at the start of a line so dialogue cues stay readable.
    const speakerIndices = new Set();
    for (let i = 0; i < tokens.length - 1; i += 1) {
        if (ENGLISH_WORD.test(tokens[i]) && /^\s*:/u.test(tokens[i + 1])) {
            const prev = i === 0 ? '\n' : tokens[i - 1];
            if (i === 0 || /\n\s*$/u.test(prev))
                speakerIndices.add(i);
        }
    }
    const contentWordIndices = [];
    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        if (!ENGLISH_WORD.test(token) || speakerIndices.has(i))
            continue;
        const lower = token.toLowerCase();
        if (focusWords?.has(lower) || (token.length >= 4 && !ENGLISH_STOP_WORDS.has(lower))) {
            contentWordIndices.push(i);
        }
    }
    const keywordMaskSet = new Set();
    if (mode === 'keywords') {
        if (contentWordIndices.length > 0) {
            for (let i = 0; i < contentWordIndices.length; i += 1) {
                const idx = contentWordIndices[i];
                const lower = tokens[idx].toLowerCase();
                if (focusWords?.has(lower) || i % 2 === 1 || contentWordIndices.length === 1)
                    keywordMaskSet.add(idx);
            }
        }
        else {
            const words = tokens.map((token, i) => ({ token, i })).filter(item => ENGLISH_WORD.test(item.token) && !speakerIndices.has(item.i));
            if (words.length)
                keywordMaskSet.add(words.at(-1).i);
        }
    }
    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        if (!ENGLISH_WORD.test(token) || speakerIndices.has(i)) {
            slots.push({ index: index++, char: token, masked: false });
            continue;
        }
        if (mode === 'blind') {
            slots.push({ index: index++, char: token, masked: true });
        }
        else if (mode === 'clue') {
            if (token.length <= 1) {
                slots.push({ index: index++, char: token, masked: false });
            }
            else {
                slots.push({ index: index++, char: token[0], masked: false });
                slots.push({ index: index++, char: token.slice(1), masked: true });
            }
        }
        else {
            slots.push({ index: index++, char: token, masked: keywordMaskSet.has(i) });
        }
    }
    return slots;
}
/** Build deterministic four-tier recitation slots for Chinese or English passages. */
export function buildPassageRecitationSlots(text, mode, subject = 'chinese') {
    return subject === 'english' ? buildEnglishRecitationSlots(text, mode) : buildRecitationSlots(text, mode);
}
/** Apply deterministic four-tier recitation masking to Chinese or English text. */
export function maskRecitationText(text, mode, subject = 'chinese') {
    if (subject === 'english') {
        return buildEnglishRecitationSlots(text, mode).map(slot => slot.masked ? '_'.repeat(Math.max(2, Math.min(8, slot.char.length))) : slot.char).join('');
    }
    return maskChineseRecitation(text, mode);
}
//# sourceMappingURL=recitation.js.map