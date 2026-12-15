import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useRecordingPriority } from "./companion/audio-priority.js";
import { firstStep } from "./companion/practice-hint.js";
import { useActiveExercise } from "./companion/active-exercise.js";
import { isCompanionExamQuiet } from "./companion/companion-bus.js";
import css from './learning.module.css';
import { readRecording } from "./recording.js";
import { MathSymbolBar } from "./math-symbol-bar.js";
import { MathWorkAttachment } from "./math-scratchpad.js";
import { MathColumnCalcInput } from "./math-column-calc.js";
import { parseColumnArithmetic } from "../exams/column-calc.js";
/** Keep the draft on failure and reuse the request identity for unchanged retries.
 * @param props - Teaching source, localized labels and native admission callback.
 * @returns An answer form beside its teaching aid.
 */
export function TutoringAnswerForm({ sessionId, draftHint, callId, sourceKind = 'aid', initialQuestion = '', children, submit, t, defaultCollapsed = false, autoSubmitFromFrame = false }) {
    const container = useRef(null);
    const answerInputRef = useRef(null);
    const submitButton = useRef(null);
    const [answer, setAnswer] = useState(''), [aidQuestion, setQuestion] = useState(initialQuestion), [targetId, setTargetId] = useState(undefined);
    const question = sourceKind === 'turn' ? initialQuestion : aidQuestion;
    const [recording, setRecording] = useState(undefined);
    const [workImage, setWorkImage] = useState(undefined);
    const [recordingNow, setRecordingNow] = useState(false), [asking, setAsking] = useState(false);
    const recorder = useRef(undefined), stream = useRef(undefined);
    const timer = useRef(undefined), alive = useRef(true), acquiring = useRef(false);
    const [open, setOpen] = useState(!defaultCollapsed);
    const [captured, setCaptured] = useState(false);
    const [pending, setPending] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false);
    const request = useRef(undefined), busy = useRef(false);
    useRecordingPriority(asking || recordingNow);
    const [hintFor, setHintFor] = useState();
    const hint = firstStep(question, t);
    const identity = JSON.stringify([sessionId, callId, targetId, question]);
    const shown = hint && hintFor === identity;
    const draftRef = useRef(draftHint);
    draftRef.current = draftHint;
    const canHint = !!sessionId && open && !sent && !pending && !asking && !recordingNow && !!(hint || draftHint);
    function requestHint() {
        if (!canHint || isCompanionExamQuiet() || busy.current)
            return;
        if (hint)
            setHintFor(identity);
        else
            draftRef.current?.(t('compDraft').replace('{question}', () => question.trim() || t('compCurrent')));
    }
    const exercise = useActiveExercise(sessionId, open && !sent, shown ? hint : undefined, canHint ? requestHint : undefined);
    const submitRef = useRef(submit);
    submitRef.current = submit;
    function sendAnswer(nextQuestion, nextAnswer, expandOnError = false, nextTargetId = targetId) {
        const fn = submitRef.current;
        if (!fn || busy.current || recorder.current?.state === 'recording' || acquiring.current || (!nextAnswer.trim() && !recording && !workImage))
            return;
        const source = sourceKind === 'turn'
            ? { kind: 'turn', turnId: callId, question: nextQuestion }
            : { kind: 'aid', callId, question: nextQuestion };
        const input = { source, ...(nextTargetId ? { targetId: nextTargetId } : {}), answer: nextAnswer.trim(), ...(recording ? { recording } : {}), ...(workImage ? { workImage } : {}) };
        const payload = JSON.stringify(input);
        if (request.current?.payload !== payload)
            request.current = { payload, id: crypto.randomUUID() };
        busy.current = true;
        setPending(true);
        setError('');
        void fn(input, request.current.id)
            .then(() => { if (!alive.current)
            return; setRecording(undefined); setWorkImage(undefined); setSent(true); if (autoSubmitFromFrame && defaultCollapsed)
            setOpen(false); })
            .catch(reason => {
            if (!alive.current)
                return;
            if (nextTargetId && reason instanceof Error && reason.message.includes('作答目标'))
                setTargetId(undefined);
            setError(reason instanceof Error ? reason.message : t('tutoringFailed'));
            if (expandOnError)
                setOpen(true);
        })
            .finally(() => { busy.current = false; if (alive.current)
            setPending(false); });
    }
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            clearTimeout(timer.current);
            if (recorder.current?.state === 'recording')
                recorder.current.stop();
            stream.current?.getTracks().forEach(track => track.stop());
        };
    }, [callId]);
    async function record() {
        if (busy.current || acquiring.current)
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
            let bytes = 0, failed = false;
            capture.ondataavailable = event => {
                bytes += event.data.size;
                if (bytes <= 6 * 1024 * 1024)
                    chunks.push(event.data);
                else if (capture.state === 'recording')
                    capture.stop();
            };
            capture.onerror = () => {
                failed = true;
                clearTimeout(timer.current);
                input.getTracks().forEach(track => track.stop());
                if (alive.current) {
                    setRecordingNow(false);
                    setError(t('listeningMicFailed'));
                }
            };
            capture.onstop = () => {
                clearTimeout(timer.current);
                input.getTracks().forEach(track => track.stop());
                if (!alive.current)
                    return;
                setRecordingNow(false);
                if (failed)
                    return;
                if (bytes > 6 * 1024 * 1024) {
                    setError(t('listeningFileFailed'));
                    return;
                }
                acquiring.current = true;
                setAsking(true);
                void readRecording(new Blob(chunks, { type: capture.mimeType })).then(value => {
                    if (alive.current) {
                        setRecording(value);
                        setSent(false);
                    }
                }).catch(() => { if (alive.current)
                    setError(t('listeningFileFailed')); }).finally(() => { acquiring.current = false; if (alive.current)
                    setAsking(false); });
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
    useEffect(() => {
        const receive = (event) => {
            if (busy.current || !Array.from(document.querySelectorAll('iframe')).some(frame => frame.dataset.openmaicCall === callId && frame.contentWindow === event.source))
                return;
            const data = event.data;
            if (!data || typeof data !== 'object' || !('type' in data) || data.type !== 'dsh-openmaic:answer' || !('token' in data) || data.token !== callId || !('answer' in data) || typeof data.answer !== 'string' || !data.answer.trim() || data.answer.length > 8000 || !('question' in data) || typeof data.question !== 'string' || data.question.length > 2000)
                return;
            const nextTargetId = 'targetId' in data && typeof data.targetId === 'string' && data.targetId.trim().length > 0 && data.targetId.trim().length <= 160 ? data.targetId.trim() : undefined;
            setAnswer(data.answer);
            setQuestion(data.question);
            setTargetId(nextTargetId);
            setCaptured(true);
            setSent(false);
            setError('');
            if (autoSubmitFromFrame && submitRef.current) {
                sendAnswer(data.question, data.answer, true, nextTargetId);
                return;
            }
            setOpen(true);
            requestAnimationFrame(() => submitButton.current?.focus());
        };
        addEventListener('message', receive);
        return () => removeEventListener('message', receive);
    }, [callId, autoSubmitFromFrame, recording]);
    return _jsxs("div", { ref: container, children: [children, submit && (open ? _jsxs("form", { "data-study-practice": "", ...exercise, className: css.editor + (captured && !sent ? ' ' + css.editorReady : ''), onSubmit: event => {
                    event.preventDefault();
                    sendAnswer(question, answer);
                }, children: [question && _jsx("p", { className: css.listeningMeta, children: question }), canHint && (shown ? _jsx("p", { role: "status", children: hint }) :
                        _jsx(Button, { type: "button", size: "sm", variant: "ghost", onClick: requestHint, children: t(hint ? 'compHint' : 'compDraftAction') })), (() => {
                        const col = question && /竖式/u.test(question) ? parseColumnArithmetic(question) : undefined;
                        return col ? _jsx(MathColumnCalcInput, { problem: col, value: answer, onChange: next => { setAnswer(next); setSent(false); }, disabled: pending, markHint: t('mathColumnCalcHint') }) : null;
                    })(), _jsxs("label", { children: [t('tutoringAnswer'), _jsx("textarea", { ref: answerInputRef, maxLength: 8000, value: answer, disabled: pending, onChange: event => { setAnswer(event.target.value); setSent(false); } })] }), _jsx(MathSymbolBar, { targetRef: answerInputRef, value: answer, onChange: next => { setAnswer(next); setSent(false); }, toggleLabel: t('mathSymbolsToggle'), toolbarLabel: t('mathSymbolsLabel'), disabled: pending }), _jsx("div", { className: css.actions, children: _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: pending || asking, onClick: () => void record(), children: t(recordingNow ? 'listeningStop' : 'tutoringRecord') }) }), _jsx(MathWorkAttachment, { value: workImage, onChange: next => { setWorkImage(next); setSent(false); }, onError: setError, disabled: pending || asking, labels: { openScratchpad: t('mathScratchpadOpen'), closeScratchpad: t('mathScratchpadClose'), uploadPhoto: t('mathWorkPhotoUpload'), clearCanvas: t('mathScratchpadClear'), useDrawing: t('mathScratchpadUse'), discardImage: t('mathWorkPhotoDiscard'), previewAlt: t('mathWorkPhotoPreview'), canvasTitle: t('mathScratchpadTitle') } }), recording && _jsxs(_Fragment, { children: [_jsx("audio", { controls: true, src: 'data:' + recording.mediaType + ';base64,' + recording.data, "aria-label": t('listeningReplay') }), _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: pending || recordingNow, onClick: () => { setRecording(undefined); setSent(false); }, children: t('listeningDiscard') })] }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { ref: submitButton, type: "submit", size: "sm", variant: sent ? 'outline' : 'primary', disabled: pending || asking || recordingNow || sent || (!answer.trim() && !recording && !workImage), children: t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend') }), defaultCollapsed && !answer.trim() && !recording && !workImage && !recordingNow && !asking && _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: pending, onClick: () => setOpen(false), children: t('tutoringHideAnswer') })] }), sent && _jsx("p", { role: "status", children: t('tutoringSaved') }), error && _jsx("p", { role: "alert", children: error })] }) : _jsxs("div", { className: css.actions, style: { marginTop: 8 }, children: [pending && _jsx("span", { className: css.listeningMeta, role: "status", children: t('tutoringSending') }), sent && _jsx("span", { className: css.listeningMeta, role: "status", children: t('tutoringSaved') }), error && _jsx("span", { role: "alert", children: error }), _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: pending, onClick: () => setOpen(true), children: t('tutoringOpenAnswer') })] }))] });
}
//# sourceMappingURL=tutoring-answer.js.map