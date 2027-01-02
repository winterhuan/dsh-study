import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Student-only paper rendering and a separate print document containing no scoring guide. */
import { QRCodeSVG } from 'qrcode.react';
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { examPageRanges } from "../exams/schema.js";
import { detectExamPageLayout, examPrintGridCss } from "../exams/layout-geometry.js";
import { MathDiagramSvg } from "./math-diagram-svg.js";
import printCss from './design-system/print.module.css';
import css from './exams.module.css';
/** Render untrusted exam Markdown and inline/display KaTeX math consistently. */
export function ExamMathText({ text, t }) {
    return _jsx(MarkdownText, { text: text, omitHtml: true, labels: { code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('footnotes') }, pathImages: { resolve: () => undefined } });
}
function splitPinyinTokens(pinyin, count) {
    if (!pinyin?.trim())
        return Array.from({ length: count }, () => '');
    const syllables = pinyin.trim().split(/[\s'’]+/u).filter(Boolean);
    if (syllables.length === count)
        return syllables;
    return [pinyin.trim(), ...Array.from({ length: Math.max(0, count - 1) }, () => '')];
}
function collectHostMathStyles() {
    const rules = [];
    try {
        for (const sheet of Array.from(document.styleSheets)) {
            let cssRules;
            try {
                cssRules = sheet.cssRules;
            }
            catch {
                continue;
            }
            for (const rule of Array.from(cssRules)) {
                const text = rule.cssText;
                if (text.includes('.katex') || (text.startsWith('@font-face') && /katex/iu.test(text)))
                    rules.push(text);
            }
        }
    }
    catch { /* ignore cross-origin or unreadable stylesheets */ }
    return rules.join('\n');
}
/** Render a question's reading/recitation passage box when it starts a passage group. */
export function QuestionPassage({ version, question, prevQuestion, t, showContinued = false, labeled = false }) {
    const passage = question.passageId ? version.passages?.find(item => item.id === question.passageId) : undefined;
    if (!passage)
        return null;
    if (prevQuestion?.passageId === passage.id)
        return showContinued ? _jsx("small", { children: t('sheetPassageContinued') }) : null;
    return _jsxs("section", { className: css.passageBox, "data-exam-passage": passage.id, ...(labeled ? { 'aria-label': passage.title } : {}), children: [_jsxs("strong", { children: [t('sheetPassageTitle'), "\uFF1A", passage.title] }), _jsx(ExamMathText, { text: passage.content, t: t })] });
}
function LineGrid({ count, containerClass, lineClass, dataAttr }) {
    return _jsx("div", { className: containerClass, ...dataAttr, children: Array.from({ length: count }, (_, idx) => _jsx("div", { className: lineClass }, idx)) });
}
/** Render one question's student answer area (tianzi grids, recitation lines, math grids, or standard lines). */
export function QuestionAnswerArea({ question, t }) {
    const sheet = question.chineseSheet;
    if (sheet) {
        if (sheet.style === 'recitation-lines') {
            return _jsx(LineGrid, { count: Math.max(2, Math.min(4, Math.ceil((sheet.gridCount ?? 10) / 10))), containerClass: printCss.recitationLines, lineClass: printCss.recitationLine, dataAttr: { 'data-chinese-sheet': 'recitation-lines' } });
        }
        const count = Math.max(1, Math.min(24, sheet.gridCount ?? 4));
        const syllables = sheet.style === 'pinyin-tianzi' ? splitPinyinTokens(sheet.pinyin, count) : [];
        return _jsx("div", { className: printCss.tianziRow, "data-chinese-sheet": sheet.style, children: Array.from({ length: count }, (_, idx) => _jsxs("div", { className: printCss.tianziCell, children: [sheet.style === 'pinyin-tianzi' && _jsx("span", { className: printCss.pinyinLine, children: syllables[idx] || '\u00a0' }), _jsx("span", { className: printCss.tianziBox, "aria-hidden": "true" })] }, idx)) });
    }
    const englishSheet = question.englishSheet;
    if (englishSheet) {
        const lineCount = Math.max(1, Math.min(6, englishSheet.lineCount ?? 1));
        const isFour = englishSheet.style === 'four-line';
        return _jsx(LineGrid, { count: lineCount, containerClass: isFour ? printCss.englishFourLines : printCss.englishLines, lineClass: isFour ? printCss.englishFourLine : printCss.englishLine, dataAttr: { 'data-english-sheet': isFour ? 'four-line' : 'lined' } });
    }
    if (question.subItems?.length) {
        return _jsx("div", { className: printCss.printMentalGrid, "data-exam-subgrid": "mental", children: question.subItems.map((sub, subIndex) => _jsxs("div", { className: printCss.printMentalItem, children: [_jsxs("span", { children: ["(", subIndex + 1, ") "] }), _jsx(ExamMathText, { text: sub.prompt, t: t })] }, sub.id)) });
    }
    if (question.kind === 'written-calculation')
        return _jsx("div", { className: printCss.calcGrid, "data-exam-answer": "grid" });
    if (question.kind === 'word-problem' || question.kind === 'short-answer')
        return _jsx("div", { className: printCss.wordWorkBox, "data-exam-answer": "word" });
    return _jsx("div", { className: printCss.answerLines, "data-exam-answer": "lines" });
}
/** Shared page numbering aligns student A4 sheets, Phone upload pages and transcription review. */
export function ExamPaper({ version, attempt, workspaceId, t }) {
    const ranges = examPageRanges(version);
    const pageTotal = ranges.length;
    return _jsx("div", { className: printCss.printArea, children: ranges.map((range, page) => {
            const slice = version.questions.slice(range.start, range.end);
            const layoutAttr = detectExamPageLayout(slice);
            const isMental = layoutAttr === 'mental';
            const gridClass = layoutAttr === 'mental' ? printCss.printMentalGrid : layoutAttr === 'dictation' ? printCss.printQuestionsDictation : layoutAttr === 'recitation' ? printCss.printQuestionsRecitation : printCss.printQuestions;
            return _jsxs("article", { className: printCss.printPage, "data-exam-print-page": true, children: [_jsxs("header", { children: [_jsx("h2", { children: version.title }), _jsxs("p", { children: [version.scopeTitle, " \u00B7 ", version.totalPoints, " ", t('points')] }), _jsx("p", { children: t('paperName') })] }), _jsx("div", { className: gridClass, "data-exam-layout": layoutAttr, children: slice.map((question, index) => {
                            const num = range.start + index + 1;
                            if (isMental) {
                                return _jsxs("section", { className: printCss.printMentalItem, "data-exam-print-question": true, children: [_jsxs("strong", { children: [num, "."] }), _jsx(ExamMathText, { text: question.prompt, t: t })] }, question.id);
                            }
                            return _jsxs("section", { className: printCss.printQuestion, "data-exam-print-question": true, children: [_jsx(QuestionPassage, { version: version, question: question, prevQuestion: index > 0 ? slice[index - 1] : undefined, showContinued: true, t: t }), _jsxs("div", { children: [_jsxs("strong", { children: [num, ". "] }), _jsx(ExamMathText, { text: question.prompt, t: t })] }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram }), (question.audio || question.audioPrompt) && _jsx("p", { children: t('listeningMarker') }), _jsxs("span", { children: [question.maxPoints, " ", t('points')] }), question.options.map((option, optionIndex) => _jsxs("div", { children: [_jsxs("span", { children: [String.fromCharCode(65 + optionIndex), ". "] }), _jsx(ExamMathText, { text: option, t: t })] }, `${optionIndex}:${option}`)), _jsx(QuestionAnswerArea, { question: question, t: t })] }, question.id);
                        }) }), _jsxs("footer", { children: [_jsxs("span", { children: [version.paperId, attempt && _jsxs(_Fragment, { children: [_jsx("br", {}), t('attemptCode'), ": ", attempt.code] }), _jsx("br", {}), t('page'), " ", page + 1, " / ", pageTotal] }), attempt && _jsx(QRCodeSVG, { title: `${attempt.code} · ${page + 1}`, size: 84, marginSize: 2, value: JSON.stringify({ version: 1, kind: 'study-exam', workspaceId, title: version.title, paperId: version.paperId, versionId: attempt.versionId, versionNumber: attempt.versionNumber, attemptId: attempt.id, code: attempt.code, pageNumber: page + 1, pageCount: attempt.expectedPageCount }) })] })] }, page);
        }) });
}
/** Print only the provided student sheets with offline KaTeX styles; report overflowing questions before opening the dialog. */
export async function printExam(node, t) {
    for (const question of node.querySelectorAll('[data-exam-print-question]'))
        if (question.scrollHeight > question.clientHeight + 2)
            throw new Error(t('printLong'));
    const frame = document.createElement('iframe');
    frame.title = t('studentPaper');
    frame.hidden = true;
    document.body.append(frame);
    try {
        const doc = frame.contentDocument, target = frame.contentWindow;
        const style = doc.createElement('style');
        const katexCss = collectHostMathStyles();
        style.textContent = katexCss + '\n@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;color:black;background:white;font:13px/1.6 sans-serif}h2,p{margin:0}article{width:190mm;height:277mm;padding:8mm;display:grid;grid-template-rows:auto 1fr auto;gap:6mm;break-after:page}article:last-child{break-after:auto}header{text-align:center}' + examPrintGridCss() + 'section{display:flex;flex-direction:column;gap:2.5mm;border-top:1px solid #bbb;padding-top:2.5mm;white-space:pre-wrap}[data-exam-layout="mental"] section{border-top:none;border-bottom:1px dashed #bbb;padding:2mm 1mm 3mm}[data-chinese-sheet="tianzi"],[data-chinese-sheet="pinyin-tianzi"]{display:flex;flex-wrap:wrap;gap:2mm;padding-top:1mm}[data-chinese-sheet="tianzi"]>div,[data-chinese-sheet="pinyin-tianzi"]>div{display:flex;flex-direction:column;align-items:center;gap:1mm}[data-chinese-sheet="pinyin-tianzi"]>div>span:first-child{min-width:13mm;height:5.5mm;font-size:11px;line-height:5.5mm;text-align:center;border-top:1px solid #aaa;border-bottom:1px solid #aaa}[data-chinese-sheet="tianzi"]>div>span:last-child,[data-chinese-sheet="pinyin-tianzi"]>div>span:last-child{width:13mm;height:13mm;border:1.2px solid #333;position:relative;display:block}[data-chinese-sheet="tianzi"]>div>span:last-child::before,[data-chinese-sheet="pinyin-tianzi"]>div>span:last-child::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:1px dashed #999}[data-chinese-sheet="tianzi"]>div>span:last-child::after,[data-chinese-sheet="pinyin-tianzi"]>div>span:last-child::after{content:"";position:absolute;top:0;bottom:0;left:50%;border-left:1px dashed #999}[data-chinese-sheet="recitation-lines"]{flex:1;display:grid;gap:6mm;align-content:start;padding-top:2mm}[data-chinese-sheet="recitation-lines"]>div{height:9mm;border-bottom:1px solid #888}[data-english-sheet="four-line"]{flex:1;display:grid;gap:5mm;align-content:start;padding-top:2mm}[data-english-sheet="four-line"]>div{height:12mm;border-top:1px solid #555;border-bottom:1px solid #555;position:relative}[data-english-sheet="four-line"]>div::before{content:"";position:absolute;left:0;right:0;top:33.33%;border-top:1px dashed #888}[data-english-sheet="four-line"]>div::after{content:"";position:absolute;left:0;right:0;top:66.66%;border-top:1px solid #b45309}[data-english-sheet="lined"]{flex:1;display:grid;gap:6mm;align-content:start;padding-top:2mm}[data-english-sheet="lined"]>div{height:9mm;border-bottom:1px solid #666}[data-exam-answer="lines"]{flex:1;min-height:18mm;border-bottom:1px solid #bbb}[data-exam-answer="grid"]{flex:1;min-height:28mm;border:1px dashed #999;background-image:linear-gradient(to right,#ddd 1px,transparent 1px),linear-gradient(to bottom,#ddd 1px,transparent 1px);background-size:6mm 6mm}[data-exam-answer="word"]{flex:1;min-height:36mm;border:1px solid #bbb;border-radius:2mm}[data-exam-passage]{padding:2.5mm 3mm;border-left:1.5px solid #444;background:#f7f7f7;margin-bottom:2mm}footer{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10px;overflow-wrap:anywhere}strong{font-weight:500}';
        doc.head.append(style);
        for (const page of node.querySelectorAll('[data-exam-print-page]'))
            doc.body.append(doc.importNode(page, true));
        await doc.fonts.ready;
        target.focus();
        target.print();
    }
    finally {
        frame.remove();
    }
}
//# sourceMappingURL=exams-paper.js.map