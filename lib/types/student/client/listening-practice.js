import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { readRecording } from "./recording.js";
import { ReadingReview } from "./reading-review.js";
import { recoverScope } from "./listening-recovery.js";
import { readListeningDraft, saveListeningDraft } from "./listening-draft.js";
import { diffLearnerText, hasChineseText } from "./text-diff.js";
import { maskChineseRecitation, maskRecitationText } from "../tutoring/recitation.js";
import { validVocabularyTerm } from "../vocabulary/schema.js";
import { useTextSpeaker } from "./english-speech.js";
import { useEffect, useRef, useState } from 'react';
import { useActiveExercise } from "./companion/active-exercise.js";
import { useRecordingPriority } from "./companion/audio-priority.js";
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './learning.module.css';
const maxBytes = 6 * 1024 * 1024;
function formatClock(seconds) {
    const clamped = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}
/** Listen to reviewed segments and submit actual text or audio to the owning conversation.
 * @param props - Original recording, reviewed timing, native message identity and admission.
 * @returns Sequential listening controls with explicit microphone use and upload fallback.
 */
export function ListeningPractice({ sessionId, synthesize, src, transcript, requestId, submit, t, storageKey, confirmReceipt, checkReading, resumeIndex, resumeCompleted, onResume, onRecordingChange, onSubmitted, title, openReview, addVocabularyWord }) {
    const speech = useTextSpeaker(synthesize);
    const [speed, setSpeed] = useState(1), [comparison, setComparison] = useState(null);
    const [pickedWord, setPickedWord] = useState(''), [wordStatus, setWordStatus] = useState(''), [wordBusy, setWordBusy] = useState(false);
    const [ignorePunctuation, setIgnorePunctuation] = useState(false);
    const comparisonPhase = useRef(null), comparisonCleanup = useRef(undefined);
    const mine = useRef(null);
    const segments = transcript?.state === 'reviewed' ? transcript.segments : [];
    const [restored] = useState(() => { try {
        return { draft: storageKey ? readListeningDraft(storageKey) : undefined, failed: false };
    }
    catch {
        return { draft: undefined, failed: true };
    } });
    const savedScope = restored.draft && recoverScope(restored.draft, segments);
    const staleDraft = !!restored.draft && (restored.draft.revision !== (transcript?.revision ?? 0)
        || (savedScope?.kind === 'sentence' && segments[restored.draft.index]?.id !== savedScope.segmentId)
        || (!savedScope && !!(restored.draft.answer || restored.draft.receipt || restored.draft.hadRecording)));
    const [practicing, setPracticing] = useState(false);
    const [wholeCount, setWholeCount] = useState(staleDraft ? 0 : restored.draft?.wholeCount ?? 0);
    const counted = useRef(staleDraft ? undefined : restored.draft?.countedReceipt);
    const [stale, setStale] = useState(staleDraft), [hydrated, setHydrated] = useState(!restored.draft?.receipt);
    const [draftError, setDraftError] = useState(restored.failed), [lostRecording, setLostRecording] = useState(!!restored.draft?.hadRecording);
    const receipt = useRef(restored.draft?.receipt);
    const [index, setIndex] = useState(!staleDraft ? Math.min(restored.draft?.index ?? resumeIndex ?? 0, Math.max(0, segments.length - 1)) : 0), [hidden, setHidden] = useState(true), [loop, setLoop] = useState(false);
    const [maskMode, setMaskMode] = useState('full');
    const [whole, setWhole] = useState(segments.length === 0 || savedScope?.kind === 'whole');
    const [completed, setCompleted] = useState(() => staleDraft ? [] : segments.filter(item => (restored.draft?.completed ?? resumeCompleted ?? []).includes(item.id) && (restored.draft?.scope || item.id !== 'whole')).map(item => item.id));
    const [time, setTime] = useState(0);
    const [pendingSwitch, setPendingSwitch] = useState(undefined);
    const segment = whole ? undefined : segments[index];
    const scope = segment ? { kind: 'sentence', segmentId: segment.id } : { kind: 'whole' };
    function markSubmitted(id) {
        if (scope.kind === 'sentence')
            setCompleted(previous => previous.includes(scope.segmentId) ? previous : [...previous, scope.segmentId]);
        else if (counted.current !== id) {
            counted.current = id;
            setWholeCount(n => n + 1);
        }
    }
    const reference = segment?.text ?? (segments.length ? segments.map(item => item.text).join(' ') : '');
    function applyWhole(next) {
        setPendingSwitch(undefined);
        if (next === whole)
            return;
        setWhole(next);
        setAnswer('');
        replaceRecording(undefined);
        setSent(false);
        setHidden(true);
        receipt.current = undefined;
        request.current = undefined;
        setLostRecording(false);
        setPracticing(true);
        if (player.current) {
            player.current.pause();
            player.current.currentTime = next ? 0 : segments[index]?.start ?? 0;
        }
    }
    function applySentence(next) {
        setPendingSwitch(undefined);
        setWhole(false);
        setIndex(next);
        setAnswer('');
        replaceRecording(undefined);
        setSent(false);
        setHidden(true);
        receipt.current = undefined;
        request.current = undefined;
        setLostRecording(false);
        setPracticing(true);
        if (player.current) {
            player.current.pause();
            player.current.currentTime = segments[next]?.start ?? 0;
        }
    }
    function chooseWhole(next) {
        if (next === whole)
            return;
        if ((!!answer.trim() || !!recording) && !sent) {
            setPendingSwitch({ kind: 'whole', next });
            return;
        }
        applyWhole(next);
    }
    function chooseSentence(next) {
        if ((!!answer.trim() || !!recording) && !sent) {
            setPendingSwitch({ kind: 'sentence', next });
            return;
        }
        applySentence(next);
    }
    const [checking, setChecking] = useState(false);
    const [autoCheck, setAutoCheck] = useState(false);
    const [review, setReview] = useState(undefined), [recordingVersion, setRecordingVersion] = useState(0), [previous, setPrevious] = useState(undefined);
    const [answer, setAnswer] = useState(restored.draft?.answer ?? ''), [recording, setRecording] = useState(undefined);
    const [recordingNow, setRecordingNow] = useState(false), [recordingSeconds, setRecordingSeconds] = useState(0), [asking, setAsking] = useState(false), [pending, setPending] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState('');
    const player = useRef(null), recorder = useRef(undefined), stream = useRef(undefined);
    const alive = useRef(true), busy = useRef(false), acquiring = useRef(false), timer = useRef(undefined);
    const request = useRef(!staleDraft ? restored.draft?.request : undefined);
    function replaceRecording(value) {
        if (value)
            setPracticing(true);
        stopComparison();
        setChecking(false);
        setPrevious(value ? recording : undefined);
        setRecording(value);
        setReview(undefined);
        setRecordingVersion(version => version + 1);
    }
    useEffect(() => {
        let active = true;
        const id = restored.draft?.receipt;
        if (!id || !confirmReceipt || staleDraft) {
            setHydrated(true);
            return;
        }
        void confirmReceipt(id).then(accepted => { if (active) {
            setSent(accepted);
            if (accepted) {
                setLostRecording(false);
                markSubmitted(id);
            }
        } }).catch(() => { if (active)
            setDraftError(true); }).finally(() => { if (active)
            setHydrated(true); });
        return () => { active = false; };
    }, [storageKey]);
    useEffect(() => {
        if (!storageKey || !hydrated || stale)
            return;
        try {
            saveListeningDraft(storageKey, { revision: transcript?.revision ?? 0, index, scope, answer, completed, wholeCount, countedReceipt: counted.current, hadRecording: !!recording || lostRecording, ...(request.current && !recording && !lostRecording ? { request: request.current } : {}), ...(receipt.current ? { receipt: receipt.current } : {}) });
        }
        catch {
            setDraftError(true);
        }
    }, [storageKey, hydrated, stale, index, answer, recording, sent, pending, lostRecording, transcript?.revision, completed, whole, wholeCount]);
    useEffect(() => {
        if (!practicing || stale || !hydrated || whole)
            return;
        const completedSentences = completed.filter(id => segments.some(item => item.id === id)).length;
        onResume?.(index, { total: segments.length, completedCount: completedSentences, completed });
    }, [practicing, index, whole, stale, hydrated, completed.length, segments.length]);
    useEffect(() => {
        if ((!recording || sent) && !recordingNow)
            return;
        const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [recording, sent, recordingNow]);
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
        };
    }, []);
    function stopComparison() {
        comparisonCleanup.current?.();
        comparisonCleanup.current = undefined;
        comparisonPhase.current = null;
        setComparison(null);
        player.current?.pause();
        mine.current?.pause();
    }
    function compareRecording() {
        if (comparisonPhase.current) {
            stopComparison();
            return;
        }
        const original = player.current, recorded = mine.current;
        if (!original || !recorded)
            return;
        speech.stop();
        stopComparison();
        setError('');
        let active = true;
        const failed = () => { if (active) {
            stopComparison();
            setError(t('listeningPlaybackFailed'));
        } };
        const playMine = () => {
            if (comparisonPhase.current !== 'original')
                return;
            original.pause();
            comparisonPhase.current = 'mine';
            setComparison('mine');
            recorded.currentTime = 0;
            void recorded.play().catch(failed);
        };
        const atBoundary = () => { if (segment && original.currentTime >= segment.end)
            playMine(); };
        original.addEventListener('timeupdate', atBoundary);
        original.addEventListener('ended', playMine);
        original.addEventListener('error', failed);
        recorded.addEventListener('ended', stopComparison);
        recorded.addEventListener('error', failed);
        comparisonCleanup.current = () => {
            active = false;
            original.pause();
            recorded.pause();
            original.removeEventListener('timeupdate', atBoundary);
            original.removeEventListener('ended', playMine);
            original.removeEventListener('error', failed);
            recorded.removeEventListener('ended', stopComparison);
            recorded.removeEventListener('error', failed);
        };
        comparisonPhase.current = 'original';
        setComparison('original');
        original.loop = false;
        original.currentTime = segment?.start ?? 0;
        void original.play().catch(failed);
    }
    useEffect(() => {
        stopComparison();
        speech.stop();
        const original = player.current, recorded = mine.current;
        return () => { stopComparison(); original?.pause(); recorded?.pause(); };
    }, [index, whole, src, recording]);
    async function record() {
        stopComparison();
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
                if (bytes <= maxBytes)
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
                if (bytes > maxBytes) {
                    setError(t('listeningFileFailed'));
                    return;
                }
                void readRecording(new Blob(chunks, { type: capture.mimeType })).then(value => { if (alive.current) {
                    replaceRecording(value);
                    setLostRecording(false);
                    setSent(false);
                    receipt.current = undefined;
                } }).catch(() => { if (alive.current)
                    setError(t('listeningFileFailed')); });
            };
            player.current?.pause();
            capture.start(1000);
            setRecordingNow(true);
            setSent(false);
            receipt.current = undefined;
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
    const exercise = useActiveExercise(sessionId, !sent);
    useRecordingPriority(asking || recordingNow);
    const locked = checking || pending || asking || recordingNow || !hydrated || stale;
    return _jsxs("section", { "data-study-practice": "", ...exercise, className: css.card, "aria-label": t('listeningPractice'), children: [_jsxs("div", { className: css.listeningHeader, children: [_jsx("strong", { children: segment ? t('listeningProgress').replace('{n}', String(index + 1)).replace('{total}', String(segments.length)) : t('listeningWholeMode') }), title && _jsx("small", { children: title }), _jsx("small", { children: t('listeningCompleted').replace('{n}', String(completed.length)) }), wholeCount > 0 && _jsx("small", { children: t('listeningWholeCount').replace('{n}', String(wholeCount)) })] }), _jsx("p", { className: css.listeningMeta, children: t('listeningAnyMethod') }), draftError && _jsx("p", { role: "alert", children: t('listeningDraftFailed') }), lostRecording && !sent && _jsx("p", { role: "status", children: t('listeningRecordingLost') }), stale && _jsxs("div", { role: "alert", children: [_jsx("p", { children: t('listeningDraftStale') }), !!segments.length && _jsxs("select", { "aria-label": t('learningChoose'), value: whole ? -1 : index, onChange: event => { const value = Number(event.target.value); setIndex(Math.max(0, value)); setWhole(value < 0); }, children: [_jsx("option", { value: -1, children: t('listeningWholeMode') }), segments.map((item, number) => _jsxs("option", { value: number, children: [number + 1, " \u00B7 ", item.text] }, item.id))] }), _jsx(Button, { size: "sm", onClick: () => { setPracticing(true); setStale(false); request.current = undefined; receipt.current = undefined; setSent(false); }, children: t('listeningChooseAgain') })] }), !segments.length && _jsxs("div", { className: css.actions, children: [_jsx("p", { children: t('listeningWhole') }), openReview && _jsx(Button, { size: "sm", variant: "outline", onClick: openReview, children: t('listeningReviewSentences') })] }), !!segments.length && _jsxs("div", { className: css.actions, role: "group", "aria-label": t('listeningMode'), children: [_jsx(Button, { size: "sm", variant: whole ? 'outline' : 'primary', disabled: locked, "aria-pressed": !whole, onClick: () => chooseWhole(false), children: t('listeningSentenceMode') }), _jsx(Button, { size: "sm", variant: whole ? 'primary' : 'outline', disabled: locked, "aria-pressed": whole, onClick: () => chooseWhole(true), children: t('listeningWholeMode') })] }), _jsx("audio", { ref: player, className: css.tutoringAudio, controls: true, src: src, preload: "metadata", "aria-label": t('learningRecording'), loop: loop && !segment && !comparison, onPlay: event => { setPracticing(true); if (segment && (event.currentTarget.currentTime < segment.start || event.currentTarget.currentTime >= segment.end))
                    event.currentTarget.currentTime = segment.start; }, onTimeUpdate: event => {
                    if (!hidden && segment?.words?.length)
                        setTime(event.currentTarget.currentTime);
                    if (comparisonPhase.current)
                        return;
                    if (!segment || event.currentTarget.currentTime < segment.end)
                        return;
                    if (!loop)
                        event.currentTarget.pause();
                    event.currentTarget.currentTime = segment.start;
                } }), _jsxs("div", { className: css.actions + ' ' + css.listeningControls, children: [_jsxs("label", { children: [t('listeningSpeed'), _jsx("select", { value: speed, onChange: event => { const rate = Number(event.target.value); setSpeed(rate); if (player.current)
                                    player.current.playbackRate = rate; }, children: [0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => _jsxs("option", { value: rate, children: [rate, "\u00D7"] }, rate)) })] }), _jsx(Button, { size: "sm", variant: "outline", "aria-pressed": speed === 0.75, onClick: () => { const rate = speed === 0.75 ? 1 : 0.75; setSpeed(rate); if (player.current)
                            player.current.playbackRate = rate; }, children: t('listeningSlow') }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: loop, onChange: event => setLoop(event.target.checked) }), t('listeningLoop')] }), !!segments.length && !whole && _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: "outline", disabled: locked || index === 0, onClick: () => chooseSentence(index - 1), children: t('listeningPrevious') }), _jsxs("label", { children: [t('listeningSentence'), _jsx("select", { value: index, disabled: locked || (!!answer || !!recording) && !sent, onChange: event => chooseSentence(Number(event.target.value)), children: segments.map((item, number) => _jsxs("option", { value: number, children: [number + 1, " \u00B7 ", item.start, "\u2013", item.end, "s", completed.includes(item.id) ? ' ✓' : ''] }, item.id)) })] }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => setHidden(value => !value), children: t(hidden ? 'listeningShow' : 'listeningHide') })] })] }), pendingSwitch && _jsxs("div", { className: css.switchNotice, role: "alert", children: [_jsx("p", { children: t('listeningSwitchWarn') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => pendingSwitch.kind === 'whole' ? applyWhole(pendingSwitch.next) : applySentence(pendingSwitch.next), children: t('listeningSwitchConfirm') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => setPendingSwitch(undefined), children: t('listeningSwitchStay') })] })] }), segment && !hidden && !segment.words?.length && _jsxs(_Fragment, { children: [_jsx("div", { className: css.actions + ' ' + css.listeningControls, role: "group", "aria-label": t('reciteMaskGroup'), children: ['full', 'keywords', 'clue', 'blind'].map(mode => _jsx(Button, { size: "sm", variant: maskMode === mode ? 'primary' : 'outline', "aria-pressed": maskMode === mode, onClick: () => setMaskMode(mode), children: t(mode === 'full' ? 'reciteMaskFull' : mode === 'keywords' ? 'reciteMaskKeywords' : mode === 'clue' ? 'reciteMaskClue' : 'reciteMaskBlind') }, mode)) }), _jsx("p", { children: hasChineseText(segment.text)
                            ? (maskMode === 'full'
                                ? segment.text.split(/([，。！？；：、\n]+)/u).map((clause, number) => hasChineseText(clause)
                                    ? _jsx("button", { type: "button", className: css.word, "aria-pressed": speech.playingKey === segment.id + ':zh:' + number, onClick: () => { stopComparison(); player.current?.pause(); void speech.speak(segment.id + ':zh:' + number, clause.trim(), { language: 'zh' }); }, children: clause }, number)
                                    : clause)
                                : maskChineseRecitation(segment.text, maskMode))
                            : (maskMode === 'full'
                                ? segment.text.split(/([A-Za-z]+(?:['’][A-Za-z]+)*)/u).map((word, number) => /[a-z]/iu.test(word)
                                    ? _jsx("button", { type: "button", className: css.word, "aria-pressed": speech.playingKey === segment.id + ':' + number, onClick: () => { stopComparison(); player.current?.pause(); setPickedWord(word); setWordStatus(''); void speech.speak(segment.id + ':' + number, word, { language: 'en' }); }, children: word }, number)
                                    : word)
                                : maskRecitationText(segment.text, maskMode, 'english')) }), !hasChineseText(segment.text) && addVocabularyWord && pickedWord && validVocabularyTerm(pickedWord) && _jsxs("div", { className: css.actions + ' ' + css.listeningControls, children: [_jsx("strong", { children: pickedWord }), _jsx(Button, { size: "sm", variant: "outline", disabled: wordBusy, onClick: () => {
                                    setWordBusy(true);
                                    setWordStatus('');
                                    void addVocabularyWord(pickedWord, segment.text)
                                        .then(() => setWordStatus(t('listeningWordAdded').replace('{word}', pickedWord)))
                                        .catch(() => setWordStatus(t('listeningWordFailed')))
                                        .finally(() => setWordBusy(false));
                                }, children: t('listeningAddWord') }), wordStatus && _jsx("small", { role: "status", children: wordStatus })] })] }), speech.error && _jsx("p", { role: "alert", children: t('speechFailed') }), segment?.words?.length && !hidden ? _jsx("p", { className: css.words, "aria-label": t('listeningReference'), children: segment.words.map((word, number) => _jsx("button", { type: "button", className: time >= word.start && time < word.end ? css.wordActive : css.word, onClick: () => { if (player.current) {
                        player.current.currentTime = word.start;
                        void player.current.play().catch(() => { });
                    } }, children: word.text }, number)) }) : null, _jsxs("div", { className: css.listeningGroup, children: [_jsx("h3", { children: t('listeningStepListen') }), _jsxs("label", { className: css.editor, children: [t('listeningHeard'), _jsx("textarea", { maxLength: 8000, disabled: pending || !hydrated, value: answer, onChange: event => { setPendingSwitch(undefined); setPracticing(true); setAnswer(event.target.value); setSent(false); receipt.current = undefined; } })] })] }), _jsxs("div", { className: css.listeningGroup, children: [_jsx("h3", { children: t('listeningStepRead') }), _jsxs("div", { className: css.actions + ' ' + css.listeningControls, children: [_jsxs(Button, { size: "sm", variant: recordingNow ? 'primary' : 'outline', disabled: checking || pending || asking || !hydrated || stale, onClick: () => { void record(); }, children: [recordingNow && _jsx("span", { className: css.recordingDot, "aria-hidden": "true" }), recordingNow ? t('listeningRecordingActive').replace('{time}', formatClock(recordingSeconds)) : t(asking ? 'listeningRequesting' : 'listeningRecord')] }), _jsxs("label", { children: [t('listeningUpload'), _jsx("input", { type: "file", accept: "audio/webm,audio/ogg,audio/mp4,audio/wav,audio/mpeg,.m4a", disabled: locked, onChange: event => {
                                            const file = event.target.files?.[0];
                                            event.target.value = '';
                                            if (!file)
                                                return;
                                            setError('');
                                            setAsking(true);
                                            setPendingSwitch(undefined);
                                            void readRecording(file).then(value => { if (alive.current) {
                                                replaceRecording(value);
                                                setLostRecording(false);
                                                setSent(false);
                                                receipt.current = undefined;
                                            } }).catch(() => { if (alive.current)
                                                setError(t('listeningFileFailed')); }).finally(() => { if (alive.current)
                                                setAsking(false); });
                                        } })] }), segment && checkReading && _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: autoCheck, onChange: event => setAutoCheck(event.target.checked) }), t('listeningAutoCheck')] })] }), recording && _jsxs(_Fragment, { children: [_jsx("audio", { ref: mine, className: css.tutoringAudio, controls: true, src: `data:${recording.mediaType};base64,${recording.data}`, "aria-label": t('listeningReplay') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: locked, onClick: () => { replaceRecording(undefined); setSent(false); receipt.current = undefined; }, children: t('listeningDiscard') }), _jsx(Button, { size: "sm", variant: "outline", disabled: locked && !comparison, onClick: compareRecording, children: t(comparison ? 'listeningABStop' : 'listeningAB') }), comparison && _jsx("p", { role: "status", children: t(comparison === 'original' ? 'listeningABOriginal' : 'listeningABMine') })] }), previous && _jsx("audio", { className: css.tutoringAudio, controls: true, src: `data:${previous.mediaType};base64,${previous.data}`, "aria-label": t('rrPrevious') }), recording && segment && checkReading && _jsx(ReadingReview, { input: { source: { kind: 'listening', requestId, segmentId: segment.id, transcriptRevision: transcript.revision }, answer: '', recording }, check: checkReading, checking: setChecking, auto: autoCheck, confirm: value => { setReview(value); setSent(false); receipt.current = undefined; }, disabled: locked || sent, t: t }, recordingVersion)] }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: sent ? 'outline' : 'primary', disabled: locked || sent || (!answer.trim() && !recording), onClick: () => {
                            if (busy.current)
                                return;
                            setPracticing(true);
                            const input = { source: { kind: 'listening', requestId, segmentId: segment?.id ?? '', transcriptRevision: transcript?.revision ?? 0 }, answer: answer.trim(), ...(recording ? { recording } : {}), ...(review ? { readingReview: review } : {}) };
                            const payload = JSON.stringify(input);
                            if (request.current?.payload !== payload)
                                request.current = { payload, id: crypto.randomUUID() };
                            receipt.current = request.current.id;
                            if (storageKey) {
                                try {
                                    saveListeningDraft(storageKey, { revision: transcript?.revision ?? 0, index, scope, answer, completed, wholeCount, countedReceipt: counted.current, hadRecording: !!recording, receipt: request.current.id, ...(!recording ? { request: request.current } : {}) });
                                }
                                catch {
                                    setDraftError(true);
                                }
                            }
                            busy.current = true;
                            setPending(true);
                            setError('');
                            void submit(input, request.current.id).then(() => { if (alive.current) {
                                setSent(true);
                                markSubmitted(receipt.current);
                                onSubmitted?.();
                            } }).catch(reason => { if (alive.current)
                                setError(reason instanceof Error ? reason.message : t('tutoringFailed')); }).finally(() => { busy.current = false; if (alive.current)
                                setPending(false); });
                        }, children: t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend') }), segment && index < segments.length - 1 && _jsx(Button, { size: "sm", variant: sent ? 'primary' : 'outline', disabled: !sent || locked, onClick: () => chooseSentence(index + 1), children: t('listeningNext') })] }), sent && _jsx("p", { role: "status", children: t('tutoringSaved') }), sent && _jsxs("section", { className: css.compare, "aria-label": t('listeningCompare'), children: [_jsx("h3", { children: t('listeningCompareTitle') }), _jsx("p", { children: t(hasChineseText(reference) ? 'reciteDisclaimer' : 'listeningCompareHelp') }), reference ? _jsxs(_Fragment, { children: [_jsx("div", { className: css.actions + ' ' + css.listeningControls, children: _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: ignorePunctuation, onChange: event => setIgnorePunctuation(event.target.checked) }), t('reciteIgnorePunct')] }) }), _jsxs("label", { children: [t('listeningReference'), _jsx("p", { children: reference })] }), _jsxs("label", { children: [t('listeningMyAnswer'), _jsx("p", { children: answer || (recording ? t('recentRecording') : '') })] }), _jsx("p", { "aria-label": t('listeningCompare'), children: diffLearnerText(reference, answer, { ignorePunctuation }).map((part, number) => part.added ? _jsx("ins", { children: part.value }, number) : part.removed ? _jsx("del", { children: part.value }, number) : _jsx("span", { children: part.value }, number)) })] }) : _jsx("p", { children: t('listeningNoReference') })] }), storageKey && _jsx("p", { className: css.listeningMeta, children: t('listeningDraftLocal') }), error && _jsx("p", { role: "alert", children: error })] });
}
//# sourceMappingURL=listening-practice.js.map