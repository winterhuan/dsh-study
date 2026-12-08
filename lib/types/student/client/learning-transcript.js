import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Review a timestamp transcript next to its original audio; edits always create a new draft. */
import { useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './learning.module.css';
export function TranscriptEditor({ recording, sessionId, transcript, t }) {
    const [open, setOpen] = useState(false), [value, setValue] = useState(null), [body, setBody] = useState(''), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const request = useRef(), lock = useRef(false);
    const binding = { bookId: recording.bookId, audioId: recording.id, sha256: recording.sha256 };
    async function run(command) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await transcript(sessionId, command);
            setValue(result);
            const text = result?.segments.map(s => `${s.start} | ${s.end} | ${s.text}`).join('\n') ?? '';
            setBody(text);
            setSaved(text);
            setOpen(true);
            request.current = undefined;
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('learningTranscriptInvalid'));
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    function save(review) {
        const key = JSON.stringify([review, body, value?.revision ?? 0]);
        if (request.current?.key !== key)
            request.current = { key, id: crypto.randomUUID() };
        if (review) {
            void run({ ...binding, action: 'review', revision: value.revision, requestId: request.current.id });
            return;
        }
        try {
            const segments = body.split('\n').filter(line => line.trim()).map((line, i) => {
                const match = /^\s*(\d+(?:\.\d+)?)\s*\|\s*(\d+(?:\.\d+)?)\s*\|\s*(.+)$/u.exec(line);
                if (!match)
                    throw new Error(t('learningTranscriptInvalid'));
                return { id: value?.segments[i]?.id ?? `sentence-${i + 1}`, start: Number(match[1]), end: Number(match[2]), text: match[3].trim() };
            });
            void run({ ...binding, action: 'save', revision: value?.revision ?? 0, requestId: request.current.id, segments });
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('learningTranscriptInvalid'));
        }
    }
    return _jsxs("div", { className: css.editor, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { if (open)
                    setOpen(false);
                else
                    void run({ ...binding, action: 'read' }); }, children: t(open ? 'learningCancel' : 'learningTranscriptEdit') }), open && _jsxs(_Fragment, { children: [_jsx("p", { children: t('learningTranscriptFormat') }), _jsxs("label", { children: [t('learningSentence'), _jsx("textarea", { rows: 8, value: body, disabled: busy, maxLength: 100000, onChange: e => setBody(e.target.value) })] }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", disabled: busy || !body.trim() || (body === saved && value?.state !== 'reviewed'), onClick: () => save(false), children: t('learningTranscriptSave') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || !value || value.state !== 'draft' || body !== saved, onClick: () => save(true), children: t('learningTranscriptReview') })] }), value?.state === 'reviewed' && body === saved && _jsx("p", { role: "status", children: t('learningTranscriptReviewed') })] }), error && _jsx("p", { role: "alert", children: error })] });
}
//# sourceMappingURL=learning-transcript.js.map