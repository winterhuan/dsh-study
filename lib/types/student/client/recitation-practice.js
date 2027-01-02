import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Text-backed Chinese reading, three-tier masked recitation and dictation self-review. */
import { useEffect, useRef, useState } from 'react';
import { useActiveExercise } from "./companion/active-exercise.js";
import { useRecordingPriority } from "./companion/audio-priority.js";
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { buildPassageRecitationSlots } from "../tutoring/recitation.js";
import { chineseGradeDefaults } from "../chinese-wordbook/grade-band.js";
import { englishGradeDefaults } from "../vocabulary/grade-band.js";
import { useTextSpeaker } from "./english-speech.js";
import { useAudioRecorder } from "./use-audio-recorder.js";
import { MaskModeGroup, PracticeCompareSection, UnsavedSwitchNotice, VoiceCapturePanel } from "./voice-capture-panel.js";
import css from './learning.module.css';
/**
 * Practice confirmed Chinese or English passages without requiring uploaded audio.
 * Supports four deterministic mask levels, optional host TTS read-aloud, local speech self-review and dictation diffing.
 */
export function RecitationPractice({ sessionId, title, subject = 'chinese', segments, requestId, contentSha256, learnerGrade, resumeIndex, resumeCompleted, resumeMaskMode, onResume, submit, checkReading, synthesize, onRecordingChange, onSubmitted, t }) {
    const isEnglish = subject === 'english';
    const gradeDefaults = isEnglish ? englishGradeDefaults(learnerGrade) : chineseGradeDefaults(learnerGrade);
    const speech = useTextSpeaker(synthesize);
    const [scope, setScope] = useState(segments.length > 1 && resumeIndex === undefined ? gradeDefaults.defaultRecitationScope : 'sentence');
    const [index, setIndex] = useState(resumeIndex !== undefined ? Math.min(Math.max(0, resumeIndex), Math.max(0, segments.length - 1)) : 0);
    const [maskMode, setMaskMode] = useState(resumeMaskMode ?? (learnerGrade ? gradeDefaults.defaultRecitationMask : 'full'));
    const [peeked, setPeeked] = useState([]), [ignorePunctuation, setIgnorePunctuation] = useState(true);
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
    const remember = (position, mode, ids) => onResume?.({ index: position, maskMode: mode, total: segments.length, completed: ids, completedCount: ids.includes('__whole__') ? segments.length : ids.length });
    const [answer, setAnswer] = useState(''), [recording, setRecording] = useState(undefined), [previous, setPrevious] = useState(undefined);
    const [recordingVersion, setRecordingVersion] = useState(0), [review, setReview] = useState(undefined);
    const [checking, setChecking] = useState(false), [autoCheck, setAutoCheck] = useState(false);
    const [pending, setPending] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState(''), [pendingNext, setPendingNext] = useState(undefined);
    const busy = useRef(false), request = useRef(undefined);
    const { recordingNow, recordingSeconds, asking, setAsking, alive, toggleRecord: record } = useAudioRecorder({
        isBlocked: () => busy.current,
        onBeforeStart: () => { speech.stop(); setError(''); },
        onStarted: () => setSent(false),
        onCaptured: value => { replaceRecording(value); setSent(false); },
        onError: kind => setError(t(kind === 'mic' ? 'listeningMicFailed' : 'listeningFileFailed')),
        onRecordingChange,
    });
    const segment = segments[index];
    const reference = scope === 'whole' ? segments.map(item => item.text).join('\n') : (segment?.text ?? '');
    const slots = buildPassageRecitationSlots(reference, maskMode, subject);
    function replaceRecording(value) {
        speech.stop();
        setChecking(false);
        setPrevious(value ? recording : undefined);
        setRecording(value);
        setReview(undefined);
        setRecordingVersion(v => v + 1);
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
    useEffect(() => () => { speech.stop(); }, []);
    if (!segment)
        return null;
    const exercise = useActiveExercise(sessionId, !sent);
    useRecordingPriority(asking || recordingNow);
    const locked = checking || pending || asking || recordingNow;
    const speechPrefix = scope === 'whole' ? 'whole' : segment.id;
    return _jsxs("section", { "data-study-practice": "", ...exercise, className: `${css.card} study-surface`, "aria-label": t('recitePractice'), children: [_jsxs("div", { className: css.listeningHeader, children: [_jsx("strong", { children: t('listeningProgress').replace('{n}', String(index + 1)).replace('{total}', String(segments.length)) }), title && _jsx("small", { children: title }), _jsx("small", { children: t('listeningCompleted').replace('{n}', String(completed.length)) })] }), _jsx("p", { className: css.listeningMeta, children: t(isEnglish ? 'reciteEnglishHelp' : 'reciteHelp') }), segments.length > 1 && _jsx("div", { className: css.actions + ' ' + css.listeningControls, role: "group", "aria-label": t('reciteScopeGroup'), children: ['sentence', 'whole'].map(nextScope => _jsx(Button, { size: "sm", variant: scope === nextScope ? 'primary' : 'outline', "aria-pressed": scope === nextScope, onClick: () => { interacted.current = true; setScope(nextScope); setPeeked([]); setSent(false); }, children: t(nextScope === 'sentence' ? 'reciteScopeSentence' : 'reciteScopeWhole') }, nextScope)) }), _jsx(MaskModeGroup, { maskMode: maskMode, onChange: mode => { interacted.current = true; setMaskMode(mode); setPeeked([]); remember(index, mode, completed); }, t: t, children: [false, true].map(slow => {
                    const key = `${speechPrefix}:${slow}`;
                    return _jsx(Button, { size: "sm", variant: "outline", "aria-pressed": speech.playingKey === key, onClick: () => void speech.speak(key, reference, { slow, language: isEnglish ? 'en' : 'zh' }), children: t(speech.playingKey === key ? 'speechStop' : slow ? 'speechSlow' : 'speechRead') }, String(slow));
                }) }), scope === 'sentence' && _jsxs("div", { className: css.actions + ' ' + css.listeningControls, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: locked || index === 0, onClick: () => chooseSentence(index - 1), children: t('listeningPrevious') }), _jsxs("label", { children: [t('listeningSentence'), _jsx("select", { value: index, disabled: locked || (!!answer || !!recording) && !sent, onChange: event => chooseSentence(Number(event.target.value)), children: segments.map((item, number) => _jsxs("option", { value: number, children: [number + 1, completed.includes(item.id) ? ' ✓' : ''] }, item.id)) })] })] }), pendingNext !== undefined && _jsx(UnsavedSwitchNotice, { onConfirm: () => applySentence(pendingNext), onStay: () => setPendingNext(undefined), t: t }), _jsx("p", { "aria-label": t('recitePromptText'), style: { whiteSpace: 'pre-wrap' }, children: slots.map(slot => {
                    if (!slot.masked) {
                        if (isEnglish && maskMode === 'full' && /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/u.test(slot.char)) {
                            return _jsx("button", { type: "button", className: css.word, "aria-pressed": speech.playingKey === `slot:${slot.index}`, onClick: () => void speech.speak(`slot:${slot.index}`, slot.char, { language: 'en' }), children: slot.char }, slot.index);
                        }
                        return _jsx("span", { children: slot.char }, slot.index);
                    }
                    const placeholder = isEnglish ? '_'.repeat(Math.max(2, Math.min(8, slot.char.length))) : '□';
                    return peeked.includes(slot.index)
                        ? _jsx("span", { style: { textDecoration: 'underline dotted' }, children: slot.char }, slot.index)
                        : _jsx("button", { type: "button", className: css.word, "aria-label": t(isEnglish ? 'reciteEnglishPeekWord' : 'recitePeekChar'), onClick: () => setPeeked(prev => prev.includes(slot.index) ? prev : [...prev, slot.index]), children: placeholder }, slot.index);
                }) }), maskMode !== 'full' && _jsx("small", { className: css.listeningMeta, children: t(isEnglish ? 'reciteEnglishPeekHint' : 'recitePeekHint').replace('{n}', String(peeked.length)) }), speech.error && _jsx("p", { role: "alert", children: t('speechFailed') }), _jsxs("div", { className: css.listeningGroup, children: [_jsx("h3", { children: t('reciteStepWrite') }), _jsxs("label", { className: css.editor, children: [t('reciteWriteInput'), _jsx("textarea", { maxLength: 8000, disabled: pending, value: answer, onChange: event => { setPendingNext(undefined); setAnswer(event.target.value); setSent(false); } })] })] }), _jsx(VoiceCapturePanel, { heading: t('reciteStepRead'), recordingNow: recordingNow, recordingSeconds: recordingSeconds, asking: asking, setAsking: setAsking, alive: alive, recordDisabled: checking || pending || asking, locked: locked, onToggleRecord: () => { void record(); }, onBeforeUpload: () => setPendingNext(undefined), onUploaded: value => { replaceRecording(value); setSent(false); }, onError: setError, recording: recording, previous: previous, recordingVersion: recordingVersion, onDiscard: () => { replaceRecording(undefined); setSent(false); }, checkReading: checkReading, canAutoCheck: Boolean(checkReading), reviewInput: recording ? { source: { kind: 'recitation', requestId, segmentId: scope === 'whole' ? '__whole__' : segment.id, contentSha256 }, answer: '', recording } : undefined, autoCheck: autoCheck, onAutoCheckChange: setAutoCheck, onCheckingChange: setChecking, onConfirmReview: value => { setReview(value); setSent(false); }, reviewDisabled: locked || sent, t: t }), _jsx("p", { className: css.listeningMeta, children: t(isEnglish ? 'reciteEnglishDisclaimer' : 'reciteDisclaimer') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: sent ? 'outline' : 'primary', disabled: locked || sent || (!answer.trim() && !recording), onClick: () => {
                            if (busy.current)
                                return;
                            const peekNote = peeked.length > 0 ? (isEnglish ? `（本次查看提示词 ${peeked.length} 处）` : `（本次查看单字提示 ${peeked.length} 处）`) : '';
                            const input = {
                                source: { kind: 'recitation', requestId, segmentId: scope === 'whole' ? '__whole__' : segment.id, contentSha256 },
                                answer: answer.trim() ? `${answer.trim()}${peekNote}` : peekNote,
                                ...(recording ? { recording } : {}), ...(review ? { readingReview: review } : {}),
                            };
                            const payload = JSON.stringify(input);
                            if (request.current?.payload !== payload)
                                request.current = { payload, id: crypto.randomUUID() };
                            busy.current = true;
                            setPending(true);
                            setError('');
                            void submit(input, request.current.id).then(() => {
                                if (!alive.current)
                                    return;
                                interacted.current = true;
                                const ids = scope === 'whole' ? segments.map(item => item.id) : completed.includes(segment.id) ? completed : [...completed, segment.id];
                                setSent(true);
                                setCompleted(ids);
                                remember(index, maskMode, ids);
                                onSubmitted?.();
                            }).catch(reason => { if (alive.current)
                                setError(reason instanceof Error ? reason.message : t('tutoringFailed')); }).finally(() => { busy.current = false; if (alive.current)
                                setPending(false); });
                        }, children: t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend') }), index < segments.length - 1 && _jsx(Button, { size: "sm", variant: sent ? 'primary' : 'outline', disabled: !sent || locked, onClick: () => chooseSentence(index + 1), children: t('listeningNext') })] }), sent && _jsx("p", { role: "status", children: t('tutoringSaved') }), sent && _jsx(PracticeCompareSection, { title: t('reciteCompareTitle'), disclaimer: t(isEnglish ? 'reciteEnglishDisclaimer' : 'reciteDisclaimer'), reference: reference, answer: answer, hasRecording: Boolean(recording), ignorePunctuation: ignorePunctuation, onIgnorePunctuationChange: setIgnorePunctuation, diffClassName: css.diffText, requireAnswerForDiff: true, t: t }), error && _jsx("p", { role: "alert", children: error })] });
}
//# sourceMappingURL=recitation-practice.js.map