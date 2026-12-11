import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Recent native evidence is loaded on demand and never interpreted as a grade. */
import { useEffect, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './learning.module.css';
/** Show excerpts with a link to complete original messages and audio.
 * @param props - Authorized reader, current session and locale.
 * @returns Bounded list preserving loaded content during a refresh failure.
 */
export function RecentLearning({ sessionId, active, actions, t }) {
    const [open, setOpen] = useState(false), [refresh, setRefresh] = useState(0);
    const [data, setData] = useState(undefined), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!open || !active)
            return;
        const controller = new AbortController();
        setBusy(true);
        setError('');
        void actions.read(sessionId, controller.signal).then(value => { if (!controller.signal.aborted)
            setData(value); }).catch(reason => { if (!controller.signal.aborted)
            setError(reason instanceof Error ? reason.message : t('recentFailed')); }).finally(() => { if (!controller.signal.aborted)
            setBusy(false); });
        return () => controller.abort();
    }, [open, active, refresh, sessionId, actions, t]);
    return _jsxs("section", { className: css.panel, children: [_jsx(Button, { size: "sm", variant: "outline", "aria-expanded": open, onClick: () => setOpen(value => !value), children: t('recentTitle') }), open && _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRefresh(value => value + 1), children: t('learningRefresh') }), busy && _jsx("div", { "aria-busy": "true", "aria-label": t('recentTitle'), children: "\u2026" }), error && _jsx("p", { role: "alert", children: error }), data?.partial && _jsx("p", { role: "status", children: t('recentPartial') }), !busy && data && !data.rows.length && _jsx("p", { children: t('recentEmpty') }), data?.rows.map(row => _jsxs("details", { className: css.card, children: [_jsxs("summary", { children: [row.title || t('recentLegacy'), " \u00B7 ", new Date(row.at).toLocaleString()] }), row.question && _jsxs("p", { children: [t('tutorQuestion'), ": ", row.question] }), row.answer && _jsxs("p", { children: [t('contentAnswer'), ": ", row.answer] }), row.recording && _jsx("p", { children: t('recentRecording') }), row.feedback && _jsxs("p", { children: [t('recentFeedback'), ": ", row.feedback] }), !row.id && _jsx("p", { children: t('recentLegacy') }), _jsx(Button, { size: "sm", onClick: () => { void actions.open(row.sessionId).catch(reason => setError(reason instanceof Error ? reason.message : t('recentFailed'))); }, children: t('recentOpen') })] }, row.sessionId + '/' + row.id))] })] });
}
//# sourceMappingURL=recent-learning.js.map