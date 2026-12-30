import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { readFileAsBase64 } from "./client-utils.js";
import css from './exams.module.css';
export function SchoolPaperManager({ sessionId, actions, t, run, busy, openVersion }) {
    const [papers, setPapers] = useState([]), [paper, setPaper] = useState(), [pageId, setPageId] = useState('');
    const [page, setPage] = useState(), [image, setImage] = useState(''), [questions, setQuestions] = useState([]);
    const [title, setTitle] = useState(''), [subject, setSubject] = useState('math'), [date, setDate] = useState(''), [files, setFiles] = useState([]);
    const api = actions.schoolPapers;
    useEffect(() => { if (api)
        void api(sessionId, { action: 'list' }).then(reply => setPapers(reply.papers ?? [])).catch(() => { }); }, [api, sessionId]);
    if (!api)
        return null;
    const loadPage = async (target, id) => {
        const [result, photo] = await Promise.all([api(sessionId, { action: 'page', id: target.batch.id, pageId: id }),
            api(sessionId, { action: 'image', id: target.batch.id, pageId: id }).then(reply => reply.image, () => undefined)]);
        setPaper(target);
        setPageId(id);
        setPage(result.page);
        setQuestions(result.page?.questions ?? []);
        setImage(photo ? `data:${photo.mediaType};base64,${photo.data}` : '');
    };
    const updatePaper = (next) => { if (!next)
        return; setPaper(next); setPapers(old => old.map(item => item.batch.id === next.batch.id ? next : item)); };
    const importPaper = () => run(async () => {
        if (!files.length || !title.trim())
            throw new Error(t('failed'));
        const id = crypto.randomUUID(), pageIds = files.map(() => crypto.randomUUID());
        const created = await api(sessionId, { action: 'create', id, title: title.trim(), date, subject, pageIds });
        let current = created.paper;
        for (const [index, file] of files.entries()) {
            const reply = await api(sessionId, { action: 'upload', id, pageId: pageIds[index], data: await readFileAsBase64(file) });
            current = reply.paper ?? current;
        }
        setPapers(old => [current, ...old.filter(item => item.batch.id !== id)]);
        setTitle('');
        setFiles([]);
        await loadPage(current, pageIds[0]);
    });
    const mutatePage = (command) => run(async () => {
        if (!paper)
            return;
        const reply = await api(sessionId, command);
        if (reply.page) {
            setPage(reply.page);
            setQuestions(reply.page.questions);
            updatePaper(reply.paper);
        }
    });
    const labels = { unknown: 'schoolUnknown', wrong: 'schoolWrong', partial: 'schoolPartial', correct: 'schoolCorrect', blank: 'schoolBlank' };
    const subjectLabel = (value) => t(value);
    return _jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.section, children: [_jsx("h2", { children: t('schoolImport') }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('schoolTitle'), _jsx("input", { value: title, onChange: event => setTitle(event.target.value) })] }), _jsxs("label", { children: [t('schoolSubject'), _jsxs("select", { value: subject, onChange: event => setSubject(event.target.value), children: [_jsx("option", { value: "math", children: t('math') }), _jsx("option", { value: "chinese", children: t('chinese') }), _jsx("option", { value: "english", children: t('english') })] })] }), _jsxs("label", { children: [t('schoolDate'), _jsx("input", { type: "date", value: date, onChange: event => setDate(event.target.value) })] }), _jsxs("label", { children: [t('schoolChoosePages'), _jsx("input", { type: "file", accept: "image/*", multiple: true, onChange: event => setFiles(Array.from(event.target.files ?? [])) })] })] }), _jsx("div", { className: css.actions, children: _jsx(Button, { size: "sm", variant: "primary", disabled: busy || !files.length || !title.trim(), onClick: () => void importPaper(), children: t('schoolStartImport') }) })] }), papers.length > 0 && _jsxs("div", { children: [_jsx("h2", { children: t('schoolPapers') }), papers.map(item => _jsxs("article", { className: css.row, children: [_jsxs("div", { children: [_jsx("strong", { children: item.batch.title }), _jsxs("small", { children: [subjectLabel(item.batch.subject), " \u00B7 ", item.pageIds.length, " ", t('schoolPage')] })] }), openVersion && item.reviewed.length === item.pageIds.length && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(async () => {
                                    const reply = await api(sessionId, { action: 'practice', id: item.batch.id });
                                    if (!reply.versionId)
                                        throw new Error(t('failed'));
                                    await openVersion(reply.versionId);
                                }), children: t('schoolPractice') }), item.pageIds.map((id, index) => _jsxs(Button, { size: "sm", variant: "ghost", disabled: busy || !item.batch.pages.some(value => value.id === id), onClick: () => void run(() => loadPage(item, id)), children: [t('schoolPage'), " ", index + 1] }, id))] }, item.batch.id))] }), paper && page && _jsxs("div", { className: css.section, children: [_jsxs("h2", { children: [paper.batch.title, " \u00B7 ", t('schoolPage'), " ", paper.pageIds.indexOf(pageId) + 1] }), image ? _jsx("img", { className: css.sourceImage, src: image, alt: paper.batch.title }) : _jsx("p", { role: "status", children: t('schoolImageUnavailable') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy || !image || page.reviewed, onClick: () => void mutatePage({ action: 'transcribe', id: paper.batch.id, pageId, revision: page.revision }), children: t('schoolRecognize') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => setQuestions(rows => [...rows, { id: crypto.randomUUID(), number: String(rows.length + 1), stem: '', answer: '', reference: '', regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }], judgment: 'unknown' }]), children: t('schoolAddQuestion') }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy || !questions.length || questions.some(question => question.judgment === 'unknown' || !question.stem.trim()), onClick: () => void mutatePage({ action: 'review', id: paper.batch.id, pageId, revision: page.revision, operationId: crypto.randomUUID(), questions }), children: t('schoolSave') })] }), questions.length ? questions.map((question, index) => _jsxs("article", { className: css.question, children: [_jsx("strong", { children: question.number || index + 1 }), _jsxs("label", { children: [t('question'), _jsx("textarea", { value: question.stem, onChange: event => setQuestions(rows => rows.map(row => row.id === question.id ? { ...row, stem: event.target.value } : row)) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('response'), _jsx("textarea", { value: question.answer, onChange: event => setQuestions(rows => rows.map(row => row.id === question.id ? { ...row, answer: event.target.value } : row)) })] }), _jsxs("label", { children: [t('answer'), _jsx("textarea", { value: question.reference, onChange: event => setQuestions(rows => rows.map(row => row.id === question.id ? { ...row, reference: event.target.value } : row)) })] })] }), _jsxs("label", { children: [t('schoolJudgment'), _jsx("select", { value: question.judgment, onChange: event => setQuestions(rows => rows.map(row => row.id === question.id ? { ...row, judgment: event.target.value } : row)), children: Object.entries(labels).map(([value, key]) => _jsx("option", { value: value, children: t(key) }, value)) })] })] }, question.id)) : _jsx("p", { children: t('schoolNoQuestions') })] })] });
}
//# sourceMappingURL=school-papers-view.js.map