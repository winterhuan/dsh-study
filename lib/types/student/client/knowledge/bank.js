import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { BankActivityView, label } from "./bank-activity.js";
import { AddQuestion, DecidePoints, QuestionCard, SuggestedPoints, subjects } from "./bank-question.js";
import css from './bank.module.css';
const uid = () => crypto.randomUUID();
function Filters({ value, zh, data, apply }) {
    const [search, setSearch] = useState(value.search ?? '');
    const books = new Map(data.books.filter(b => !value.subject || b.subject === value.subject).map(b => [b.id, b.title]));
    const inScope = ({ bookId }) => value.bookId ? bookId === value.bookId : books.has(bookId);
    const bookLabel = ({ bookId, title }) => value.bookId ? title : books.get(bookId) + ' · ' + title;
    const workbooks = new Map(data.workbooks.filter(inScope).map(w => [w.id, bookLabel(w)]));
    const options = { manual: zh ? '手工录入' : 'Added manually', workbook: zh ? '同步练习册' : 'Workbooks', school: zh ? '学校试卷' : 'School papers', generated: zh ? '系统试卷' : 'Generated papers',
        mistakes: zh ? '错题' : 'Mistakes', weak: zh ? '最近一次答错' : 'Last answer wrong', suggested: zh ? '有知识点建议' : 'Suggested points', unresolved: zh ? '待核对且暂无建议' : 'Pending without suggestions' };
    const choose = (change) => apply({ ...value, offset: 0, ...change });
    return _jsxs("div", { className: css.stack, children: [_jsxs("form", { className: css.row, onSubmit: e => { e.preventDefault(); choose({ search }); }, children: [_jsx("input", { className: css.grow, "aria-label": zh ? '搜索题库' : 'Search bank', type: "search", maxLength: 200, placeholder: zh ? '输入题干或知识点' : 'Search questions or points', value: search, onChange: e => setSearch(e.target.value) }), _jsx(Button, { size: "sm", onClick: () => choose({ search }), children: zh ? '搜索' : 'Search' }), _jsxs("select", { "aria-label": zh ? '学科' : 'Subject', value: value.subject ?? '', onChange: e => apply({ subject: e.target.value || undefined,
                            source: value.source, status: value.status, search: value.search }), children: [_jsx("option", { value: "", children: zh ? '全部学科' : 'All subjects' }), Object.entries(subjects(zh)).map(([key, text]) => _jsx("option", { value: key, children: text }, key))] }), _jsxs("select", { "aria-label": zh ? '题目来源' : 'Source', value: value.source ?? '', onChange: e => choose({ source: e.target.value || undefined }), children: [_jsx("option", { value: "", children: zh ? '全部来源' : 'All sources' }), Object.entries(options).map(([key, text]) => _jsx("option", { value: key, children: text }, key))] }), _jsxs("select", { "aria-label": zh ? '知识点核对状态' : 'Review status', value: value.status ?? '', onChange: e => choose({ status: e.target.value || undefined }), children: [_jsx("option", { value: "", children: zh ? '全部核对状态' : 'All review states' }), ['pending', 'linked', 'no-match'].map(k => _jsx("option", { value: k, children: label(k, zh) }, k))] }), _jsx("button", { type: "button", className: css.link, onClick: () => { setSearch(''); apply({}); }, children: zh ? '清除筛选' : 'Reset filters' })] }), _jsxs("details", { children: [_jsx("summary", { children: zh ? '按教材、练习章节或知识点筛选' : 'Textbooks, sections and knowledge points' }), _jsxs("div", { className: css.filters, children: [_jsxs("label", { children: [zh ? '教材' : 'Textbook', _jsxs("select", { value: value.bookId ?? '', onChange: e => choose({ bookId: e.target.value || undefined, unitId: undefined, lessonId: undefined, workbookId: undefined, sectionId: undefined }), children: [_jsx("option", { value: "", children: zh ? '全部教材' : 'All books' }), Array.from(books, ([id, title]) => _jsx("option", { value: id, children: title }, id))] })] }), _jsxs("label", { children: [zh ? '单元' : 'Unit', _jsxs("select", { value: value.unitId ?? '', onChange: e => choose({ unitId: Number(e.target.value) || undefined, lessonId: undefined }), children: [_jsx("option", { value: "", children: zh ? '全部单元' : 'All units' }), data.units.filter(inScope).map(u => _jsx("option", { value: u.id, children: bookLabel(u) }, u.id))] })] }), _jsxs("label", { children: [zh ? '课文' : 'Lesson', _jsxs("select", { value: value.lessonId ?? '', onChange: e => choose({ lessonId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: zh ? '全部课文' : 'All lessons' }), data.lessons.filter(l => inScope(l) && (!value.unitId || l.unitId === value.unitId)).map(l => _jsx("option", { value: l.id, children: bookLabel(l) }, l.id))] })] }), _jsxs("label", { children: [zh ? '练习册' : 'Workbook', _jsxs("select", { value: value.workbookId ?? '', onChange: e => choose({ workbookId: e.target.value || undefined, sectionId: undefined }), children: [_jsx("option", { value: "", children: zh ? '全部练习册' : 'All workbooks' }), Array.from(workbooks, ([id, title]) => _jsx("option", { value: id, children: title }, id))] })] }), _jsxs("label", { children: [zh ? '练习章节' : 'Section', _jsxs("select", { value: value.sectionId ?? '', onChange: e => choose({ sectionId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: zh ? '全部章节' : 'All sections' }), data.sections.filter(s => value.workbookId ? s.workbookId === value.workbookId : workbooks.has(s.workbookId))
                                                .map(s => _jsx("option", { value: s.id, children: value.workbookId ? s.title : workbooks.get(s.workbookId) + ' · ' + s.title }, s.id))] })] }), _jsxs("label", { children: [zh ? '知识点' : 'Point', _jsxs("select", { value: value.pointId ?? '', onChange: e => choose({ pointId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: zh ? '全部知识点' : 'All points' }), data.points.filter(p => !value.subject || p.subject === value.subject).map(p => _jsx("option", { value: p.id, children: p.name }, p.id))] })] })] })] })] });
}
/** One screen for reviewing assignments and running independent, resumable practice. */
export function Bank({ zh, read, target, request, onPoint, onMistake, openVersion }) {
    const [filter, setFilter] = useState(() => ({ mistakeId: target?.mistakeId, pointId: target?.pointId, paperId: target?.paperId, questionIds: target?.questionIds }));
    const [data, setData] = useState(), [activity, setActivity] = useState(), [editor, setEditor] = useState();
    const [selection, setSelection] = useState([]), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [failure, setFailure] = useState('');
    const [title, setTitle] = useState(zh ? '专项练习' : 'Targeted practice'), [mode, setMode] = useState('online');
    const seq = useRef(0), launch = useRef(undefined), panel = useRef(null);
    const ids = selection.map(q => q.id);
    function show(e) { setEditor(e); setMessage(''); panel.current?.scrollIntoView?.({ block: 'start' }); }
    async function run(c, close = false) {
        const stamp = ++seq.current;
        setBusy(true);
        setFailure('');
        setMessage('');
        try {
            let result = await request(c);
            if (stamp !== seq.current)
                return;
            if (result.kind === 'paper') {
                setEditor(undefined);
                setSelection([]);
                openVersion(result.versionId);
                return;
            }
            if (result.kind === 'saved' || close) {
                const next = c.action === 'add' && result.kind === 'saved' ? { questionIds: result.questionIds } : filter;
                setEditor(undefined);
                setSelection([]);
                setMessage(close ? (zh ? '进度已保存' : 'Progress saved') : c.action === 'suggest' ? (zh ? '已更新建议，请逐题核对' : 'Suggestions ready for review') : (zh ? '已保存' : 'Saved'));
                result = await request({ action: 'list', filter: next });
                if (stamp !== seq.current)
                    return;
                setFilter(next);
            }
            else if (c.action === 'list')
                setFilter(c.filter);
            if (result.kind === 'list') {
                setData(result);
                setActivity(undefined);
            }
            if (result.kind === 'activity') {
                setActivity(result.activity);
                setEditor(undefined);
                setSelection([]);
            }
        }
        catch (error) {
            if (stamp === seq.current)
                setFailure(error instanceof Error ? error.message : (zh ? '请求失败，请重试' : 'Request failed. Try again.'));
        }
        finally {
            if (stamp === seq.current)
                setBusy(false);
        }
    }
    useEffect(() => {
        if (target?.practice && target.questionIds?.length) {
            launch.current ??= uid();
            void run({ action: 'start', questionIds: target.questionIds, requestId: launch.current, source: 'targeted' });
        }
        else
            void run({ action: 'list', filter });
        return () => { seq.current++; };
    }, []);
    const back = () => void run({ action: 'list', filter });
    const apply = (next) => { setSelection([]); setEditor(undefined); void run({ action: 'list', filter: next }); };
    function page(offset) { void run({ action: 'list', filter: { ...filter, offset } }); panel.current?.scrollIntoView?.({ block: 'start' }); }
    const mixed = selection.some(q => q.subject !== selection[0]?.subject);
    return _jsxs("div", { className: `${css.root} study-surface`, "aria-busy": busy, ref: panel, children: [failure && _jsxs("div", { role: "alert", className: css.row, children: [_jsx("p", { children: failure }), _jsx("button", { className: css.link, onClick: back, children: zh ? '重新读取' : 'Reload' })] }), message && _jsx("p", { role: "status", children: message }), busy && !data && !activity && _jsx("p", { role: "status", children: zh ? '正在加载题库' : 'Loading question bank' }), activity ? _jsx(BankActivityView, { read: read, value: activity, zh: zh, busy: busy, run: run, back: back, onMistake: onMistake }, activity.id + '/' + activity.revision) :
                data && _jsxs("fieldset", { disabled: busy, className: css.stack, children: [_jsxs("div", { className: css.header, children: [_jsxs("h2", { children: [zh ? '题库' : 'Question bank', " \u00B7 ", data.total] }), _jsxs("small", { children: [label('pending', zh), " \u00B7 ", data.pending] }), _jsx(Button, { variant: "primary", size: "sm", onClick: () => show({ mode: 'add', variant: false }), children: zh ? '添加题目' : 'Add question' })] }), data.open.length > 0 && _jsxs("details", { children: [_jsxs("summary", { children: [zh ? '继续练习与查看批改' : 'Continue practice and review grades', " \u00B7 ", data.open.length] }), _jsx("div", { className: css.points, children: data.open.map(item => _jsxs("button", { className: css.link, onClick: () => run({ action: 'open', attemptId: item.id }), children: [label(item.source, zh), " \u00B7 ", item.count, " ", zh ? '题' : 'questions', " \u00B7 ", label(item.status, zh), " \u00B7 ", new Date(item.startedAt).toLocaleString()] }, item.id)) })] }), editor?.mode === 'add' ? _jsx(AddQuestion, { initial: editor.question, variant: editor.variant, subject: filter.subject, zh: zh, run: run, cancel: () => setEditor(undefined) }, editor.question?.id ?? 'new')
                            : editor?.mode === 'suggestions' ? _jsx(SuggestedPoints, { read: read, items: editor.questions, points: data.points, zh: zh, run: run, cancel: () => setEditor(undefined) })
                                : editor?.mode === 'review' ? _jsx(DecidePoints, { read: read, items: editor.questions, points: data.points, zh: zh, run: run, cancel: () => setEditor(undefined) })
                                    : editor?.mode === 'paper' ? _jsxs("div", { className: css.review, children: [_jsxs("label", { children: [zh ? '试卷标题' : 'Paper title', _jsx("input", { value: title, maxLength: 160, onChange: e => setTitle(e.target.value) })] }), _jsxs("label", { children: [zh ? '作答方式' : 'Mode', _jsxs("select", { value: mode, onChange: e => setMode(e.target.value === 'paper' ? 'paper' : 'online'), children: [_jsx("option", { value: "online", children: zh ? '在线作答' : 'Online' }), _jsx("option", { value: "paper", children: zh ? '纸面作答' : 'On paper' })] })] }), _jsxs("div", { className: css.row, children: [_jsx(Button, { variant: "primary", size: "sm", disabled: !title.trim(), onClick: () => run({ action: 'paper', mode, title, requestId: uid(), questionIds: ids, bookId: filter.bookId }), children: zh ? '生成试卷草稿' : 'Create paper draft' }), _jsx(Button, { size: "sm", onClick: () => setEditor(undefined), children: zh ? '取消' : 'Cancel' })] })] })
                                        : _jsxs(_Fragment, { children: [_jsx(Filters, { value: filter, apply: apply, data: data, zh: zh }), _jsxs("div", { className: css.actions, children: [_jsxs("button", { className: css.link, onClick: () => setSelection(data.questions.every(q => ids.includes(q.id)) ? selection.filter(q => !data.questions.some(p => p.id === q.id)) : [...selection, ...data.questions.filter(q => !ids.includes(q.id))].slice(0, 100)), children: [zh ? '全选本页' : 'Select page', " \u00B7 ", ids.length, "/100"] }), _jsx(Button, { size: "sm", disabled: !ids.length, onClick: () => run({ action: 'suggest', questionIds: ids }), children: zh ? '生成建议' : 'Suggest points' }), selection.some(q => q.status === 'pending' && q.candidates.length > 0) && _jsx(Button, { size: "sm", onClick: () => show({ mode: 'suggestions', questions: selection }), children: zh ? '逐题核对建议' : 'Review suggestions' }), _jsx(Button, { size: "sm", disabled: !ids.length || mixed, onClick: () => show({ mode: 'review', questions: selection }), children: zh ? '批量核对' : 'Review selection' }), _jsx(Button, { size: "sm", disabled: !ids.length || mixed, onClick: () => show({ mode: 'paper' }), children: zh ? '选题组卷' : 'Build paper' }), _jsx(Button, { size: "sm", variant: "primary", disabled: !ids.length || mixed, onClick: () => run({ action: 'start', source: 'targeted', questionIds: ids, requestId: uid() }), children: zh ? '专项练习' : 'Practice selected' }), ids.length > 0 && _jsx("button", { className: css.link, onClick: () => setSelection([]), children: zh ? '取消选择' : 'Clear selection' }), mixed && _jsx("small", { children: zh ? '请按学科分别练习和组卷' : 'Choose a single subject for each activity' })] }), !data.questions.length && _jsx("p", { children: zh ? '暂无符合筛选条件的题目。' : 'No questions match the current filters.' }), data.questions.map(q => _jsx(QuestionCard, { read: read, q: q, zh: zh, selected: ids.includes(q.id), onPoint: onPoint, onMistake: onMistake, toggle: () => setSelection(ids.includes(q.id) ? selection.filter(x => x.id !== q.id) : [...selection, q].slice(0, 100)), practice: (source, mistakeId) => run({ action: 'start', source, questionIds: [q.id], requestId: uid(), ...(mistakeId && { mistakeIds: [mistakeId] }) }), review: () => show({ mode: 'review', questions: [q] }), edit: variant => show({ mode: 'add', question: q, variant }) }, q.id)), data.total > data.questions.length && _jsxs("div", { className: css.row, children: [_jsx(Button, { size: "sm", disabled: data.offset === 0, onClick: () => page(Math.max(0, data.offset - 20)), children: zh ? '上一页' : 'Previous' }), _jsxs("small", { children: [data.offset + 1, "\u2013", data.offset + data.questions.length, " / ", data.total] }), _jsx(Button, { size: "sm", disabled: data.offset + data.questions.length >= data.total, onClick: () => page(data.offset + 20), children: zh ? '下一页' : 'Next' })] })] })] })] });
}
//# sourceMappingURL=bank.js.map