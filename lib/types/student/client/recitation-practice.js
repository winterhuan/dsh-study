import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Text-backed Chinese reading, three-tier masked recitation and dictation self-review. */
import { useEffect, useRef, useState } from 'react';
import { useActiveExercise } from "./companion/active-exercise.js";
import { useRecordingPriority } from "./companion/audio-priority.js";
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { buildPassageRecitationSlots } from "../tutoring/recitation.js";
import { chineseGradeDefaults } from "../chinese-wordbook/grade-band.js";
import { englishGradeDefaults } from "../vocabulary/grade-band.js";
import { useTextSpeaker } from "./english-speech.js";
import { ReadingReview } from "./reading-review.js";
import { readRecording } from "./recording.js";
import { diffLearnerText } from "./text-diff.js";
import css from './learning.module.css';
const MAX_BYTES = 6 * 1024 * 1024;
const MASK_MODES = ['full', 'keywords', 'clue', 'blind'];
const MASK_KEYS = { full: 'reciteMaskFull', keywords: 'reciteMaskKeywords', clue: 'reciteMaskClue', blind: 'reciteMaskBlind' };
function formatClock(seconds) {
    const clamped = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}
/**
 * Practice confirmed Chinese or English passages without requiring uploaded audio.
 * Supports four deterministic mask levels, optional host TTS read-aloud, local speech self-review and dictation diffing.
 */
export function RecitationPractice({ sessionId, title, subject = 'chinese', segments, requestId, contentSha256, learnerGrade, resumeIndex, resumeCompleted, resumeMaskMode, onResume, submit, checkReading, synthesize, onRecordingChange, onSubmitted, t, }) {
    const isEnglish = subject === 'english';
    const gradeDefaults = isEnglish ? englishGradeDefaults(learnerGrade) : chineseGradeDefaults(learnerGrade);
    const speech = useTextSpeaker(synthesize);
    const [scope, setScope] = useState(segments.length > 1 && resumeIndex === undefined ? gradeDefaults.defaultRecitationScope : 'sentence');
    const [index, setIndex] = useState(resumeIndex !== undefined ? Math.min(Math.max(0, resumeIndex), Math.max(0, segments.length - 1)) : 0);
    const [maskMode, setMaskMode] = useState(resumeMaskMode ?? (learnerGrade ? gradeDefaults.defaultRecitationMask : 'full'));
    const [peeked, setPeeked] = useState([]);
    const [ignorePunctuation, setIgnorePunctuation] = useState(true);
    const interacted = useRef(false);
    const hydratedResume = useRef(resumeIndex !== undefined || resumeMaskMode !== undefined || !!resumeCompleted?.length);
    useEffect(() => {
        if (!learnerGrade || resumeMaskMode || resumeIndex !== undefined || interacted.current)
            return;
        setScope(segments.length > 1 ? gradeDefaults.defaultRecitationScope : 'sentence');
        setMaskMode(gradeDefaults.defaultRecitationMask);
    }, [gradeDefaults.band]);
    const [completed, setCompleted] = useState(() => segments.filter(item => resumeCompleted?.includes(item.id)).map(item => item.id));
    useEffect(() => {
        if (interacted.current || hydratedResume.current)
            return;
        if (resumeIndex === undefined && resumeMaskMode === undefined && !resumeCompleted?.length)
            return;
        hydratedResume.current = true;
        if (resumeIndex !== undefined) {
            setScope('sentence');
            setIndex(Math.min(Math.max(0, resumeIndex), Math.max(0, segments.length - 1)));
        }
        if (resumeMaskMode !== undefined)
            setMaskMode(resumeMaskMode);
        if (resumeCompleted?.length)
            setCompleted(segments.filter(item => resumeCompleted.includes(item.id)).map(item => item.id));
    }, [resumeIndex, resumeMaskMode, resumeCompleted]);
    function remember(position, mode, ids) {
        onResume?.({ index: position, maskMode: mode, total: segments.length, completed: ids, completedCount: ids.includes('__whole__') ? segments.length : ids.length });
    }
    const [answer, setAnswer] = useState('');
    const [recording, setRecording] = useState(undefined);
    const [previous, setPrevious] = useState(undefined);
    const [recordingVersion, setRecordingVersion] = useState(0);
    const [review, setReview] = useState(undefined);
    const [checking, setChecking] = useState(false);
    const [autoCheck, setAutoCheck] = useState(false);
    const [recordingNow, setRecordingNow] = useState(false);
    const [recordingSeconds, setRecordingSeconds] = useState(0);
    const [asking, setAsking] = useState(false);
    const [pending, setPending] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    const [pendingNext, setPendingNext] = useState(undefined);
    const recorder = useRef(undefined);
    const stream = useRef(undefined);
    const alive = useRef(true);
    const busy = useRef(false);
    const acquiring = useRef(false);
    const timer = useRef(undefined);
    const request = useRef(undefined);
    const segment = segments[index];
    const reference = scope === 'whole' ? segments.map(item => item.text).join('\n') : (segment?.text ?? '');
    const slots = buildPassageRecitationSlots(reference, maskMode, subject);
    function replaceRecording(value) {
        speech.stop();
        setChecking(false);
        setPrevious(value ? recording : undefined);
        setRecording(value);
        setReview(undefined);
        setRecordingVersion(version => version + 1);
    }
    function applySentence(next) {
        interacted.current = true;
        setPendingNext(undefined);
        speech.stop();
        setIndex(next);
        remember(next, maskMode, completed);
        setAnswer('');
        setPeeked([]);
        replaceRecording(undefined);
        setSent(false);
        request.current = undefined;
    }
    function chooseSentence(next) {
        if ((!!answer.trim() || !!recording) && !sent) {
            setPendingNext(next);
            return;
        }
        applySentence(next);
    }
    useEffect(() => {
        onRecordingChange?.(recordingNow);
        if (!recordingNow) {
            setRecordingSeconds(0);
            return;
        }
        const startedAt = Date.now();
        setRecordingSeconds(0);
        const tick = window.setInterval(() => setRecordingSeconds(Math.min(120, Math.floor((Date.now() - startedAt) / 1000))), 1000);
        return () => { window.clearInterval(tick); onRecordingChange?.(false); };
    }, [recordingNow]);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            clearTimeout(timer.current);
            if (recorder.current?.state === 'recording')
                recorder.current.stop();
            stream.current?.getTracks().forEach(track => track.stop());
            speech.stop();
        };
    }, []);
    async function record() {
        speech.stop();
        if (acquiring.current || busy.current)
            return;
        if (recorder.current?.state === 'recording') {
            recorder.current.stop();
            return;
        }
        acquiring.current = true;
        setAsking(true);
        setError('');
        try {
            if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
                throw new Error('microphone');
            const input = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!alive.current) {
                input.getTracks().forEach(track => track.stop());
                return;
            }
            stream.current = input;
            const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type));
            const capture = new MediaRecorder(input, mimeType ? { mimeType } : undefined);
            recorder.current = capture;
            const chunks = [];
            let bytes = 0;
            capture.ondataavailable = event => {
                bytes += event.data.size;
                if (bytes <= MAX_BYTES)
                    chunks.push(event.data);
                else if (capture.state === 'recording')
                    capture.stop();
            };
            capture.onerror = () => { input.getTracks().forEach(track => track.stop()); if (alive.current) {
                setRecordingNow(false);
                setError(t('listeningMicFailed'));
            } };
            capture.onstop = () => {
                clearTimeout(timer.current);
                input.getTracks().forEach(track => track.stop());
                if (!alive.current)
                    return;
                setRecordingNow(false);
                if (bytes > MAX_BYTES) {
                    setError(t('listeningFileFailed'));
                    return;
                }
                void readRecording(new Blob(chunks, { type: capture.mimeType }))
                    .then(value => { if (alive.current) {
                    replaceRecording(value);
                    setSent(false);
                } })
                    .catch(() => { if (alive.current)
                    setError(t('listeningFileFailed')); });
            };
            capture.start(1000);
            setRecordingNow(true);
            setSent(false);
            timer.current = setTimeout(() => { if (capture.state === 'recording')
                capture.stop(); }, 120000);
        }
        catch {
            stream.current?.getTracks().forEach(track => track.stop());
            if (alive.current)
                setError(t('listeningMicFailed'));
        }
        finally {
            acquiring.current = false;
            if (alive.current)
                setAsking(false);
        }
    }
    if (!segment)
        return null;
    const exercise = useActiveExercise(sessionId, !sent);
    useRecordingPriority(asking || recordingNow);
    const locked = checking || pending || asking || recordingNow;
    return _jsxs("section", { "data-study-practice": "", ...exercise, className: css.card, "aria-label": t('recitePractice'), children: [_jsxs("div", { className: css.listeningHeader, children: [_jsx("strong", { children: t('listeningProgress').replace('{n}', String(index + 1)).replace('{total}', String(segments.length)) }), title && _jsx("small", { children: title }), _jsx("small", { children: t('listeningCompleted').replace('{n}', String(completed.length)) })] }), _jsx("p", { className: css.listeningMeta, children: t(isEnglish ? 'reciteEnglishHelp' : 'reciteHelp') }), segments.length > 1 && _jsxs("div", { className: css.actions + ' ' + css.listeningControls, role: "group", "aria-label": t('reciteScopeGroup'), children: [_jsx(Button, { size: "sm", variant: scope === 'sentence' ? 'primary' : 'outline', "aria-pressed": scope === 'sentence', onClick: () => { interacted.current = true; setScope('sentence'); setPeeked([]); setSent(false); }, children: t('reciteScopeSentence') }), _jsx(Button, { size: "sm", variant: scope === 'whole' ? 'primary' : 'outline', "aria-pressed": scope === 'whole', onClick: () => { interacted.current = true; setScope('whole'); setPeeked([]); setSent(false); }, children: t('reciteScopeWhole') })] }), _jsxs("div", { className: css.actions + ' ' + css.listeningControls, role: "group", "aria-label": t('reciteMaskGroup'), children: [MASK_MODES.map(mode => _jsx(Button, { size: "sm", variant: maskMode === mode ? 'primary' : 'outline', "aria-pressed": maskMode === mode, onClick: () => { interacted.current = true; setMaskMode(mode); setPeeked([]); remember(index, mode, completed); }, children: t(MASK_KEYS[mode]) }, mode)), [false, true].map(slow => _jsx(Button, { size: "sm", variant: "outline", "aria-pressed": speech.playingKey === (scope === 'whole' ? 'whole' : segment.id) + ':' + slow, onClick: () => void speech.speak((scope === 'whole' ? 'whole' : segment.id) + ':' + slow, reference, { slow, language: isEnglish ? 'en' : 'zh' }), children: t(speech.playingKey === (scope === 'whole' ? 'whole' : segment.id) + ':' + slow ? 'speechStop' : slow ? 'speechSlow' : 'speechRead') }, String(slow)))] }), scope === 'sentence' && _jsxs("div", { className: css.actions + ' ' + css.listeningControls, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: locked || index === 0, onClick: () => chooseSentence(index - 1), children: t('listeningPrevious') }), _jsxs("label", { children: [t('listeningSentence'), _jsx("select", { value: index, disabled: locked || (!!answer || !!recording) && !sent, onChange: event => chooseSentence(Number(event.target.value)), children: segments.map((item, number) => _jsxs("option", { value: number, children: [number + 1, completed.includes(item.id) ? ' ✓' : ''] }, item.id)) })] })] }), pendingNext !== undefined && _jsxs("div", { className: css.switchNotice, role: "alert", children: [_jsx("p", { children: t('listeningSwitchWarn') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => applySentence(pendingNext), children: t('listeningSwitchConfirm') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => setPendingNext(undefined), children: t('listeningSwitchStay') })] })] }), _jsx("p", { "aria-label": t('recitePromptText'), style: { whiteSpace: 'pre-wrap' }, children: slots.map(slot => {
                    if (!slot.masked) {
                        if (isEnglish && maskMode === 'full' && /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/u.test(slot.char)) {
                            return _jsx("button", { type: "button", className: css.word, "aria-pressed": speech.playingKey === `slot:${slot.index}`, onClick: () => void speech.speak(`slot:${slot.index}`, slot.char, { language: 'en' }), children: slot.char }, slot.index);
                        }
                        return _jsx("span", { children: slot.char }, slot.index);
                    }
                    const revealed = peeked.includes(slot.index);
                    const placeholder = isEnglish ? '_'.repeat(Math.max(2, Math.min(8, slot.char.length))) : '□';
                    return revealed
                        ? _jsx("span", { style: { textDecoration: 'underline dotted' }, children: slot.char }, slot.index)
                        : _jsx("button", { type: "button", className: css.word, "aria-label": t(isEnglish ? 'reciteEnglishPeekWord' : 'recitePeekChar'), onClick: () => setPeeked(prev => prev.includes(slot.index) ? prev : [...prev, slot.index]), children: placeholder }, slot.index);
                }) }), maskMode !== 'full' && _jsx("small", { className: css.listeningMeta, children: t(isEnglish ? 'reciteEnglishPeekHint' : 'recitePeekHint').replace('{n}', String(peeked.length)) }), speech.error && _jsx("p", { role: "alert", children: t('speechFailed') }), _jsxs("div", { className: css.listeningGroup, children: [_jsx("h3", { children: t('reciteStepWrite') }), _jsxs("label", { className: css.editor, children: [t('reciteWriteInput'), _jsx("textarea", { maxLength: 8000, disabled: pending, value: answer, onChange: event => { setPendingNext(undefined); setAnswer(event.target.value); setSent(false); } })] })] }), _jsxs("div", { className: css.listeningGroup, children: [_jsx("h3", { children: t('reciteStepRead') }), _jsxs("div", { className: css.actions + ' ' + css.listeningControls, children: [_jsxs(Button, { size: "sm", variant: recordingNow ? 'primary' : 'outline', disabled: checking || pending || asking, onClick: () => { void record(); }, children: [recordingNow && _jsx("span", { className: css.recordingDot, "aria-hidden": "true" }), recordingNow ? t('listeningRecordingActive').replace('{time}', formatClock(recordingSeconds)) : t(asking ? 'listeningRequesting' : 'listeningRecord')] }), _jsxs("label", { children: [t('listeningUpload'), _jsx("input", { type: "file", accept: "audio/webm,audio/ogg,audio/mp4,audio/wav,audio/mpeg,.m4a", disabled: locked, onChange: event => {
                                            const file = event.target.files?.[0];
                                            event.target.value = '';
                                            if (!file)
                                                return;
                                            setError('');
                                            setAsking(true);
                                            setPendingNext(undefined);
                                            void readRecording(file)
                                                .then(value => { if (alive.current) {
                                                replaceRecording(value);
                                                setSent(false);
                                            } })
                                                .catch(() => { if (alive.current)
                                                setError(t('listeningFileFailed')); })
                                                .finally(() => { if (alive.current)
                                                setAsking(false); });
                                        } })] }), checkReading && _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: autoCheck, onChange: event => setAutoCheck(event.target.checked) }), t('listeningAutoCheck')] })] }), recording && _jsxs(_Fragment, { children: [_jsx("audio", { className: css.tutoringAudio, controls: true, src: `data:${recording.mediaType};base64,${recording.data}`, "aria-label": t('listeningReplay') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: locked, onClick: () => { replaceRecording(undefined); setSent(false); }, children: t('listeningDiscard') })] }), previous && _jsx("audio", { className: css.tutoringAudio, controls: true, src: `data:${previous.mediaType};base64,${previous.data}`, "aria-label": t('rrPrevious') }), recording && checkReading && _jsx(ReadingReview, { input: { source: { kind: 'recitation', requestId, segmentId: scope === 'whole' ? '__whole__' : segment.id, contentSha256 }, answer: '', recording }, check: checkReading, checking: setChecking, auto: autoCheck, confirm: value => { setReview(value); setSent(false); }, disabled: locked || sent, t: t }, recordingVersion)] }), _jsx("p", { className: css.listeningMeta, children: t(isEnglish ? 'reciteEnglishDisclaimer' : 'reciteDisclaimer') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: sent ? 'outline' : 'primary', disabled: locked || sent || (!answer.trim() && !recording), onClick: () => {
                            if (busy.current)
                                return;
                            const peekNote = peeked.length > 0 ? (isEnglish ? `（本次查看提示词 ${peeked.length} 处）` : `（本次查看单字提示 ${peeked.length} 处）`) : '';
                            const submittedAnswer = answer.trim() ? `${answer.trim()}${peekNote}` : peekNote;
                            const input = {
                                source: { kind: 'recitation', requestId, segmentId: scope === 'whole' ? '__whole__' : segment.id, contentSha256 },
                                answer: submittedAnswer,
                                ...(recording ? { recording } : {}),
                                ...(review ? { readingReview: review } : {}),
                            };
                            const payload = JSON.stringify(input);
                            if (request.current?.payload !== payload)
                                request.current = { payload, id: crypto.randomUUID() };
                            busy.current = true;
                            setPending(true);
                            setError('');
                            void submit(input, request.current.id)
                                .then(() => {
                                if (!alive.current)
                                    return;
                                interacted.current = true;
                                const ids = scope === 'whole'
                                    ? segments.map(item => item.id)
                                    : completed.includes(segment.id) ? completed : [...completed, segment.id];
                                setSent(true);
                                setCompleted(ids);
                                remember(index, maskMode, ids);
                                onSubmitted?.();
                            })
                                .catch(reason => { if (alive.current)
                                setError(reason instanceof Error ? reason.message : t('tutoringFailed')); })
                                .finally(() => { busy.current = false; if (alive.current)
                                setPending(false); });
                        }, children: t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend') }), index < segments.length - 1 && _jsx(Button, { size: "sm", variant: sent ? 'primary' : 'outline', disabled: !sent || locked, onClick: () => chooseSentence(index + 1), children: t('listeningNext') })] }), sent && _jsx("p", { role: "status", children: t('tutoringSaved') }), sent && _jsxs("section", { className: css.compare, "aria-label": t('listeningCompare'), children: [_jsx("h3", { children: t('reciteCompareTitle') }), _jsx("p", { children: t(isEnglish ? 'reciteEnglishDisclaimer' : 'reciteDisclaimer') }), _jsx("div", { className: css.actions + ' ' + css.listeningControls, children: _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: ignorePunctuation, onChange: event => setIgnorePunctuation(event.target.checked) }), t('reciteIgnorePunct')] }) }), _jsxs("label", { children: [t('listeningReference'), _jsx("p", { children: reference })] }), _jsxs("label", { children: [t('listeningMyAnswer'), _jsx("p", { children: answer || (recording ? t('recentRecording') : '') })] }), answer.trim() && _jsx("p", { className: css.diffText, "aria-label": t('listeningCompare'), children: diffLearnerText(reference, answer, { ignorePunctuation }).map((part, number) => part.added ? _jsx("ins", { children: part.value }, number) : part.removed ? _jsx("del", { children: part.value }, number) : _jsx("span", { children: part.value }, number)) })] }), error && _jsx("p", { role: "alert", children: error })] });
}
//# sourceMappingURL=recitation-practice.js.map