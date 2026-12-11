import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Suggestions remain editor choices until the existing human-confirmation save. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { mistakeLinkKey } from "../mistakes/schema.js";
/** Display bounded, cancellable suggestions beside the current association editor.
 * @param props - Unsaved question, source reader, choice callback and locale.
 * @returns Evidence excerpts and explicit selection controls.
 */
export function MistakeSuggestions({ question, revision, suggest, choose, preview, t }) {
    const [rows, setRows] = useState(undefined), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const controller = useRef(undefined);
    useEffect(() => () => controller.current?.abort(), []);
    return _jsxs("section", { children: [_jsx("p", { children: t('suggestHelp') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || !question.stem.trim(), onClick: () => {
                    if (controller.current && !controller.current.signal.aborted)
                        return;
                    const task = new AbortController();
                    controller.current = task;
                    setBusy(true);
                    setError('');
                    void suggest(question, revision, task.signal).then(value => { if (!task.signal.aborted)
                        setRows(value); }).catch(reason => { if (!task.signal.aborted)
                        setError(reason instanceof Error ? reason.message : t('readFailed')); }).finally(() => { if (!task.signal.aborted)
                        setBusy(false); task.abort(); });
                }, children: t('suggestLinks') }), busy && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { controller.current?.abort(); setBusy(false); }, children: t('cancel') }), error && _jsx("p", { role: "alert", children: error }), rows && !rows.length && _jsx("p", { children: t('suggestEmpty') }), rows?.map((row, i) => _jsxs("article", { children: [preview(row.link), _jsx("blockquote", { children: row.quote }), _jsx("p", { children: row.reason }), _jsx(Button, { size: "sm", disabled: question.links.length >= 20 || question.links.some(link => mistakeLinkKey(link) === mistakeLinkKey(row.link)), onClick: () => choose(row.link), children: t('link') })] }, i))] });
}
//# sourceMappingURL=mistake-suggestions.js.map