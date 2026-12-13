import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const PINYIN_GROUP = /([㐀-鿿豈-﫿]{1,12})\s*[（(]([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê\s'’]+)[）)]/gu;
const PINYIN_SYLLABLE = /^[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê'’]+$/u;
function splitSyllables(raw) {
    return raw.trim().split(/[\s'’]+/u).filter(Boolean);
}
function isConfirmedPinyinAnnotation(hanRun, rawPinyin) {
    const syllables = splitSyllables(rawPinyin);
    if (!syllables.length || !syllables.every(item => PINYIN_SYLLABLE.test(item)))
        return undefined;
    const chars = [...hanRun];
    if (syllables.length > chars.length)
        return undefined;
    const prefix = chars.slice(0, chars.length - syllables.length).join('');
    const annotated = chars.slice(chars.length - syllables.length);
    return { prefix, chars: annotated, syllables };
}
/** Check whether confirmed Chinese textbook Markdown contains explicit inline pinyin annotations. */
export function hasConfirmedChinesePinyin(markdown) {
    for (const match of markdown.matchAll(PINYIN_GROUP)) {
        if (isConfirmedPinyinAnnotation(match[1], match[2]))
            return true;
    }
    return false;
}
/** Remove confirmed inline pinyin annotations for pinyin-free reading practice without altering other text. */
export function stripConfirmedChinesePinyin(markdown) {
    return markdown.replace(PINYIN_GROUP, (full, hanRun, rawPinyin) => {
        const parsed = isConfirmedPinyinAnnotation(hanRun, rawPinyin);
        return parsed ? hanRun : full;
    });
}
/** Render confirmed Chinese lines with deterministic `<ruby>` pinyin above characters while preserving headings and textbook images. */
export function ChineseRubyText({ text, showPinyin, resolveImage }) {
    const lines = text.split(/\r?\n/u);
    function renderInline(line, lineIndex) {
        const nodes = [];
        let cursor = 0;
        for (const match of line.matchAll(PINYIN_GROUP)) {
            const start = match.index ?? 0;
            const parsed = isConfirmedPinyinAnnotation(match[1], match[2]);
            if (!parsed)
                continue;
            if (start > cursor)
                nodes.push(line.slice(cursor, start));
            if (parsed.prefix)
                nodes.push(parsed.prefix);
            if (showPinyin) {
                parsed.chars.forEach((char, idx) => {
                    nodes.push(_jsxs("ruby", { children: [char, _jsx("rt", { children: parsed.syllables[idx] })] }, `${lineIndex}:${start}:${idx}`));
                });
            }
            else {
                nodes.push(parsed.chars.join(''));
            }
            cursor = start + match[0].length;
        }
        if (cursor < line.length)
            nodes.push(line.slice(cursor));
        return nodes;
    }
    return _jsx("div", { children: lines.map((line, lineIndex) => {
            const trimmed = line.trim();
            if (!trimmed)
                return _jsx("br", {}, lineIndex);
            const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/u);
            if (imgMatch) {
                const src = resolveImage?.(imgMatch[2].trim());
                return src
                    ? _jsx("p", { children: _jsx("img", { src: src, alt: imgMatch[1] || '', style: { maxWidth: '100%', height: 'auto' } }) }, lineIndex)
                    : _jsx("p", { children: imgMatch[1] || imgMatch[2] }, lineIndex);
            }
            const heading = trimmed.match(/^(#{1,3})\s+(.+)$/u);
            if (heading) {
                const level = heading[1].length;
                const content = renderInline(heading[2], lineIndex);
                if (level === 1)
                    return _jsx("h2", { children: content }, lineIndex);
                if (level === 2)
                    return _jsx("h3", { children: content }, lineIndex);
                return _jsx("h4", { children: content }, lineIndex);
            }
            return _jsx("p", { children: renderInline(line, lineIndex) }, lineIndex);
        }) });
}
//# sourceMappingURL=chinese-ruby.js.map