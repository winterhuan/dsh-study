import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Hands-free sequential dictation broadcaster for Chinese and English paper/online dictation sheets. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { chineseGradeDefaults } from "../chinese-wordbook/grade-band.js";
import { englishGradeDefaults } from "../vocabulary/grade-band.js";
import { useTextSpeaker } from "./english-speech.js";
import css from './exams.module.css';
import { setStudyAudio } from "./companion/companion-bus.js";
/**
 * Automatically read Chinese or English dictation prompts in sequence with configurable repeats and pause intervals.
 * Strictly hides target answers so learners can write independently on printed tianzi or four-line sheets.
 */
export function DictationPlayer({ questions, sessionId, synthesizeSpeech, learnerGrade, subject = 'chinese', t, }) {
    const isEnglish = subject === 'english';
    const playable = questions
        .map((question, number) => ({ question, number: number + 1, text: question.audioPrompt?.kind === 'tts' ? question.audioPrompt.text : undefined }))
        .filter((item) => Boolean(item.text));
    const defaults = isEnglish ? englishGradeDefaults(learnerGrade) : chineseGradeDefaults(learnerGrade);
    const [repeats, setRepeats] = useState(defaults.dictationRepeats);
    const [pauseSeconds, setPauseSeconds] = useState(defaults.dictationPauseSeconds);
    const [slow, setSlow] = useState(defaults.dictationSlowSpeed);
    const [index, setIndex] = useState(0);
    const [running, setRunning] = useState(false);
    const [repeatRound, setRepeatRound] = useState(1);
    const [countdown, setCountdown] = useState(0);
    const speaker = useTextSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined);
    const activeRef = useRef(false);
    const runIdRef = useRef(0);
    const timerRef = useRef(undefined);
    const timerResolveRef = useRef(undefined);
    useEffect(() => {
        setRepeats(defaults.dictationRepeats);
        setPauseSeconds(defaults.dictationPauseSeconds);
        setSlow(defaults.dictationSlowSpeed);
    }, [defaults.band]);
    function stopPlayback() {
        setStudyAudio(activeRef, false);
        activeRef.current = false;
        runIdRef.current += 1;
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = undefined;
        }
        const pendingResolve = timerResolveRef.current;
        timerResolveRef.current = undefined;
        pendingResolve?.();
        speaker.stop();
        setRunning(false);
        setCountdown(0);
    }
    useEffect(() => () => stopPlayback(), []);
    async function waitSeconds(seconds, runId) {
        for (let left = seconds; left > 0; left -= 1) {
            if (!activeRef.current || runIdRef.current !== runId)
                return false;
            setCountdown(left);
            await new Promise(resolve => {
                timerResolveRef.current = resolve;
                timerRef.current = setTimeout(() => {
                    timerRef.current = undefined;
                    if (timerResolveRef.current === resolve)
                        timerResolveRef.current = undefined;
                    resolve();
                }, 1000);
            });
        }
        setCountdown(0);
        return activeRef.current && runIdRef.current === runId;
    }
    async function runFrom(startIndex) {
        stopPlayback();
        if (!playable.length)
            return;
        const runId = ++runIdRef.current;
        activeRef.current = true;
        setStudyAudio(activeRef, true);
        setRunning(true);
        for (let i = startIndex; i < playable.length; i += 1) {
            if (!activeRef.current || runIdRef.current !== runId)
                break;
            setIndex(i);
            const item = playable[i];
            for (let rep = 1; rep <= repeats; rep += 1) {
                if (!activeRef.current || runIdRef.current !== runId)
                    break;
                setRepeatRound(rep);
                const spoken = isEnglish ? `Number ${item.number}. ${item.text}` : `第${item.number}题。${item.text}`;
                await speaker.speak(`dictation:${item.question.id}:${rep}:${runId}`, spoken, { slow, language: isEnglish ? 'en' : 'zh', waitForEnd: true });
                if (!activeRef.current || runIdRef.current !== runId)
                    break;
                if (rep < repeats) {
                    const ok = await waitSeconds(2, runId);
                    if (!ok)
                        break;
                }
            }
            if (!activeRef.current || runIdRef.current !== runId)
                break;
            if (i < playable.length - 1) {
                const ok = await waitSeconds(pauseSeconds, runId);
                if (!ok)
                    break;
            }
        }
        if (runIdRef.current === runId) {
            setStudyAudio(activeRef, false);
            activeRef.current = false;
            setRunning(false);
            setCountdown(0);
        }
    }
    if (!playable.length)
        return null;
    const current = playable[Math.min(index, playable.length - 1)];
    return _jsxs("section", { className: `${css.section} ${css.screenOnly}`, "aria-label": t('dictationPlayerTitle'), children: [_jsxs("div", { className: css.between, children: [_jsxs("div", { children: [_jsx("h3", { children: t('dictationPlayerTitle') }), _jsx("p", { className: css.note, children: t(isEnglish ? 'dictationPlayerEnglishHelp' : 'dictationPlayerHelp') })] }), _jsxs("span", { className: css.state, children: [t('dictationPlayerProgress')
                                .replace('{n}', String(current.number))
                                .replace('{total}', String(playable.length))
                                .replace('{rep}', String(repeatRound))
                                .replace('{maxRep}', String(repeats)), countdown > 0 ? ` · ${t('dictationPlayerPauseLeft').replace('{s}', String(countdown))}` : ''] })] }), _jsxs("div", { className: css.choice, children: [_jsxs("label", { style: { whiteSpace: 'nowrap' }, children: [t('dictationPlayerRepeats'), _jsx("select", { disabled: running, value: repeats, onChange: event => setRepeats(Number(event.target.value)), children: [1, 2, 3].map(n => _jsx("option", { value: n, children: t('dictationPlayerTimes').replace('{n}', String(n)) }, n)) })] }), _jsxs("label", { style: { whiteSpace: 'nowrap' }, children: [t('dictationPlayerPause'), _jsx("select", { disabled: running, value: pauseSeconds, onChange: event => setPauseSeconds(Number(event.target.value)), children: [5, 8, 10, 15].map(s => _jsxs("option", { value: s, children: [s, "s"] }, s)) })] }), _jsxs("label", { style: { whiteSpace: 'nowrap' }, children: [_jsx("input", { type: "checkbox", disabled: running, checked: slow, onChange: event => setSlow(event.target.checked) }), t('listeningSlow')] })] }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "primary", onClick: () => { if (running)
                            stopPlayback();
                        else
                            void runFrom(index); }, children: t(running ? 'dictationPlayerStop' : 'dictationPlayerStart') }), _jsx(Button, { size: "sm", variant: "outline", disabled: index <= 0, onClick: () => { const next = Math.max(0, index - 1); setIndex(next); if (running)
                            void runFrom(next); }, children: t('dictationPlayerPrev') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => void runFrom(index), children: t('dictationPlayerRepeat') }), _jsx(Button, { size: "sm", variant: "outline", disabled: index >= playable.length - 1, onClick: () => { const next = Math.min(playable.length - 1, index + 1); setIndex(next); if (running)
                            void runFrom(next); }, children: t('dictationPlayerNext') })] }), speaker.error && _jsx("p", { className: css.error, role: "alert", children: speaker.error })] });
}
//# sourceMappingURL=dictation-player.js.map