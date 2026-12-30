import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './workbooks.module.css';
export function QuestionMaterials({ materials, read, zh, labels }) {
    const [current, setCurrent] = useState();
    const [src, setSrc] = useState('');
    const [failed, setFailed] = useState(false);
    const pending = useRef(null);
    useEffect(() => () => pending.current?.abort(), []);
    if (!materials.length)
        return null;
    async function show(item) {
        pending.current?.abort();
        setCurrent(item);
        setSrc('');
        setFailed(false);
        if (!item)
            return;
        if (!item.photoId) {
            setFailed(true);
            return;
        }
        const controller = new AbortController();
        pending.current = controller;
        try {
            const image = await read(item.pageId, item.photoId, controller.signal);
            if (controller.signal.aborted)
                return;
            if (image)
                setSrc('data:' + image.mediaType + ';base64,' + image.data);
            else
                setFailed(true);
        }
        catch {
            if (!controller.signal.aborted)
                setFailed(true);
        }
    }
    const label = (item) => labels ? (item.primary ? labels.primary : labels.extra + ' ' + item.number) : [item.primary ? (zh ? '原始资料' : 'Original scan') : (zh ? '补充资料' : 'Additional scan'), item.number].join(' ');
    return _jsxs("div", { className: css.stack, children: [_jsx("div", { className: css.toolButtons, children: materials.map(item => {
                    const opened = current?.pageId === item.pageId;
                    return _jsx(Button, { size: "sm", variant: "outline", "aria-expanded": opened, onClick: () => show(opened ? undefined : item), children: opened && labels ? labels.hide : label(item) }, item.pageId);
                }) }), current && (failed ? _jsxs("div", { role: "alert", className: css.toolButtons, children: [labels?.unavailable ?? (zh ? '暂时无法查看原图，仍可继续作答。' : 'The scan is unavailable. You can keep working.'), current.photoId && _jsx(Button, { size: "sm", onClick: () => show(current), children: labels?.retry ?? (zh ? '重试' : 'Retry') })] }) : src ? _jsx("img", { className: css.photo, src: src, alt: label(current), onError: () => setFailed(true) }) :
                _jsx("small", { role: "status", children: labels?.loading ?? (zh ? '正在读取原图…' : 'Loading scan…') }))] });
}
export function AssignMaterials({ page, pages, zh, save }) {
    const [index, setIndex] = useState(0);
    const [selected, setSelected] = useState(page.materialPageIds?.[0] ?? []);
    const choices = pages.filter(p => p.id !== page.id && p.workbookId === page.workbookId).sort((a, b) => a.number - b.number);
    if (!choices.length)
        return null;
    const original = page.materialPageIds?.[index] ?? [];
    const unchanged = original.length === selected.length && original.every((id, i) => selected[i] === id);
    return _jsxs("details", { className: css.fold, children: [_jsx("summary", { children: zh ? '关联跨页资料' : 'Link scans to a question' }), _jsxs("div", { className: css.foldBody, children: [_jsxs("label", { children: [zh ? '选择题目' : 'Question', _jsx("select", { value: index, disabled: !unchanged, onChange: e => {
                                    const next = Number(e.target.value);
                                    setSelected(page.materialPageIds?.[next] ?? []);
                                    setIndex(next);
                                }, children: page.questions.map((q, i) => _jsxs("option", { value: i, children: [q.number, " \u00B7 ", q.prompt.slice(0, 60)] }, i)) })] }), _jsx("small", { children: zh ? '按阅读顺序选择其他页。补充资料不增加题目或作答次数。' : 'Select other scans in reading order. A linked scan adds no new question or answer.' }), _jsx("div", { className: css.links, children: choices.map(p => {
                            const position = selected.indexOf(p.id);
                            return _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: position >= 0, disabled: position < 0 && selected.length >= 100, onChange: () => setSelected(position < 0 ? [...selected, p.id] : selected.filter(id => id !== p.id)) }), position >= 0 && _jsxs("strong", { children: [position + 1, "."] }), zh ? '资料' : 'Scan', " ", p.number, " \u00B7 ", p.title] }, p.id);
                        }) }), _jsxs("div", { className: css.toolButtons, children: [_jsx(Button, { size: "sm", variant: "primary", disabled: unchanged, onClick: () => save(index, selected), children: zh ? '保存跨页资料' : 'Save linked scans' }), !unchanged && _jsx(Button, { size: "sm", variant: "outline", onClick: () => setSelected(original), children: zh ? '取消' : 'Cancel' })] })] })] });
}
//# sourceMappingURL=materials.js.map