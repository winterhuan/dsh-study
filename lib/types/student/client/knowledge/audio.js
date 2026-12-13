import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { TranscriptEditor } from "../learning-transcript.js";
/** Lesson recordings load only on request and share the library's authorized resource lifecycle. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { audioBelongsToLesson, MAX_AUDIO_BYTES } from "../../knowledge/audio-schema.js";
import { knowledgeAddress } from "../resource.js";
import css from './library.module.css';
function Recording({ recording, summary, managing, focused, ...props }) {
    const { t, sessionId, actions, lesson } = props;
    const [opened, setOpened] = useState(!!focused), [attempt, setAttempt] = useState(0), [removing, setRemoving] = useState(false), [confirmRemove, setConfirmRemove] = useState(false);
    useEffect(() => { if (focused)
        setOpened(true); }, [focused]);
    const player = useRef(null);
    const startRequest = useRef(undefined), starting = useRef(false);
    const [pending, setPending] = useState(false);
    const [startError, setStartError] = useState('');
    const [transcript, setTranscript] = useState(null);
    const [segmentId, setSegmentId] = useState(''), [loop, setLoop] = useState(false), [hideText, setHideText] = useState(false);
    const resource = props.useResource(opened ? knowledgeAddress(sessionId, { kind: 'audio', bookId: recording.bookId, audioId: recording.id, sha256: recording.sha256 }, props.refresh + attempt) : '');
    const src = resource.value?.kind === 'audio' ? `data:${resource.value.mediaType};base64,${resource.value.data}` : undefined;
    const current = audioBelongsToLesson(recording, lesson);
    const readTranscript = actions?.transcript;
    useEffect(() => {
        if (!opened || !readTranscript || focused)
            return;
        const request = new AbortController();
        void readTranscript(sessionId, { action: 'read', bookId: recording.bookId, audioId: recording.id, sha256: recording.sha256 }, request.signal)
            .then(value => { if (!request.signal.aborted)
            setTranscript(previous => previous && previous.revision > (value?.revision ?? 0) ? previous : value); })
            .catch(() => { });
        return () => request.abort();
    }, [opened, readTranscript, sessionId, recording.bookId, recording.id, recording.sha256, focused]);
    const segments = transcript?.state === 'reviewed' ? transcript.segments : [];
    const selected = segments.find(segment => segment.id === segmentId);
    const summaryLabel = !summary || summary.state === 'none' ? t('audioTranscriptMissing') : summary.state === 'draft' ? t('audioTranscriptDraft') : summary.state === 'stale' ? t('audioTranscriptStale') : t('audioTranscriptReady').replace('{n}', String(summary.segments));
    return _jsxs("div", { className: css.audioItem, children: [_jsxs("div", { className: css.audioControls, children: [_jsx("strong", { children: recording.title }), _jsx("small", { className: css.note, children: summaryLabel }), _jsxs("span", { className: css.note, children: [Math.floor(recording.duration / 60), ":", String(Math.floor(recording.duration % 60)).padStart(2, '0')] }), actions && managing && (confirmRemove ? _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: "outline", disabled: removing, onClick: () => {
                                    setRemoving(true);
                                    void actions.remove(sessionId, recording.bookId, recording.id).then(() => { actions.notify(t('audioRemoved'), true); props.retry(); }).catch(error => actions.notify(error instanceof Error ? error.message : t('audioFailed'), false)).finally(() => { setRemoving(false); setConfirmRemove(false); });
                                }, children: t('audioRemoveConfirm') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: removing, onClick: () => setConfirmRemove(false), children: t('audioRemoveCancel') })] })
                        : _jsx(Button, { size: "sm", variant: "ghost", disabled: removing, onClick: () => setConfirmRemove(true), children: t('audioRemove') }))] }), recording.description && _jsx("p", { className: css.audioDescription, children: recording.description }), !current && _jsx("p", { className: css.notice, children: t('audioStale') }), _jsxs("div", { className: css.audioControls, children: [actions?.start && current && _jsx(Button, { size: "sm", variant: "outline", disabled: pending, onClick: () => {
                            if (starting.current)
                                return;
                            starting.current = true;
                            startRequest.current ??= crypto.randomUUID();
                            setStartError('');
                            setPending(true);
                            void actions.start(sessionId, { kind: 'audio', bookId: recording.bookId, lessonId: lesson.id, indexSha256: props.book.index.review.candidateSha256, audioId: recording.id, sha256: recording.sha256 }, startRequest.current).then(() => { startRequest.current = undefined; }).catch(error => setStartError(error instanceof Error ? error.message : t('audioFailed'))).finally(() => { starting.current = false; setPending(false); });
                        }, children: t('audioStart') }), !opened && _jsx(Button, { size: "sm", variant: "outline", onClick: () => setOpened(true), children: t('audioListen') })] }), startError && _jsx("p", { role: "alert", children: startError }), opened && _jsxs(_Fragment, { children: [src && _jsxs(_Fragment, { children: [_jsx("audio", { ref: player, controls: true, preload: "metadata", src: src, loop: loop && !selected, "aria-label": recording.title, onError: () => actions?.notify(t('audioPlaybackFailed'), false), onTimeUpdate: event => {
                                    const audio = event.currentTarget;
                                    if (!selected || audio.currentTime < selected.end)
                                        return;
                                    if (!loop)
                                        audio.pause();
                                    audio.currentTime = selected.start;
                                } }), _jsxs("div", { className: css.audioControls, children: [_jsxs("label", { children: [t('audioSpeed'), _jsx("select", { defaultValue: "1", onChange: event => { if (player.current)
                                                    player.current.playbackRate = Number(event.target.value); }, children: [0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => _jsxs("option", { value: rate, children: [rate, "\u00D7"] }, rate)) })] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: loop, onChange: event => setLoop(event.target.checked) }), t('audioLoop')] })] }), !!segments.length && _jsxs("div", { className: css.audioControls, children: [_jsxs("label", { children: [t('audioSentence'), _jsxs("select", { value: selected?.id ?? '', onChange: event => {
                                                    const segment = segments.find(item => item.id === event.target.value);
                                                    setSegmentId(segment?.id ?? '');
                                                    if (!player.current)
                                                        return;
                                                    player.current.pause();
                                                    player.current.currentTime = segment?.start ?? 0;
                                                }, children: [_jsx("option", { value: "", children: t('audioWhole') }), segments.map((segment, index) => _jsx("option", { value: segment.id, children: hideText ? `${index + 1} · ${segment.start}–${segment.end}s` : segment.text }, segment.id))] })] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: hideText, onChange: event => setHideText(event.target.checked) }), t('audioHideText')] })] })] }), resource.status === 'failed' ? _jsxs("p", { role: "alert", children: [resource.failure?.message ?? t('audioFailed'), " ", _jsx(Button, { size: "sm", variant: "outline", onClick: () => setAttempt(value => value + 1), children: t('retry') })] }) : !src && _jsx("div", { className: css.loading, "aria-label": t('audioLoading'), "aria-busy": "true", children: _jsx("span", { className: css.spinner }) })] }), opened && managing && readTranscript && _jsx(TranscriptEditor, { src: src, recording: recording, sessionId: sessionId, transcript: readTranscript, onChange: value => { setTranscript(value); setSegmentId(''); }, t: t, defaultOpen: focused, focusSequence: props.focusSequence })] });
}
/** Display recordings beside their lesson; importing does not create a course or assessment. */
export function LessonAudioPanel(props) {
    const { book, lesson, t, actions, sessionId, focusAudioId } = props;
    const recordings = book.audio?.filter(item => item.lessonId === lesson.id) ?? [];
    const hasFocus = !!focusAudioId && recordings.some(item => item.id === focusAudioId);
    const [managing, setManaging] = useState(hasFocus);
    useEffect(() => { if (hasFocus)
        setManaging(true); }, [hasFocus, focusAudioId, props.focusSequence]);
    const [editing, setEditing] = useState(false), [file, setFile] = useState(undefined), [title, setTitle] = useState(''), [description, setDescription] = useState(''), [pending, setPending] = useState(false), [error, setError] = useState('');
    async function upload() {
        if (!actions || !file || !book.index || pending)
            return;
        if (file.size > MAX_AUDIO_BYTES || !file.size) {
            setError(t('audioSize'));
            return;
        }
        setPending(true);
        setError('');
        try {
            const data = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result.split(',')[1]) : reject(new Error(t('audioFailed')));
                reader.onerror = () => reject(new Error(t('audioFailed')));
                reader.readAsDataURL(file);
            });
            await actions.upload(sessionId, { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256, filename: file.name, title: title.trim(), description: description.trim(), data });
            actions.notify(t('audioSaved'), true);
            setEditing(false);
            setFile(undefined);
            setTitle('');
            setDescription('');
            props.retry();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('audioFailed'));
        }
        finally {
            setPending(false);
        }
    }
    return _jsxs("section", { className: css.audioPanel, "aria-label": t('audioTitle'), children: [_jsxs("div", { className: css.audioControls, children: [_jsx("h3", { children: t('audioTitle') }), actions && _jsx(Button, { size: "sm", variant: "ghost", "aria-pressed": managing, onClick: () => { setManaging(value => { const next = !value; if (!next)
                            setEditing(false); return next; }); }, disabled: pending, children: t(managing ? 'audioManageDone' : 'audioManage') }), actions && managing && _jsx(Button, { size: "sm", variant: "outline", onClick: () => setEditing(value => !value), disabled: pending, children: t(editing ? 'audioCancel' : 'audioAdd') })] }), _jsx("p", { className: css.note, children: t('audioHelp') }), recordings.map(recording => _jsx(Recording, { ...props, recording: recording, summary: book.transcripts?.[recording.id], managing: managing, focused: focusAudioId === recording.id }, recording.id)), managing && editing && _jsxs("form", { className: css.audioForm, onSubmit: event => { event.preventDefault(); void upload(); }, children: [_jsxs("label", { children: [t('audioFile'), _jsx("input", { type: "file", accept: ".m4a,.mp3,.wav", disabled: pending, onChange: event => { const selected = event.target.files?.[0]; setFile(selected); setTitle(selected?.name.replace(/\.[^.]+$/u, '') ?? ''); setError(''); } })] }), _jsxs("label", { children: [t('audioName'), _jsx("input", { maxLength: 160, required: true, value: title, disabled: pending, onChange: event => setTitle(event.target.value) })] }), _jsxs("label", { children: [t('audioDescription'), _jsx("textarea", { maxLength: 4000, value: description, disabled: pending, onChange: event => setDescription(event.target.value) })] }), _jsx(Button, { type: "submit", size: "sm", disabled: pending || !file || !title.trim(), children: t(pending ? 'audioSaving' : 'audioSave') }), error && _jsx("p", { role: "alert", children: error })] })] });
}
//# sourceMappingURL=audio.js.map