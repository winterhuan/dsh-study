import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Sentence playback uses the reviewed version retained by the activity and never resumes automatically. */
import { useCallback, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import { learningAssetAddress } from "./learning-asset.js";
import css from './learning.module.css';
export function LearningAudio({ activity, checkpoint, sessionId, useResource, change, event, t }) {
    const [opened, setOpened] = useState(false), [error, setError] = useState(''), [current, setCurrent] = useState();
    const recording = activity.source.audio, transcript = activity.source.transcript;
    const player = useRef(null), lastSaved = useRef(0), played = useRef(false);
    const bindPlayer = useCallback((node) => { player.current?.pause(); player.current = node; }, []);
    const resource = useResource(opened ? learningAssetAddress(sessionId, activity.id, recording.sha256) : '');
    const segments = transcript?.state === 'reviewed' ? transcript.segments : [], selected = segments.find(s => s.id === checkpoint.segmentId);
    const paused = activity.state !== 'active';
    function remember() { const audio = player.current; if (audio) {
        lastSaved.current = performance.now();
        change({ ...checkpoint, audioPosition: Math.min(audio.currentTime, recording.duration) });
    } }
    function select(id) {
        const segment = segments.find(s => s.id === id), position = segment?.start ?? 0;
        if (player.current) {
            player.current.pause();
            player.current.currentTime = position;
        }
        change({ ...checkpoint, segmentId: segment?.id, audioPosition: position });
        setCurrent(segment?.id);
    }
    return _jsxs("section", { className: css.panel, "aria-label": t('learningSentence'), children: [_jsx("h3", { children: recording.title }), !opened ? _jsx(Button, { variant: "outline", onClick: () => setOpened(true), children: t('learningPlay') }) : resource.value ? _jsx("audio", { controls: true, preload: "metadata", "aria-label": recording.title, ref: bindPlayer, src: `data:${resource.value.mediaType};base64,${resource.value.data}`, onLoadedMetadata: event => { event.currentTarget.currentTime = Math.min(checkpoint.audioPosition, recording.duration); event.currentTarget.playbackRate = checkpoint.speed; }, onPlay: ev => { if (paused) {
                    ev.currentTarget.pause();
                    return;
                } ; if (!played.current) {
                    played.current = true;
                    event('played');
                } }, onPause: remember, onSeeked: remember, onError: () => setError(t('learningAudioFailed')), onTimeUpdate: ev => {
                    const audio = ev.currentTarget;
                    setCurrent(segments.find(s => audio.currentTime >= s.start && audio.currentTime < s.end)?.id);
                    if (paused) {
                        audio.pause();
                        return;
                    }
                    if (selected && audio.currentTime >= selected.end) {
                        if (checkpoint.loop)
                            audio.currentTime = selected.start;
                        else {
                            audio.pause();
                            audio.currentTime = selected.start;
                        }
                    }
                    if (performance.now() - lastSaved.current >= 4000)
                        remember();
                }, onEnded: () => { if (checkpoint.loop && !selected && !paused && player.current) {
                    player.current.currentTime = 0;
                    void player.current.play().catch(() => setError(t('learningAudioFailed')));
                } } }) : _jsx("div", { className: css.loading, "aria-busy": "true", children: _jsx("span", {}) }), (error || resource.failure) && _jsx("p", { role: "alert", children: error || resource.failure?.message }), _jsxs("div", { className: css.actions, children: [_jsxs("label", { children: [t('learningSpeed'), " ", _jsx("select", { value: checkpoint.speed, disabled: paused, onChange: ev => { const speed = Number(ev.target.value); if (player.current)
                                    player.current.playbackRate = speed; change({ ...checkpoint, speed }); }, children: [0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => _jsxs("option", { value: rate, children: [rate, "\u00D7"] }, rate)) })] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: paused, checked: checkpoint.loop, onChange: e => change({ ...checkpoint, loop: e.target.checked }) }), t('learningLoop')] }), !!segments.length && _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: checkpoint.hideText, onChange: e => change({ ...checkpoint, hideText: e.target.checked }) }), t('learningHide')] })] }), segments.length ? _jsxs(_Fragment, { children: [_jsxs("div", { className: css.sentences, children: [_jsx(Button, { variant: "ghost", onClick: () => select(''), disabled: paused, children: t('learningWhole') }), segments.map((s, i) => _jsx(Button, { variant: checkpoint.segmentId === s.id ? 'outline' : 'ghost', className: current === s.id ? css.current : undefined, disabled: paused, onClick: () => select(s.id), children: checkpoint.hideText ? `${i + 1} · ${s.start.toFixed(1)}–${s.end.toFixed(1)}` : s.text }, s.id))] }), selected && _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", disabled: paused, onClick: () => event('not-heard', selected.id), children: t('learningNotHeard') }), _jsx(Button, { size: "sm", variant: "outline", disabled: paused, onClick: () => event('heard', selected.id), children: t('learningHeard') })] })] }) : _jsx("p", { className: css.muted, children: t(transcript?.state === 'draft' ? 'learningTranscriptDraft' : transcript?.state === 'stale' ? 'learningTranscriptStale' : 'learningTranscriptMissing') }), _jsxs("div", { children: [_jsx(Button, { size: "sm", variant: "outline", disabled: paused, onClick: () => event('read-aloud', selected?.id), children: t('learningReadAloud') }), _jsx("p", { className: css.muted, children: t('learningReadHelp') })] })] });
}
//# sourceMappingURL=learning-audio.js.map