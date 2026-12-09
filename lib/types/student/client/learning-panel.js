import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import { audioBelongsToLesson } from "../knowledge/audio-schema.js";
import { knowledgeAddress } from "./resource.js";
import { mistakeAddress } from "./mistakes-resource.js";
import css from './learning.module.css';
const choices = { passage: 'learningPassage', audio: 'learningAudio', mistake: 'learningMistake' };
/** Select verified material for an OpenMAIC tutoring turn in the current conversation. */
export function LearningPanel({ sessionId, visible, useResource, startTutoring, openKnowledge, t }) {
    const [mode, setMode] = useState(), [selected, setSelected] = useState('');
    const [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const lock = useRef(false);
    const request = useRef();
    const catalog = useResource(visible && mode && mode !== 'mistake' ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '');
    const mistakes = useResource(visible && mode === 'mistake' ? mistakeAddress(sessionId, refresh) : '');
    const options = [];
    if (mode === 'mistake') {
        for (const row of mistakes.value?.rows ?? []) {
            if (!row.value || !('stem' in row.value) || !row.value.confirmed)
                continue;
            options.push({ key: row.key, title: `${row.value.number} ${row.value.stem.slice(0, 100)}`.trim(), selection: { kind: 'mistake', mistakeId: row.value.id, revision: row.revision } });
        }
    }
    else if (catalog.value?.kind === 'catalog') {
        for (const { book, index, indexState, pages, audio } of catalog.value.books) {
            if (!index || indexState !== 'current' || book.enabled === false)
                continue;
            for (const lesson of index.lessons) {
                if (lesson.supplemental || !lesson.pageIds.every(id => pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent)))
                    continue;
                const selection = { bookId: book.id, lessonId: lesson.id, indexSha256: index.review.candidateSha256 };
                if (mode === 'passage')
                    options.push({ key: `${book.id}/${lesson.id}`, title: `${book.title} · ${lesson.title}`, selection: { kind: mode, ...selection } });
                if (mode === 'audio')
                    for (const recording of audio ?? []) {
                        if (audioBelongsToLesson(recording, lesson))
                            options.push({ key: recording.id, title: `${lesson.title} · ${recording.title}`, selection: { kind: mode, ...selection, audioId: recording.id, sha256: recording.sha256 } });
                    }
            }
        }
    }
    const resource = mode === 'mistake' ? mistakes : catalog;
    const choice = options.find(option => option.key === selected);
    async function start(selection) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        const key = JSON.stringify(selection);
        if (request.current?.key !== key)
            request.current = { key, id: crypto.randomUUID() };
        try {
            await startTutoring(sessionId, selection, request.current.id);
            request.current = undefined;
            setMode(undefined);
            setSelected('');
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('menuUnavailable'));
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    return _jsxs("section", { className: css.panel, "aria-label": t('learningTutoring'), children: [_jsx("div", { className: css.actions, children: ['passage', 'audio', 'mistake'].map(kind => _jsx(Button, { size: "sm", disabled: busy, "aria-pressed": mode === kind, variant: mode === kind ? 'primary' : 'outline', onClick: () => { setMode(kind); setSelected(''); setError(''); }, children: t(choices[kind]) }, kind)) }), mode && _jsxs("div", { className: css.card, children: [_jsxs("label", { children: [t('learningChoose'), _jsxs("select", { value: choice?.key ?? '', disabled: busy, onChange: event => { setSelected(event.target.value); setError(''); }, children: [_jsx("option", { value: "", children: t('learningChoose') }), options.map(option => _jsx("option", { value: option.key, children: option.title }, option.key))] })] }), choice && _jsx(Button, { size: "sm", disabled: busy, onClick: () => void start(choice.selection), children: t(busy ? 'learningStarting' : 'learningStart') }), !options.length && resource.status === 'live' && _jsx("p", { children: t('learningEmpty') }), (error || resource.failure) && _jsxs("p", { role: "alert", children: [error || resource.failure?.message, " ", _jsx(Button, { variant: "outline", size: "sm", onClick: () => { setError(''); setRefresh(value => value + 1); }, children: t('learningRefresh') })] }), _jsx(Button, { size: "sm", variant: "ghost", onClick: openKnowledge, children: t('contentChoose') })] })] });
}
//# sourceMappingURL=learning-panel.js.map