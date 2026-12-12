import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
/** Demonstration playback never submits learner evidence. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { knowledgeAddress } from "./resource.js";
import css from './exams.module.css';
import { useEnglishSpeaker } from "./english-speech.js";
export function ExamQuestionAudio({ audio, sessionId, useResource, t }) {
    const [opened, setOpened] = useState(false), [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false), [rate, setRate] = useState(1);
    const player = useRef(null), timer = useRef(undefined);
    const resource = useResource(opened ? knowledgeAddress(sessionId, { kind: 'audio', bookId: audio.bookId, audioId: audio.audioId, sha256: audio.sha256 }, 0) : '');
    const src = resource.value?.kind === 'audio' ? 'data:' + resource.value.mediaType + ';base64,' + resource.value.data : undefined;
    const start = audio.segmentStart ?? 0, end = audio.segmentEnd;
    function clearTimer() { clearTimeout(timer.current); timer.current = undefined; }
    function scheduleStop(element) {
        clearTimer();
        if (element.paused || end === undefined)
            return;
        timer.current = setTimeout(() => { element.pause(); element.currentTime = start; setPlaying(false); }, Math.max(0, (end - element.currentTime) / element.playbackRate * 1000));
    }
    useEffect(() => {
        const element = player.current;
        return () => { clearTimer(); if (element) {
            element.pause();
            element.removeAttribute('src');
            element.load();
        } };
    }, [src, audio.audioId, audio.sha256, start, end]);
    async function play(restart = false) {
        if (!opened) {
            setOpened(true);
            return;
        }
        const element = player.current;
        if (!element || !src)
            return;
        setFailed(false);
        if (restart || element.currentTime < start || end !== undefined && element.currentTime >= end)
            element.currentTime = start;
        element.playbackRate = rate;
        try {
            await element.play();
            setPlaying(true);
            scheduleStop(element);
        }
        catch {
            setFailed(true);
            setPlaying(false);
        }
    }
    return _jsxs("section", { className: css.stack, "aria-label": t('listeningMaterial') + ': ' + audio.title, children: [_jsxs("small", { children: [t('listeningMaterial'), ": ", audio.title] }), _jsx("audio", { ref: player, src: src, preload: "metadata", "aria-label": audio.title, onLoadedMetadata: event => { const element = event.currentTarget; if (start >= element.duration || end !== undefined && end > element.duration) {
                    setFailed(true);
                    return;
                } ; element.currentTime = start; void play(); }, onPlay: event => { setPlaying(true); scheduleStop(event.currentTarget); }, onPause: () => { clearTimer(); setPlaying(false); }, onEnded: () => { clearTimer(); setPlaying(false); }, onError: () => { clearTimer(); setFailed(true); setPlaying(false); }, onTimeUpdate: event => { const element = event.currentTarget; if (end !== undefined && element.currentTime >= end) {
                    element.pause();
                    element.currentTime = start;
                    setPlaying(false);
                    clearTimer();
                } } }, String(src) + ':' + start + ':' + end), _jsxs("div", { className: css.actions, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: opened && !src, onClick: () => { if (playing)
                            player.current?.pause();
                        else
                            void play(); }, children: t(playing ? 'listeningPause' : 'listeningPlay') }), _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: !src, onClick: () => void play(true), children: t('listeningReplay') }), _jsxs("label", { children: [t('listeningSpeed'), _jsxs("select", { value: rate, onChange: event => { const speed = Number(event.target.value); setRate(speed); if (player.current) {
                                    player.current.playbackRate = speed;
                                    scheduleStop(player.current);
                                } }, children: [_jsx("option", { value: 0.75, children: "0.75\u00D7" }), _jsx("option", { value: 1, children: "1.0\u00D7" })] })] })] }), (failed || opened && resource.status === 'failed') && _jsx("p", { role: "alert", children: t('listeningLoadFailed') })] });
}
/** Hidden prompt text never enters rendered student labels or markup. */
export function ExamListeningPrompt({ question, bookId, sessionId, useResource, synthesizeSpeech, parent = false, t }) {
    const prompt = question.audioPrompt;
    const speech = useEnglishSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined);
    if (!prompt)
        return question.audio ? _jsx(ExamQuestionAudio, { audio: question.audio, sessionId: sessionId, useResource: useResource, t: t }) : null;
    return _jsxs("section", { className: css.stack, "aria-label": t('listeningMaterial'), children: [prompt.kind === 'tts' && _jsxs("div", { className: css.actions, children: [[false, true].map(slow => _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => void speech.speak(question.id + slow, prompt.text ?? '', { slow }), children: t(slow ? 'listeningSlow' : 'listeningPlay') }, String(slow))), speech.error && _jsx("p", { role: "alert", children: t('listeningLoadFailed') })] }), prompt.kind === 'recording' && prompt.audioId && prompt.sha256 && _jsx(ExamQuestionAudio, { audio: { bookId, audioId: prompt.audioId, sha256: prompt.sha256, title: t('listeningMaterial'), segmentStart: prompt.startSeconds, segmentEnd: prompt.endSeconds }, sessionId: sessionId, useResource: useResource, t: t }, JSON.stringify(prompt)), (parent || prompt.showText) && prompt.text && _jsx("p", { children: prompt.text })] });
}
//# sourceMappingURL=exams-audio.js.map