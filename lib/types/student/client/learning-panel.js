import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** The existing right sidebar selects short activities and links back to their conversation evidence. */
import { useRef, useState } from 'react';
import { z } from 'zod';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import { selectionSchema } from "../learning/activity-schema.js";
import { knowledgeAddress, studentResourceAddress } from "./resource.js";
import { mistakeAddress } from "./mistakes-resource.js";
import { audioBelongsToLesson } from "../knowledge/audio-schema.js";
import css from './learning.module.css';
const overviewSchema = z.object({ owner: z.object({ learnerId: z.string(), termId: z.string() }), activities: z.array(z.object({ id: z.string(), title: z.string(), sessionId: z.string(), state: z.enum(['active', 'paused', 'ended']), revision: z.number(), updatedAt: z.number() })), recommendations: z.array(z.object({ id: z.string(), activityId: z.string(), sessionId: z.string(), title: z.string(), reason: z.enum(['error', 'hint', 'listening']), questionId: z.string().optional(), attemptId: z.string().optional(), segmentId: z.string().optional(), source: z.enum(['parent', 'teacher', 'self']), at: z.number() })) });
export function LearningPanel({ sessionId, visible, useResource, api, t }) {
    const [refresh, setRefresh] = useState(0), [mode, setMode] = useState(), [selected, setSelected] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const lock = useRef(false), request = useRef();
    const resource = useResource(visible ? studentResourceAddress(sessionId, { kind: 'learning-overview' }) + `&refresh=${refresh}` : '');
    const raw = resource.value?.data;
    const data = raw && typeof raw === 'object' && 'activities' in raw && 'recommendations' in raw ? overviewSchema.parse(raw) : undefined;
    const catalog = useResource(visible && mode && mode !== 'mistake' ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '');
    const mistakes = useResource(visible && mode === 'mistake' ? mistakeAddress(sessionId, refresh) : '');
    const options = [];
    if (catalog.value?.kind === 'catalog')
        for (const book of catalog.value.books)
            if (book.index && book.indexState === 'current' && book.book.enabled !== false)
                for (const lesson of book.index.lessons) {
                    if (lesson.supplemental || !lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent)))
                        continue;
                    const selection = { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 };
                    if (mode === 'passage')
                        options.push({ title: `${book.book.title} · ${lesson.title}`, selection: { kind: 'passage', ...selection } });
                    if (mode === 'audio')
                        for (const audio of book.audio ?? [])
                            if (audioBelongsToLesson(audio, lesson))
                                options.push({ title: `${lesson.title} · ${audio.title}`, selection: { kind: 'audio', ...selection, audioId: audio.id, sha256: audio.sha256 } });
                }
    for (const row of mistakes.value?.rows ?? [])
        if (row.key.startsWith('question/') && row.value && 'stem' in row.value && row.value.confirmed)
            options.push({ title: `${row.value.number} ${row.value.stem.slice(0, 100)}`, selection: { kind: 'mistake', mistakeId: row.value.id, revision: row.revision } });
    async function run(key, task) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        if (request.current?.key !== key)
            request.current = { key, id: crypto.randomUUID() };
        try {
            await task(request.current.id);
            request.current = undefined;
            setRefresh(v => v + 1);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('menuUnavailable'));
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    const latest = data?.activities.find(a => a.state !== 'ended');
    return _jsxs("section", { className: css.panel, "aria-label": t('learningContinue'), children: [latest && _jsxs("div", { className: css.card, children: [_jsx("h3", { children: latest.title }), _jsx(Button, { disabled: busy, onClick: () => void run(`resume:${latest.id}`, async (requestId) => {
                            await api.command(latest.sessionId, { action: 'resume', id: latest.id, requestId, revision: latest.revision });
                            await api.open(latest.sessionId, latest.id);
                        }), children: t('learningContinue') })] }), _jsx("div", { className: css.actions, children: ['passage', 'audio', 'mistake'].map(kind => _jsx(Button, { size: "sm", variant: mode === kind ? 'primary' : 'outline', onClick: () => { setMode(kind); setSelected(''); setError(''); }, children: t(kind === 'passage' ? 'learningPassage' : kind === 'audio' ? 'learningAudio' : 'learningMistake') }, kind)) }), mode && _jsxs("div", { className: css.card, children: [_jsx("p", { children: t('learningChooseHelp') }), _jsxs("label", { children: [t('learningChoose'), _jsxs("select", { value: selected, disabled: busy, onChange: e => setSelected(e.target.value), children: [_jsx("option", { value: "", children: t('learningChoose') }), options.map(option => _jsx("option", { value: JSON.stringify(option.selection), children: option.title }, JSON.stringify(option.selection)))] })] }), selected && _jsxs(_Fragment, { children: [_jsx("p", { children: options.find(o => JSON.stringify(o.selection) === selected)?.title }), _jsx("p", { className: css.muted, children: t('learningGoal') }), _jsx(Button, { disabled: busy, onClick: () => void run(selected, async (requestId) => { await api.start(sessionId, selectionSchema.parse(JSON.parse(selected)), requestId); setMode(undefined); }), children: t('learningStart') })] }), !options.length && (catalog.status === 'live' || mistakes.status === 'live') && _jsx("p", { children: t('learningEmpty') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: api.openKnowledge, children: t('contentChoose') })] }), (error || resource.failure || catalog.failure || mistakes.failure) && _jsxs("p", { role: "alert", children: [error || resource.failure?.message || catalog.failure?.message || mistakes.failure?.message, _jsx(Button, { variant: "outline", size: "sm", onClick: () => setRefresh(v => v + 1), children: t('learningRefresh') })] }), !!data?.recommendations.length && _jsxs(_Fragment, { children: [_jsx("h3", { children: t('learningRecommendation') }), data.recommendations.map(rec => _jsxs("div", { className: css.card, children: [_jsx("p", { children: rec.title }), _jsx("p", { children: t(rec.reason === 'hint' ? 'learningReasonHint' : rec.reason === 'error' ? 'learningReasonError' : 'learningReasonListening') }), _jsx("p", { className: css.muted, children: t(rec.source === 'parent' ? 'learningParent' : rec.source === 'teacher' ? 'learningTeacher' : 'learningSource') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", disabled: busy, onClick: () => void run(rec.id, async (requestId) => { const value = await api.command(sessionId, { action: 'recommendation', requestId, evidenceId: rec.id }); if ('activity' in value)
                                            await api.open(sessionId, value.activity.id); }), children: t('learningPractice') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => void run(`evidence:${rec.id}`, () => api.open(rec.sessionId, rec.activityId, rec.attemptId)), children: t('learningEvidence') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void run(`dismiss:${rec.id}`, requestId => api.command(sessionId, { action: 'dismiss', requestId, evidenceId: rec.id })), children: t('learningDismiss') })] })] }, rec.id))] }), !!data?.activities.length && _jsxs("details", { children: [_jsx("summary", { children: t('learningHistory') }), _jsx("div", { className: css.history, children: data.activities.slice(0, 10).map(a => _jsxs(Button, { size: "sm", variant: "ghost", onClick: () => void run(`history:${a.id}`, () => api.open(a.sessionId, a.id)), children: [a.title, " \u00B7 ", t(a.state === 'ended' ? 'learningEnded' : a.state === 'paused' ? 'learningPaused' : 'learningActive')] }, a.id)) })] })] });
}
//# sourceMappingURL=learning-panel.js.map