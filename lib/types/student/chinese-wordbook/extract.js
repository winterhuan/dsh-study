/** Conservative Chinese wordbook candidate extraction from confirmed textbook Markdown. */
import { normalizeChineseTerm, validChineseTerm } from "./schema.js";
const PINYIN_ONLY = /^[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüêńň\s'’·,/]+$/u;
const HAN_CHARS = /^[㐀-鿿豈-﫿]+$/u;
function sectionCategory(heading) {
    const title = heading.trim();
    if (/^(?:识字表|会认字|认一认)$/u.test(title))
        return 'char-read';
    if (/^(?:写字表|会写字|生字表)$/u.test(title))
        return 'char-write';
    if (/^(?:词语表|词语|好词|词汇)$/u.test(title))
        return 'word';
    if (/^多音字$/u.test(title))
        return 'polyphone';
    if (/^(?:日积月累|名言警句|好句)$/u.test(title))
        return 'sentence';
    return undefined;
}
/** Extract conservative Chinese character, word, polyphone and sentence candidates with original context. */
export function extractChineseWordsFromMarkdown(markdown, meta) {
    const result = new Map();
    const lines = markdown.split(/\r?\n/u);
    let section;
    let sectionDepth = 0;
    let fenced = false;
    function push(termRaw, category, lineIndex, pinyinRaw = '', meaningRaw = '') {
        const term = normalizeChineseTerm(termRaw);
        const pinyin = pinyinRaw.normalize('NFKC').trim().slice(0, 200);
        const meaning = meaningRaw.normalize('NFKC').replace(/^(?:手写注?|注|批注)\s*[:：]\s*/u, '').trim().slice(0, 1000);
        if (!validChineseTerm(term))
            return;
        const key = `${category}:${term}`;
        const existing = result.get(key);
        if (existing) {
            if (!existing.pinyin && pinyin)
                existing.pinyin = pinyin;
            if (!existing.meaning && meaning)
                existing.meaning = meaning;
            return;
        }
        if (result.size >= 100)
            return;
        const context = lines.slice(Math.max(0, lineIndex - 1), lineIndex + 2).join('\n').trim().slice(0, 500);
        result.set(key, {
            term,
            category,
            ...(pinyin ? { pinyin } : {}),
            ...(meaning ? { meaning } : {}),
            source: { ...meta, sentence: context },
        });
    }
    for (const [i, raw] of lines.entries()) {
        if (/^\s*`{3}/u.test(raw)) {
            fenced = !fenced;
            continue;
        }
        if (fenced)
            continue;
        const heading = /^(#{1,6})\s+(.+)$/u.exec(raw);
        if (heading) {
            const matched = sectionCategory(heading[2]);
            if (matched) {
                section = matched;
                sectionDepth = heading[1].length;
            }
            else if (heading[1].length <= sectionDepth)
                section = undefined;
            continue;
        }
        const line = raw.trim().replace(/^(?:[-*+]\s+|\d+[.)、]\s*)/u, '').replace(/\*\*|__/gu, '');
        if (!line || /!\[|^<!--|^>|^[-|:\s]+$/u.test(line))
            continue;
        if (line.startsWith('|')) {
            const cells = line.split('|').slice(1, -1).map(cell => cell.trim()).filter(Boolean);
            if (!cells.length || /^(?:生字|汉字|词语|多音字|字词|序号)$/u.test(cells[0]))
                continue;
            const cat = section ?? (cells[0].length === 1 ? 'char-write' : 'word');
            let pinyin = '', meaning = '';
            for (const cell of cells.slice(1)) {
                if (!pinyin && PINYIN_ONLY.test(cell))
                    pinyin = cell;
                else if (/[㐀-鿿豈-﫿]/u.test(cell))
                    meaning = meaning ? `${meaning}；${cell}` : cell;
            }
            if (section || pinyin)
                push(cells[0], cat, i, pinyin, meaning);
            continue;
        }
        if (section === 'polyphone') {
            const poly = /^([㐀-鿿豈-﫿])\s*[:：]\s*(.+)$/u.exec(line);
            if (poly) {
                const rest = poly[2].trim();
                const readings = [...rest.matchAll(/([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê]+)\s*(?:[（(]([^）)]+)[）)])?/gu)];
                const pinyin = readings.map(item => item[1]).filter(Boolean).join(' / ');
                push(poly[1], 'polyphone', i, pinyin, rest);
                continue;
            }
        }
        if (section === 'sentence') {
            if (line.length <= 60)
                push(line, 'sentence', i);
            continue;
        }
        if (section === 'char-read' || section === 'char-write') {
            const annotated = [...line.matchAll(/([㐀-鿿豈-﫿])\s*[（(]([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê\s'’]+)[）)]/gu)];
            if (annotated.length) {
                for (const match of annotated)
                    push(match[1], section, i, match[2]);
                continue;
            }
            const tokens = line.split(/[\s、，,；;]+/u).filter(Boolean);
            if (tokens.length && tokens.every(token => HAN_CHARS.test(token))) {
                for (const token of tokens) {
                    for (const char of [...token])
                        push(char, section, i);
                }
                continue;
            }
        }
        if (section === 'word') {
            const annotated = [...line.matchAll(/([㐀-鿿豈-﫿]{2,12})\s*[（(]([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê\s'’]+)[）)]/gu)];
            if (annotated.length) {
                for (const match of annotated)
                    push(match[1], 'word', i, match[2]);
                continue;
            }
            const tokens = line.split(/[\s、，,；;]+/u).filter(Boolean);
            if (tokens.length && tokens.every(token => HAN_CHARS.test(token) && token.length <= 12)) {
                for (const token of tokens)
                    push(token, 'word', i);
                continue;
            }
        }
        // Outside structured tables, conservatively extract explicit inline `字词（pinyin）` glosses.
        const inline = [...line.matchAll(/([㐀-鿿豈-﫿]{1,12})\s*[（(]([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê\s'’]+)[）)]/gu)];
        for (const match of inline) {
            const rawHan = match[1];
            const pinyin = match[2].trim();
            if (!PINYIN_ONLY.test(pinyin))
                continue;
            const syllables = pinyin.split(/[\s'’]+/u).filter(Boolean).length;
            const chars = [...rawHan];
            const term = syllables >= 1 && syllables <= chars.length ? chars.slice(-syllables).join('') : rawHan;
            push(term, section ?? ([...term].length === 1 ? 'char-read' : 'word'), i, pinyin);
        }
    }
    return [...result.values()];
}
//# sourceMappingURL=extract.js.map