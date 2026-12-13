/** Conservative candidates for a parent to check. */
import { normalizeVocabularyTerm, validVocabularyTerm } from "./schema.js";
const structure = /^(?:unit|page|lesson|part|step)(?:\s|$)|^(?:look|listen|read|write|sing|chant|match|review|starter|letters|vocabulary|word list|words|word|meaning|pronunciation|term|reading|translation|contents|phonics|alphabet|english|song time|talking time|small task|think and speak|story time|fun time|cartoon time|sound time|checkout time|ticking time|let's .+|look and .+|listen and .+|read and .+)$/iu;
/** Extract glosses and isolated words, retaining original adjacent context. */
export function extractVocabularyFromMarkdown(markdown, meta) {
    const result = new Map();
    const lines = markdown.split(/\r?\n/u);
    let vocabulary = false, sectionDepth = 0, fenced = false;
    for (const [i, raw] of lines.entries()) {
        if (/^\s*\x60{3}/u.test(raw)) {
            fenced = !fenced;
            continue;
        }
        if (fenced)
            continue;
        const heading = /^(#{1,6})\s+(.+)$/u.exec(raw);
        if (heading) {
            if (/^(?:词汇|单词表|vocabulary|word list|words in each unit|let['’]s learn|let['’]s spell|sound time|phonics)$/iu.test(heading[2].trim())) {
                vocabulary = true;
                sectionDepth = heading[1].length;
            }
            else if (heading[1].length <= sectionDepth)
                vocabulary = false;
            continue;
        }
        const line = raw.trim().replace(/^(?:[-*+]\s+|\d+[.)]\s+)/u, '').replace(/\*\*|__/gu, '');
        if (!line || /!\[|^<!--|^>/u.test(line))
            continue;
        let term = '', meaning = '', reading = '';
        if (line.startsWith('|')) {
            const cells = line.split('|').slice(1, -1).map(value => value.trim());
            term = cells[0] ?? '';
            for (const cell of cells.slice(1)) {
                if (/^[/[][^/\]]+[/\]]$/u.test(cell))
                    reading = cell.slice(1, -1).trim();
                else if (/[㐀-鿿]/u.test(cell))
                    meaning = cell;
            }
            if (!vocabulary && !meaning)
                continue;
        }
        else {
            const ipaGloss = /^([A-Za-z][A-Za-z’'\- ]*?)\s+[/[]([^/\]]{1,80})[/\]]\s*(.*)$/u.exec(line);
            if (ipaGloss) {
                term = ipaGloss[1].trim();
                reading = ipaGloss[2].trim();
                meaning = ipaGloss[3].trim();
            }
            else {
                const posGloss = /^([A-Za-z][A-Za-z’'\- ]*?)\s+((?:n|v|vt|vi|adj|adv|prep|pron|conj|num|int|art)\.\s*[㐀-鿿].*)$/iu.exec(line);
                if (posGloss) {
                    term = posGloss[1].trim();
                    meaning = posGloss[2].trim();
                }
                else {
                    const gloss = /^([A-Za-z][A-Za-z’'\- ]*?)\s*(?:[（(]([^）)]+)[）)]|\s+-\s+(.+)|\s+([㐀-鿿].*))$/u.exec(line);
                    if (gloss) {
                        term = gloss[1].trim();
                        meaning = (gloss[2] ?? gloss[3] ?? gloss[4] ?? '').trim();
                    }
                    // All-caps isolated lines are signage in illustrations (EXIT, UNDERGROUND), not taught words.
                    else if (/^[A-Za-z][A-Za-z’'\-]*$/u.test(line) && !/^[A-Z]{2,}$/u.test(line) || vocabulary)
                        term = line;
                }
            }
        }
        term = term.normalize('NFKC').replace(/’/gu, "'").trim();
        // Proofreading notes such as 「手写：苹果」 mark an annotation label; the gloss is what follows.
        meaning = meaning.replace(/^(?:手写注?|注|批注)\s*[:：]\s*/u, '').trim();
        if (!validVocabularyTerm(term) || structure.test(term) || term.length > 80)
            continue;
        const normalized = normalizeVocabularyTerm(term), previous = result.get(normalized);
        if (previous) {
            if (!previous.meaning && meaning)
                previous.meaning = meaning.slice(0, 1000);
            if (!previous.reading && reading)
                previous.reading = reading.slice(0, 120);
            continue;
        }
        if (result.size >= 100)
            continue;
        const context = lines.slice(Math.max(0, i - 1), i + 2).join('\n').trim().slice(0, 500);
        result.set(normalized, { term, ...(meaning ? { meaning: meaning.slice(0, 1000) } : {}), ...(reading ? { reading: reading.slice(0, 120) } : {}), source: { ...meta, sentence: context } });
    }
    return [...result.values()];
}
//# sourceMappingURL=extract.js.map