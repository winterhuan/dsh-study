import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { TextDiffView } from "./client-utils.js";
import { ReadingReview } from "./reading-review.js";
import { readRecording } from "./recording.js";
import { diffLearnerText } from "./text-diff.js";
import { formatRecordingClock } from "./use-audio-recorder.js";
import css from './learning.module.css';
const MASK_MODES = ['full', 'keywords', 'clue', 'blind'];
const MASK_KEYS = { full: 'reciteMaskFull', keywords: 'reciteMaskKeywords', clue: 'reciteMaskClue', blind: 'reciteMaskBlind' };
/** Unsaved work confirmation banner displayed before switching sentences or playback modes. */
export function UnsavedSwitchNotice({ onConfirm, onStay, t }) {
    return _jsxs("div", { className: css.switchNotice, role: "alert", children: [_jsx("p", { children: t('listeningSwitchWarn') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: onConfirm, children: t('listeningSwitchConfirm') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: onStay, children: t('listeningSwitchStay') })] })] });
}
/** Four-level recitation mask selector with optional trailing controls inside the same group. */
export function MaskModeGroup({ maskMode, onChange, children, t }) {
    return _jsxs("div", { className: css.actions + ' ' + css.listeningControls, role: "group", "aria-label": t('reciteMaskGroup'), children: [MASK_MODES.map(mode => _jsx(Button, { size: "sm", variant: maskMode === mode ? 'primary' : 'outline', "aria-pressed": maskMode === mode, onClick: () => onChange(mode), children: t(MASK_KEYS[mode]) }, mode)), children] });
}
/** Shared microphone record, audio file upload, replay/discard and local ReadingReview group. */
export function VoiceCapturePanel({ heading, recordingNow, recordingSeconds, asking, setAsking, alive, recordDisabled, locked, onToggleRecord, onBeforeUpload, onUploaded, onError, recording, previous, recordingVersion, audioRef, onDiscard, extraReplayControls, checkReading, canAutoCheck, reviewInput, autoCheck, onAutoCheckChange, onCheckingChange, onConfirmReview, reviewDisabled, t }) {
    return _jsxs("div", { className: css.listeningGroup, children: [_jsx("h3", { children: heading }), _jsxs("div", { className: css.actions + ' ' + css.listeningControls, children: [_jsxs(Button, { size: "sm", variant: recordingNow ? 'primary' : 'outline', disabled: recordDisabled, onClick: onToggleRecord, children: [recordingNow && _jsx("span", { className: css.recordingDot, "aria-hidden": "true" }), recordingNow ? t('listeningRecordingActive').replace('{time}', formatRecordingClock(recordingSeconds)) : t(asking ? 'listeningRequesting' : 'listeningRecord')] }), _jsxs("label", { children: [t('listeningUpload'), _jsx("input", { type: "file", accept: "audio/webm,audio/ogg,audio/mp4,audio/wav,audio/mpeg,.m4a", disabled: locked, onChange: event => {
                                    const file = event.target.files?.[0];
                                    event.target.value = '';
                                    if (!file)
                                        return;
                                    onError('');
                                    setAsking(true);
                                    onBeforeUpload();
                                    void readRecording(file).then(value => { if (alive.current)
                                        onUploaded(value); }).catch(() => { if (alive.current)
                                        onError(t('listeningFileFailed')); }).finally(() => { if (alive.current)
                                        setAsking(false); });
                                } })] }), canAutoCheck && _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: autoCheck, onChange: event => onAutoCheckChange(event.target.checked) }), t('listeningAutoCheck')] })] }), recording && _jsxs(_Fragment, { children: [_jsx("audio", { ref: audioRef, className: css.tutoringAudio, controls: true, src: `data:${recording.mediaType};base64,${recording.data}`, "aria-label": t('listeningReplay') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: locked, onClick: onDiscard, children: t('listeningDiscard') }), extraReplayControls] }), previous && _jsx("audio", { className: css.tutoringAudio, controls: true, src: `data:${previous.mediaType};base64,${previous.data}`, "aria-label": t('rrPrevious') }), recording && reviewInput && checkReading && _jsx(ReadingReview, { input: reviewInput, check: checkReading, checking: onCheckingChange, auto: autoCheck, confirm: onConfirmReview, disabled: reviewDisabled, t: t }, recordingVersion)] });
}
/** Post-submit reference-vs-answer diff comparison block shared by listening and recitation practice. */
export function PracticeCompareSection({ title, disclaimer, reference, answer, hasRecording, ignorePunctuation, onIgnorePunctuationChange, diffClassName, requireAnswerForDiff = false, t }) {
    return _jsxs("section", { className: css.compare, "aria-label": t('listeningCompare'), children: [_jsx("h3", { children: title }), _jsx("p", { children: disclaimer }), reference ? _jsxs(_Fragment, { children: [_jsx("div", { className: css.actions + ' ' + css.listeningControls, children: _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: ignorePunctuation, onChange: event => onIgnorePunctuationChange(event.target.checked) }), t('reciteIgnorePunct')] }) }), _jsxs("label", { children: [t('listeningReference'), _jsx("p", { children: reference })] }), _jsxs("label", { children: [t('listeningMyAnswer'), _jsx("p", { children: answer || (hasRecording ? t('recentRecording') : '') })] }), (!requireAnswerForDiff || answer.trim()) && _jsx("p", { className: diffClassName, "aria-label": t('listeningCompare'), children: _jsx(TextDiffView, { parts: diffLearnerText(reference, answer, { ignorePunctuation }) }) })] }) : _jsx("p", { children: t('listeningNoReference') })] });
}
//# sourceMappingURL=voice-capture-panel.js.map