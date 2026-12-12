import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Student-only paper rendering and a separate print document containing no scoring guide. */
import { QRCodeSVG } from 'qrcode.react';
import { QUESTIONS_PER_EXAM_PAGE } from "../exams/schema.js";
import css from './exams.module.css';
/** Fixed three-question page numbering is shared with Phone and the transcription owner. */
export function ExamPaper({ version, attempt, workspaceId, t }) {
    const pageTotal = Math.ceil(version.questions.length / QUESTIONS_PER_EXAM_PAGE);
    return _jsx("div", { className: css.printArea, children: Array.from({ length: pageTotal }, (_, page) => _jsxs("article", { className: css.printPage, "data-exam-print-page": true, children: [_jsxs("header", { children: [_jsx("h2", { children: version.title }), _jsxs("p", { children: [version.scopeTitle, " \u00B7 ", version.totalPoints, " ", t('points')] }), _jsx("p", { children: t('paperName') })] }), _jsx("div", { className: css.printQuestions, children: version.questions.slice(page * QUESTIONS_PER_EXAM_PAGE, (page + 1) * QUESTIONS_PER_EXAM_PAGE).map((question, index) => _jsxs("section", { className: css.printQuestion, "data-exam-print-question": true, children: [_jsxs("strong", { children: [page * QUESTIONS_PER_EXAM_PAGE + index + 1, ". ", question.prompt] }), (question.audio || question.audioPrompt) && _jsx("p", { children: t('listeningMarker') }), _jsxs("span", { children: [question.maxPoints, " ", t('points')] }), question.options.map((option, optionIndex) => _jsxs("p", { children: [String.fromCharCode(65 + optionIndex), ". ", option] }, `${optionIndex}:${option}`)), _jsx("div", { className: css.answerLines })] }, question.id)) }), _jsxs("footer", { children: [_jsxs("span", { children: [version.paperId, attempt && _jsxs(_Fragment, { children: [" \u00B7 v", attempt.versionNumber, _jsx("br", {}), t('attemptCode'), ": ", attempt.code] }), _jsx("br", {}), t('page'), " ", page + 1, " / ", pageTotal] }), attempt && _jsx(QRCodeSVG, { title: `${attempt.code} · ${page + 1}`, size: 84, marginSize: 2, value: JSON.stringify({ version: 1, kind: 'study-exam', workspaceId, title: version.title, paperId: version.paperId, versionId: attempt.versionId, versionNumber: attempt.versionNumber, attemptId: attempt.id, code: attempt.code, pageNumber: page + 1, pageCount: attempt.expectedPageCount }) })] })] }, page)) });
}
/** Print only the provided student sheets; report overflowing questions before opening the dialog. */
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
        style.textContent = '@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;color:black;background:white;font:13px/1.6 sans-serif}h2,p{margin:0}article{width:190mm;height:277mm;padding:8mm;display:grid;grid-template-rows:auto 1fr auto;gap:6mm;break-after:page}article:last-child{break-after:auto}header{text-align:center}article>div{display:grid;grid-template-rows:repeat(3,minmax(0,1fr));gap:6mm}section{display:flex;flex-direction:column;gap:3mm;border-top:1px solid #bbb;padding-top:3mm;white-space:pre-wrap}section>div{flex:1;min-height:18mm;border-bottom:1px solid #bbb}footer{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10px;overflow-wrap:anywhere}strong{font-weight:500}';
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