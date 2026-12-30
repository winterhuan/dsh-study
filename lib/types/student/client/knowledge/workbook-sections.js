import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { QuestionMaterials } from "./materials.js";
import css from './workbooks.module.css';
export function SectionPractice({ section, items, t, zh, submit, back, open, read }) {
    const [draft, setDraft] = useState(() => items.map(({ questionId, revision, question }) => ({ questionId, revision, response: question.response })));
    const [confirm, setConfirm] = useState(false);
    const complete = items.every(item => item.phase === 'complete'), review = items.some(item => item.phase === 'review');
    const send = (operation) => submit({ action: 'section-work', workbookId: section.workbookId, sectionId: section.id, items: draft, operation });
    function update(i, fields) {
        setDraft(entries => entries.map((entry, j) => i === j ? { ...entry, ...fields } : entry));
    }
    return _jsxs("div", { className: css.stack, children: [_jsxs("div", { className: css.row, children: [_jsx("h3", { children: section.title }), _jsx(Button, { size: "sm", variant: "outline", onClick: back, children: t('wbBack') })] }), items.map(({ question: q, phase, questionId, pageId, materials }, i) => {
                if (review && phase !== 'review' || !complete && phase === 'complete')
                    return null;
                return _jsxs("div", { className: css.question, children: [_jsxs("h3", { children: [q.number, "\u3000", q.prompt] }), _jsx(QuestionMaterials, { materials: materials, read: read, zh: zh }), phase === 'edit' ? _jsx(Button, { size: "sm", variant: "outline", onClick: () => open(pageId), children: t('wbPageManage') }) :
                            complete || review ? _jsxs(_Fragment, { children: [_jsxs("p", { children: [t('wbAnswer'), " \u00B7 ", q.response] }), q.reference && _jsxs("p", { children: [t('wbReference'), " \u00B7 ", q.reference] }), review ? _jsx("div", { className: css.toolButtons, children: ['correct', 'partial', 'wrong'].map(judgment => _jsx(Button, { size: "sm", variant: draft[i].judgment === judgment ? 'primary' : 'outline', "aria-pressed": draft[i].judgment === judgment, onClick: () => update(i, { judgment }), children: t(judgment === 'correct' ? 'wbCorrect' : judgment === 'partial' ? 'wbPartlyCorrect' : 'wbWrong') }, judgment)) }) :
                                        _jsx("strong", { children: t(q.status === 'correct' ? 'wbCorrect' : q.status === 'partial' ? 'wbPartlyCorrect' : 'wbWrong') })] }) : _jsxs("label", { children: [t('wbAnswer'), _jsx("textarea", { maxLength: 8000, value: draft[i].response, onChange: e => update(i, { response: e.target.value }) })] })] }, questionId);
            }), _jsx("div", { className: css.actions, children: complete ? _jsxs(_Fragment, { children: [confirm && _jsxs(_Fragment, { children: [_jsx("span", { children: t('wbConfirmRetake') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => setConfirm(false), children: t('wbCancel') })] }), _jsx(Button, { size: "sm", variant: "primary", onClick: () => confirm ? send('retake') : setConfirm(true), children: t('wbRetake') })] }) :
                    review ? _jsx(Button, { size: "sm", variant: "primary", disabled: items.some((item, i) => item.phase === 'review' && !draft[i].judgment), onClick: () => send('grade'), children: t('wbFinal') }) :
                        _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => send('draft'), children: t('wbSave') }), _jsx(Button, { size: "sm", variant: "primary", disabled: !draft.some((entry, i) => items[i].phase !== 'complete' && entry.response.trim()), onClick: () => send('submit'), children: t('wbSubmit') })] }) }), complete && _jsxs("details", { children: [_jsx("summary", { children: zh ? '管理原始资料' : 'Manage scans' }), _jsx("div", { className: css.toolButtons, children: section.pageIds.map((id, i) => _jsxs(Button, { variant: "outline", size: "sm", onClick: () => open(id), children: [t('wbPageManage'), " \u00B7 ", i + 1] }, id)) })] })] });
}
export function AssignQuestions({ page, lessons, units, zh, t, save }) {
    const [values, setValues] = useState(() => page.questions.map((_, i) => page.assignments?.[i] ?? null));
    const set = (i, value) => setValues(rows => rows.map((row, j) => i === j ? value : row));
    return _jsxs("details", { className: css.fold, children: [_jsx("summary", { children: zh ? '逐题分配章节' : 'Assign questions to sections' }), _jsxs("div", { className: css.foldBody, children: [page.questions.map((q, i) => {
                        const value = values[i];
                        return _jsxs("div", { className: css.stack, children: [_jsxs("label", { children: [q.number, " \u00B7 ", q.prompt, _jsxs("select", { "aria-label": zh ? `第 ${q.number} 题的练习章节` : `Section for question ${q.number}`, value: value?.kind ?? 'auto', onChange: e => {
                                                switch (e.target.value) {
                                                    case 'lessons':
                                                        set(i, { kind: 'lessons', lessons: [] });
                                                        break;
                                                    case 'whole':
                                                        set(i, { kind: 'whole', title: zh ? '期末自测' : 'Final assessment' });
                                                        break;
                                                    case 'unit':
                                                        set(i, { kind: 'unit', unitId: units[0].unitId });
                                                        break;
                                                    case 'pending':
                                                        set(i, { kind: 'pending' });
                                                        break;
                                                    default: set(i, null);
                                                }
                                            }, children: [_jsx("option", { value: "auto", children: zh ? '沿用原范围' : 'Original scope' }), _jsx("option", { value: "lessons", children: zh ? '单课或多课' : 'One or more lessons' }), !!units.length && _jsx("option", { value: "unit", children: zh ? '单元综合' : 'Unit review' }), _jsx("option", { value: "whole", children: zh ? '全册综合' : 'Whole book' }), _jsx("option", { value: "pending", children: zh ? '待核对' : 'Unassigned' })] })] }), value?.kind === 'lessons' && _jsx("div", { className: css.links, children: lessons.map(l => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: value.lessons.includes(l.id), onChange: e => set(i, { kind: 'lessons', lessons: e.target.checked ? [...value.lessons, l.id] : value.lessons.filter(id => id !== l.id) }) }), l.unit, " \u00B7 ", l.title] }, l.id)) }), value?.kind === 'unit' && _jsx("select", { "aria-label": zh ? '单元' : 'Unit', value: value.unitId, onChange: e => set(i, { kind: 'unit', unitId: Number(e.target.value) }), children: units.map(u => _jsx("option", { value: u.unitId, children: u.title }, u.unitId)) }), value?.kind === 'whole' && _jsx("input", { "aria-label": t('wbSection'), maxLength: 240, value: value.title, onChange: e => set(i, { kind: 'whole', title: e.target.value }) }), !i && values.length > 1 && _jsx(Button, { size: "sm", variant: "outline", onClick: () => setValues(values.map(() => value ?? null)), children: zh ? '应用到本页所有题' : 'Apply to all questions' })] }, i);
                    }), _jsx(Button, { size: "sm", variant: "primary", disabled: values.some(v => v?.kind === 'lessons' && !v.lessons.length || v?.kind === 'whole' && !v.title.trim()), onClick: () => save(values), children: t('wbSave') })] })] });
}
//# sourceMappingURL=workbook-sections.js.map