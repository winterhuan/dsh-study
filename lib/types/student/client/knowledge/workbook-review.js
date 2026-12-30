import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { proposeAttributions, workbookChoices } from "../../workbooks/workbook-skills.js";
import css from './workbooks.module.css';
function selected(index, targets) {
    return targets.length ? { index, status: 'linked', targets } : { index, status: 'pending' };
}
/** Saving a review never accepts untouched suggestions or resubmits answers. */
export function KnowledgePointReview({ book, page, zh, save }) {
    const stale = page.indexHash !== book.index.review.candidateSha256;
    const available = book.index.lessons.filter(l => !l.supplemental);
    const [scope, setScope] = useState(stale ? [] : page.lessons);
    const [items, setItems] = useState(() => page.attributions.map(item => {
        if (stale)
            return { index: item.index, status: 'pending' };
        if (item.status === 'linked')
            return selected(item.index, item.targets);
        return { index: item.index, status: item.status };
    }));
    const choices = useMemo(() => workbookChoices(book).sort((a, b) => Number(scope.includes(b.lessonId)) - Number(scope.includes(a.lessonId))), [book, scope]);
    const suggestions = useMemo(() => stale ? [] : proposeAttributions(book, page), [book, page, stale]);
    const update = (value) => setItems(old => old.map(item => item.index === value.index ? value : item));
    const name = (id) => available.find(l => l.id === id)?.title;
    const count = (status) => items.filter(item => item.status === status).length;
    const invalid = items.some(item => item.status === 'linked' && item.targets.some(t => !t.name.trim()));
    return _jsxs("details", { className: css.fold, children: [_jsxs("summary", { children: [zh ? '逐题核对知识点' : 'Review knowledge points', " \u00B7 ", zh
                        ? `已关联 ${count('linked')}，确认无匹配 ${count('no-match')}，待核对 ${count('pending')}`
                        : `Linked ${count('linked')}, no match ${count('no-match')}, pending ${count('pending')}`] }), _jsxs("div", { className: css.foldBody, children: [_jsxs("details", { open: !scope.length, children: [_jsxs("summary", { children: [zh ? '课文范围' : 'Lessons', " \u00B7 ", scope.map(name).join(' / ')] }), _jsx("div", { className: css.links, children: available.map(l => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: scope.includes(l.id), onChange: e => {
                                                const lessons = e.target.checked ? [...scope, l.id] : scope.filter(id => id !== l.id);
                                                setScope(lessons);
                                            } }), l.unit, " \u00B7 ", l.title] }, l.id)) })] }), page.questions.map((q, index) => {
                        const decision = items[index];
                        const targets = decision.status === 'linked' ? decision.targets : [];
                        const suggestion = suggestions[index];
                        const replace = (position, target) => update(selected(index, targets.map((t, i) => i === position ? target : t)));
                        return _jsxs("div", { className: css.question, children: [_jsxs("label", { children: [q.number, " \u00B7 ", q.prompt, _jsxs("select", { value: decision.status, onChange: e => {
                                                const value = e.target.value;
                                                if (value === 'pending' || value === 'no-match')
                                                    return update({ index, status: value });
                                                if (value === 'new')
                                                    return update(selected(index, [...targets, { name: '', lessonId: scope.length === 1 ? scope[0] : undefined }]));
                                                const { name, lessonId, conceptId } = choices[Number(value)];
                                                update(selected(index, [...targets, { name, lessonId, conceptId }]));
                                            }, children: [_jsx("option", { value: "pending", children: zh ? '待核对' : 'Pending review' }), _jsx("option", { value: "no-match", children: zh ? '确认无对应知识点' : 'Confirm no matching knowledge point' }), targets.length > 0 && _jsx("option", { value: "linked", disabled: true, children: zh ? `已关联 ${targets.length} 个知识点` : `Linked points (${targets.length})` }), _jsxs("optgroup", { label: zh ? '添加知识点' : 'Add knowledge point', disabled: targets.length >= 20, children: [choices.map((c, i) => _jsxs("option", { value: i, disabled: targets.some(t => t.conceptId === c.conceptId), children: [name(c.lessonId), " \u00B7 ", c.name] }, i)), _jsx("option", { value: "new", children: zh ? '手动输入知识点' : 'Enter a knowledge point' })] })] })] }), decision.status === 'pending' && suggestion?.status === 'linked' && suggestion.targets.every(t => !t.lessonId || scope.includes(t.lessonId)) &&
                                    _jsxs("div", { className: css.row, children: [_jsxs("span", { children: [zh ? '建议' : 'Suggested', " \u00B7 ", suggestion.targets.map(t => t.name).join(' / ')] }), _jsx(Button, { size: "sm", onClick: () => update(suggestion), children: zh ? '采纳建议' : 'Apply suggestion' })] }), targets.map((target, position) => _jsxs("div", { className: css.row, children: [target.conceptId ? _jsxs("span", { children: [target.lessonId && name(target.lessonId), " \u00B7 ", target.name] }) : _jsxs(_Fragment, { children: [_jsxs("label", { children: [zh ? '知识点名称' : 'Knowledge point', _jsx("input", { maxLength: 300, value: target.name, onChange: e => replace(position, { name: e.target.value, lessonId: target.lessonId }) })] }), _jsxs("label", { children: [zh ? '所属课文' : 'Lesson', _jsxs("select", { value: target.lessonId ?? '', onChange: e => replace(position, { ...target, lessonId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: zh ? '不限单课' : 'No single lesson' }), scope.map(id => _jsx("option", { value: id, children: name(id) }, id))] })] })] }), _jsx(Button, { size: "sm", onClick: () => update(selected(index, targets.filter((_, i) => i !== position))), children: zh ? '移除' : 'Remove' })] }, position))] }, index);
                    }), _jsx("div", { className: css.actions, children: _jsx(Button, { size: "sm", disabled: !scope.length || scope.length > 20 || invalid, onClick: () => save(scope, items), children: zh ? '保存逐题核对' : 'Save question review' }) })] })] });
}
//# sourceMappingURL=workbook-review.js.map