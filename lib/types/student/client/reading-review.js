import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Explicit local recognition stays separate from the learner's listening answer. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { diffLearnerText } from "./text-diff.js";
import css from './learning.module.css';
import workbench from './workbench.module.css';
/** Keep recognition local to this recording; unmount cancels work and discards its draft. */
export function ReadingReview({ input, check, confirm, checking, disabled, auto = false, t }) {
    const [draft, setDraft] = useState(undefined), [text, setText] = useState(''), [confirmed, setConfirmed] = useState(false);
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const request = useRef(undefined), started = useRef(false);
    useEffect(() => () => { request.current?.abort(); }, []);
    async function start() {
        if (request.current)
            return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        checking(true);
        setError('');
        try {
            const result = await check(input, controller.signal);
            if (controller.signal.aborted)
                return;
            setDraft(result);
            setText(result.text);
            setConfirmed(false);
            confirm(undefined);
        }
        catch (reason) {
            if (!controller.signal.aborted)
                setError(reason instanceof Error ? reason.message : t('rrFailed'));
        }
        finally {
            if (request.current === controller) {
                request.current = undefined;
                setBusy(false);
                checking(false);
            }
        }
    }
    useEffect(() => {
        if (!auto || started.current || disabled)
            return;
        started.current = true;
        void start();
    }, [auto, disabled]);
    return _jsxs("section", { className: css.card, "aria-label": t('rrTitle'), children: [_jsx("p", { children: t('rrHelp') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: disabled || busy, onClick: () => { void start(); }, children: t('rrCheck') }), busy && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { request.current?.abort(); request.current = undefined; setBusy(false); checking(false); }, children: t('rrCancel') })] }), busy && _jsx("div", { className: workbench.loading, "aria-busy": "true", "aria-label": t('rrCheck'), children: _jsx("span", {}) }), error && _jsx("p", { role: "alert", children: error }), draft && _jsxs(_Fragment, { children: [_jsxs("label", { className: css.editor, children: [t('rrReference'), _jsx("p", { children: draft.reference })] }), _jsxs("details", { children: [_jsx("summary", { children: t('rrRaw') }), _jsx("p", { children: draft.text })] }), _jsxs("label", { className: css.editor, children: [t('rrDraft'), _jsx("textarea", { value: text, maxLength: 2000, disabled: disabled || busy, onChange: event => { setText(event.target.value); setConfirmed(false); confirm(undefined); } })] }), _jsx("p", { children: t('rrDifference') }), _jsx("p", { className: css.diffText, "aria-label": t('rrDifference'), children: diffLearnerText(draft.reference, text).map((part, index) => part.added ? _jsx("ins", { children: part.value }, index) : part.removed ? _jsx("del", { children: part.value }, index) : _jsx("span", { children: part.value }, index)) }), _jsx("p", { children: t('rrLegend') }), _jsx(Button, { size: "sm", variant: "outline", disabled: disabled || busy || confirmed || !text.trim(), onClick: () => { confirm({ recognized: draft.text, text: text.trim() }); setConfirmed(true); }, children: t(confirmed ? 'rrConfirmed' : 'rrConfirm') })] })] });
}
//# sourceMappingURL=reading-review.js.map