import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Review a timestamp transcript next to its original audio; edits always create a new draft. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './learning.module.css';
export function TranscriptEditor({ recording, sessionId, transcript, onChange, t, src }) {
    const [open, setOpen] = useState(false), [value, setValue] = useState(null), [body, setBody] = useState(''), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const player = useRef(null), boundary = useRef(undefined), controller = useRef(undefined);
    useEffect(() => () => controller.current?.abort(), []);
    const request = useRef(undefined), lock = useRef(false);
    const binding = { bookId: recording.bookId, audioId: recording.id, sha256: recording.sha256 };
    async function run(command) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        const task = new AbortController();
        controller.current = task;
        try {
            const result = await transcript(sessionId, command, task.signal);
            if (task.signal.aborted)
                return;
            onChange(result);
            setValue(result);
            const text = result?.segments.map(s => `${s.start} | ${s.end} | ${s.text}`).join('\n') ?? '';
            setBody(text);
            setSaved(text);
            setOpen(true);
            request.current = undefined;
        }
        catch (reason) {
            if (!task.signal.aborted)
                setError(reason instanceof Error ? reason.message : t('audioTranscriptInvalid'));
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
                    throw new Error(t('audioTranscriptInvalid'));
                return { id: value?.segments[i]?.id ?? `sentence-${i + 1}`, start: Number(match[1]), end: Number(match[2]), text: match[3].trim() };
            });
            void run({ ...binding, action: 'save', revision: value?.revision ?? 0, requestId: request.current.id, segments });
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('audioTranscriptInvalid'));
        }
    }
    const rows = body.split('\n').filter(line => line.trim());
    function timing(index, field) {
        if (!player.current)
            return;
        const cells = rows[index].split('|');
        if (cells.length < 3)
            return;
        cells[field === 'start' ? 0 : 1] = String(Math.round(player.current.currentTime * 100) / 100);
        setBody(rows.map((row, i) => i === index ? cells.join(' | ') : row).join('\n'));
    }
    return _jsxs("div", { className: css.editor, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { if (open)
                    setOpen(false);
                else
                    void run({ ...binding, action: 'read' }); }, children: t(open ? 'audioCancel' : 'audioTranscript') }), open && _jsxs(_Fragment, { children: [_jsx("p", { children: t('audioGenerateHelp') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", disabled: busy || body !== saved, onClick: () => {
                                    const key = JSON.stringify(['generate', value?.revision ?? 0]);
                                    if (request.current?.key !== key)
                                        request.current = { key, id: crypto.randomUUID() };
                                    void run({ ...binding, action: 'generate', revision: value?.revision ?? 0, requestId: request.current.id });
                                }, children: t('audioGenerate') }), busy && _jsx(Button, { size: "sm", variant: "outline", onClick: () => controller.current?.abort(), children: t('audioAbort') })] }), src && _jsx("audio", { ref: player, controls: true, src: src, "aria-label": t('audioPreview'), onTimeUpdate: event => { if (boundary.current !== undefined && event.currentTarget.currentTime >= boundary.current) {
                            event.currentTarget.pause();
                            boundary.current = undefined;
                        } } }), src && rows.map((row, i) => _jsxs("div", { className: css.actions, children: [_jsx("span", { children: i + 1 }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => {
                                    const cells = row.split('|'), start = Number(cells[0]), end = Number(cells[1]);
                                    if (!player.current || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > recording.duration) {
                                        setError(t('audioTranscriptInvalid'));
                                        return;
                                    }
                                    player.current.currentTime = start;
                                    boundary.current = end;
                                    void player.current.play().catch(() => setError(t('audioPlaybackFailed')));
                                }, children: t('audioPreview') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => timing(i, 'start'), children: t('audioMarkStart') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => timing(i, 'end'), children: t('audioMarkEnd') }), value?.segments[i]?.note && _jsx("p", { children: value.segments[i].note })] }, i)), _jsxs("label", { children: [t('audioTranscriptFormat'), _jsx("textarea", { rows: 8, value: body, disabled: busy, maxLength: 100000, onChange: e => setBody(e.target.value) })] }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", disabled: busy || !body.trim() || (body === saved && value?.state !== 'reviewed'), onClick: () => save(false), children: t('audioTranscriptSave') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || !value || value.state !== 'draft' || body !== saved, onClick: () => save(true), children: t('audioTranscriptReview') })] }), value?.state === 'reviewed' && body === saved && _jsx("p", { role: "status", children: t('audioTranscriptReviewed') })] }), error && _jsx("p", { role: "alert", children: error })] });
}
//# sourceMappingURL=learning-transcript.js.map