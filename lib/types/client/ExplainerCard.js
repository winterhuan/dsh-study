import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Keyed toolview for `study_explainer`: renders a HyperFrames-compatible animated
 * micro-lesson / step-by-step slideshow inside `<iframe sandbox="allow-scripts">`
 * with fragment stepping, branching hotspots, timeline scrubbing, synchronized
 * Student TTS narration, fullscreen cinema modal, and standalone HTML export.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { buildExplainerSteps, explainerMetaFrom, } from "../explainer-meta.js";
import { useTextSpeaker } from "../student/client/english-speech.js";
import { buildExplainerDoc, EXPLAINER_READY_EVENT_TYPE, EXPLAINER_SEEK_EVENT_TYPE, } from "./shell.js";
import cardCss from './teaching-card.module.css';
import css from './explainer-card.module.css';
const SPEEDS = [0.75, 1, 1.25];
function firstResultLine(content, fallback) {
    for (const block of content) {
        if (block.type === 'text' && typeof block.text === 'string' && block.text.length > 0) {
            const newline = block.text.indexOf('\n');
            return newline === -1 ? block.text : block.text.slice(0, newline);
        }
    }
    return fallback;
}
function formatClock(seconds) {
    const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const mins = Math.floor(safe / 60);
    const secs = Math.floor(safe % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadExplainerHtml(title, html) {
    const safeName = title.replace(/[\\/:*?"<>|]/gu, '-').trim() || 'study-explainer';
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeName}.html`);
}
function base64ToBlob(base64, mediaType) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++)
        bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mediaType });
}
function StageFrame({ meta, callId, stageToken, time, activeSceneId, hotspots, onHotspot, }) {
    const frameRef = useRef(null);
    const doc = useMemo(() => buildExplainerDoc(meta.html, callId, stageToken, meta.width, meta.height), [meta.html, meta.width, meta.height, callId, stageToken]);
    const latestRef = useRef({ time, activeSceneId });
    latestRef.current = { time, activeSceneId };
    const postSeek = useCallback((nextTime, nextSceneId) => {
        frameRef.current?.contentWindow?.postMessage({
            type: EXPLAINER_SEEK_EVENT_TYPE,
            token: stageToken,
            time: nextTime,
            activeSceneId: nextSceneId,
        }, '*');
    }, [stageToken]);
    useEffect(() => {
        postSeek(time, activeSceneId);
    }, [time, activeSceneId, postSeek]);
    useEffect(() => {
        const onMessage = (event) => {
            const data = event.data;
            if (typeof data !== 'object' || data === null)
                return;
            const payload = data;
            if (payload.type === EXPLAINER_READY_EVENT_TYPE && payload.token === stageToken) {
                postSeek(latestRef.current.time, latestRef.current.activeSceneId);
            }
        };
        addEventListener('message', onMessage);
        return () => removeEventListener('message', onMessage);
    }, [stageToken, postSeek]);
    const regionHotspots = hotspots.filter(item => item.region !== undefined);
    const trayHotspots = hotspots.filter(item => item.region === undefined);
    return (_jsxs("div", { className: css.stageWrap, style: { aspectRatio: `${meta.width} / ${meta.height}` }, children: [_jsx("iframe", { ref: frameRef, "data-openmaic-call": callId, sandbox: "allow-scripts", referrerPolicy: "no-referrer", title: meta.title, srcDoc: doc, className: css.frame }), regionHotspots.map(hotspot => (_jsx("button", { type: "button", className: css.hotspotRegion, style: {
                    left: `${hotspot.region.x}%`,
                    top: `${hotspot.region.y}%`,
                    width: `${hotspot.region.w}%`,
                    height: `${hotspot.region.h}%`,
                }, onClick: () => onHotspot(hotspot), children: hotspot.label }, hotspot.id))), trayHotspots.length > 0 && (_jsx("div", { className: css.hotspotTray, children: trayHotspots.map(hotspot => (_jsx("button", { type: "button", className: css.hotspotPill, onClick: () => onHotspot(hotspot), children: hotspot.label }, hotspot.id))) }))] }));
}
/** Reusable animated explainer player accepting a validated ExplainerMeta. */
export function ExplainerPlayer({ meta, callId, t, synthesizeSpeech, exportMp4, hideExpand = false, }) {
    const mainSteps = useMemo(() => buildExplainerSteps(meta.scenes, meta.manifest.slides), [meta.scenes, meta.manifest.slides]);
    const [branchId, setBranchId] = useState(null);
    const [returnStepIndex, setReturnStepIndex] = useState(0);
    const [stepIndex, setStepIndex] = useState(0);
    const [currentTime, setCurrentTime] = useState(() => mainSteps[0]?.time ?? 0);
    const [playing, setPlaying] = useState(false);
    const [speedIndex, setSpeedIndex] = useState(1);
    const [voiceEnabled, setVoiceEnabled] = useState(true);
    const [expanded, setExpanded] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const [exportedVideo, setExportedVideo] = useState(null);
    const exportControllerRef = useRef(null);
    const speed = SPEEDS[speedIndex] ?? 1;
    const activeSequence = useMemo(() => (branchId ? meta.manifest.slideSequences.find(seq => seq.id === branchId) : undefined), [branchId, meta.manifest.slideSequences]);
    const steps = useMemo(() => (activeSequence ? buildExplainerSteps(meta.scenes, activeSequence.slides) : mainSteps), [activeSequence, meta.scenes, mainSteps]);
    const activeStep = steps[Math.min(stepIndex, Math.max(0, steps.length - 1))];
    const trackMin = steps[0]?.sceneStart ?? 0;
    const trackMax = steps[steps.length - 1]?.sceneEnd ?? meta.duration;
    const speaker = useTextSpeaker(synthesizeSpeech);
    const speakerRef = useRef(speaker);
    speakerRef.current = speaker;
    const rafRef = useRef(null);
    const playTokenRef = useRef(0);
    const cancelAnimation = useCallback(() => {
        if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
    }, []);
    const stopPlayback = useCallback(() => {
        playTokenRef.current += 1;
        cancelAnimation();
        setPlaying(false);
        speakerRef.current.stop();
    }, [cancelAnimation]);
    useEffect(() => () => {
        cancelAnimation();
        speakerRef.current.stop();
        exportControllerRef.current?.abort();
    }, [cancelAnimation]);
    useEffect(() => {
        const url = exportedVideo?.objectUrl;
        return () => { if (url)
            URL.revokeObjectURL(url); };
    }, [exportedVideo?.objectUrl]);
    const handleExportMp4 = useCallback(async () => {
        if (!exportMp4 || exporting)
            return;
        exportControllerRef.current?.abort();
        const ctrl = new AbortController();
        exportControllerRef.current = ctrl;
        setExporting(true);
        setExportError('');
        try {
            const reply = await exportMp4({
                title: meta.title,
                html: meta.html,
                fps: 24,
                includeAudio: voiceEnabled,
                saveToWorkspace: true,
            }, ctrl.signal);
            if (ctrl.signal.aborted)
                return;
            let objectUrl;
            if (reply.data) {
                const blob = base64ToBlob(reply.data, reply.mediaType);
                objectUrl = URL.createObjectURL(blob);
                downloadBlob(blob, reply.filename);
            }
            setExportedVideo({ reply, objectUrl });
        }
        catch (reason) {
            if (!ctrl.signal.aborted) {
                setExportError(reason instanceof Error ? reason.message : t('explainerExportMp4Failed'));
            }
        }
        finally {
            if (exportControllerRef.current === ctrl) {
                exportControllerRef.current = null;
                setExporting(false);
            }
        }
    }, [exportMp4, exporting, meta.title, meta.html, voiceEnabled, t]);
    const animateRange = useCallback((from, to, playbackSpeed, token) => {
        cancelAnimation();
        const delta = to - from;
        if (Math.abs(delta) < 0.01) {
            setCurrentTime(to);
            return Promise.resolve(playTokenRef.current === token);
        }
        const durationMs = Math.min(Math.max((Math.abs(delta) / playbackSpeed) * 1000, 220), 4000);
        const startWall = performance.now();
        return new Promise(resolve => {
            const tick = (now) => {
                if (playTokenRef.current !== token) {
                    rafRef.current = null;
                    resolve(false);
                    return;
                }
                const progress = Math.min(1, (now - startWall) / durationMs);
                setCurrentTime(from + delta * progress);
                if (progress < 1) {
                    rafRef.current = requestAnimationFrame(tick);
                }
                else {
                    rafRef.current = null;
                    resolve(true);
                }
            };
            rafRef.current = requestAnimationFrame(tick);
        });
    }, [cancelAnimation]);
    const goToStep = useCallback((nextIndex, opts) => {
        const clamped = Math.max(0, Math.min(steps.length - 1, nextIndex));
        const target = steps[clamped];
        if (!target)
            return;
        playTokenRef.current += 1;
        const token = playTokenRef.current;
        cancelAnimation();
        setPlaying(false);
        speakerRef.current.stop();
        setStepIndex(clamped);
        if (opts?.animate !== false && target.time > target.fromTime + 0.02) {
            void animateRange(target.fromTime, target.time, speed, token);
        }
        else {
            setCurrentTime(target.time);
        }
        if (opts?.speak && voiceEnabled && target.narration) {
            void speakerRef.current.speak(`${callId}:step:${branchId ?? 'main'}:${clamped}`, target.narration, {
                language: target.speakLanguage,
                slow: speed < 0.9,
            });
        }
    }, [steps, cancelAnimation, animateRange, speed, voiceEnabled, callId, branchId]);
    const startContinuousPlay = useCallback(async () => {
        if (steps.length === 0)
            return;
        playTokenRef.current += 1;
        const token = playTokenRef.current;
        cancelAnimation();
        speakerRef.current.stop();
        setPlaying(true);
        const startIndex = stepIndex >= steps.length - 1 ? 0 : stepIndex;
        for (let idx = startIndex; idx < steps.length; idx++) {
            if (playTokenRef.current !== token)
                return;
            const step = steps[idx];
            setStepIndex(idx);
            const finished = await animateRange(step.fromTime, step.time, speed, token);
            if (!finished || playTokenRef.current !== token)
                return;
            if (voiceEnabled && step.narration) {
                await speakerRef.current.speak(`${callId}:play:${branchId ?? 'main'}:${idx}`, step.narration, {
                    language: step.speakLanguage,
                    slow: speed < 0.9,
                    waitForEnd: true,
                });
                if (playTokenRef.current !== token)
                    return;
            }
            else if (idx < steps.length - 1) {
                await new Promise(resolve => {
                    const timer = setTimeout(resolve, Math.round(900 / speed));
                    const check = setInterval(() => {
                        if (playTokenRef.current !== token) {
                            clearTimeout(timer);
                            clearInterval(check);
                            resolve();
                        }
                    }, 80);
                    setTimeout(() => clearInterval(check), Math.round(950 / speed));
                });
                if (playTokenRef.current !== token)
                    return;
            }
        }
        if (playTokenRef.current === token)
            setPlaying(false);
    }, [steps, stepIndex, cancelAnimation, animateRange, speed, voiceEnabled, callId, branchId]);
    const enterHotspot = useCallback((hotspot) => {
        const seq = meta.manifest.slideSequences.find(item => item.id === hotspot.target);
        if (!seq)
            return;
        stopPlayback();
        if (!branchId)
            setReturnStepIndex(stepIndex);
        const branchSteps = buildExplainerSteps(meta.scenes, seq.slides);
        setBranchId(seq.id);
        setStepIndex(0);
        const first = branchSteps[0];
        if (first) {
            const token = ++playTokenRef.current;
            if (first.time > first.fromTime + 0.02) {
                void animateRange(first.fromTime, first.time, speed, token);
            }
            else {
                setCurrentTime(first.time);
            }
            if (voiceEnabled && first.narration) {
                void speakerRef.current.speak(`${callId}:branch:${seq.id}:0`, first.narration, {
                    language: first.speakLanguage,
                    slow: speed < 0.9,
                });
            }
        }
    }, [meta.manifest.slideSequences, meta.scenes, stopPlayback, branchId, stepIndex, animateRange, speed, voiceEnabled, callId]);
    const exitBranch = useCallback(() => {
        stopPlayback();
        setBranchId(null);
        const clamped = Math.max(0, Math.min(mainSteps.length - 1, returnStepIndex));
        setStepIndex(clamped);
        const target = mainSteps[clamped];
        if (target)
            setCurrentTime(target.time);
    }, [stopPlayback, mainSteps, returnStepIndex]);
    const handleScrub = useCallback((nextTime) => {
        stopPlayback();
        setCurrentTime(nextTime);
        const matching = steps.findIndex(step => nextTime >= step.fromTime - 0.02 && nextTime <= step.time + 0.02);
        if (matching !== -1) {
            setStepIndex(matching);
            return;
        }
        const byScene = steps.findIndex(step => nextTime >= step.sceneStart - 0.02 && nextTime <= step.sceneEnd + 0.02);
        if (byScene !== -1)
            setStepIndex(byScene);
    }, [stopPlayback, steps]);
    const handleKeyDown = useCallback((event) => {
        const target = event.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON'))
            return;
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            if (stepIndex < steps.length - 1)
                goToStep(stepIndex + 1, { speak: true });
        }
        else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            if (stepIndex > 0)
                goToStep(stepIndex - 1, { speak: true });
        }
        else if (event.key === ' ') {
            event.preventDefault();
            if (playing)
                stopPlayback();
            else
                void startContinuousPlay();
        }
        else if (event.key === 'Backspace' && branchId) {
            event.preventDefault();
            exitBranch();
        }
    }, [stepIndex, steps.length, goToStep, playing, stopPlayback, startContinuousPlay, branchId, exitBranch]);
    const stepLabel = t('explainerStepProgress')
        .replace('{n}', String(Math.min(stepIndex + 1, Math.max(1, steps.length))))
        .replace('{total}', String(Math.max(1, steps.length)));
    const renderControls = (stageToken) => (_jsxs(_Fragment, { children: [_jsxs("div", { className: css.header, children: [_jsx("span", { className: css.title, children: meta.title }), _jsxs("span", { className: css.badge, children: [stepLabel, activeStep?.label ? ` · ${activeStep.label}` : ''] }), activeSequence && (_jsxs(_Fragment, { children: [_jsxs("span", { className: css.branchBadge, children: [t('explainerBranch'), ": ", activeSequence.label] }), _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: exitBranch, children: t('explainerBackMain') })] })), _jsxs("div", { className: css.actions, children: [_jsxs(Button, { type: "button", size: "sm", variant: "ghost", onClick: () => setSpeedIndex(i => (i + 1) % SPEEDS.length), "aria-label": t('explainerSpeed'), children: [speed, "x"] }), _jsx(Button, { type: "button", size: "sm", variant: voiceEnabled ? 'outline' : 'ghost', onClick: () => {
                                    if (voiceEnabled)
                                        speaker.stop();
                                    setVoiceEnabled(prev => !prev);
                                }, children: t(voiceEnabled ? 'explainerVoiceOn' : 'explainerVoiceOff') }), _jsx(Button, { type: "button", size: "sm", variant: "ghost", onClick: () => downloadExplainerHtml(meta.title, meta.html), children: t('explainerExportHtml') }), exportMp4 && (exporting ? (_jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => exportControllerRef.current?.abort(), children: t('explainerExportMp4Cancel') })) : (_jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => void handleExportMp4(), children: t('explainerExportMp4') }))), !hideExpand && stageToken === callId && (_jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setExpanded(true), children: t('openmaicExpand') }))] })] }), _jsx(StageFrame, { meta: meta, callId: callId, stageToken: stageToken, time: currentTime, activeSceneId: activeStep?.sceneId, hotspots: activeStep?.hotspots ?? [], onHotspot: enterHotspot }), _jsxs("div", { className: css.controls, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: stepIndex <= 0, onClick: () => goToStep(stepIndex - 1, { speak: true }), children: t('explainerPrevStep') }), _jsx(Button, { type: "button", size: "sm", variant: "primary", onClick: () => {
                            if (playing)
                                stopPlayback();
                            else
                                void startContinuousPlay();
                        }, children: t(playing ? 'explainerPause' : 'explainerPlay') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: stepIndex >= steps.length - 1, onClick: () => goToStep(stepIndex + 1, { speak: true }), children: t('explainerNextStep') }), _jsxs("div", { className: css.scrubberWrap, children: [_jsx("input", { type: "range", className: css.scrubber, "aria-label": t('explainerTimeline'), min: trackMin, max: Math.max(trackMax, trackMin + 0.1), step: 0.05, value: Math.max(trackMin, Math.min(trackMax, currentTime)), onChange: event => handleScrub(Number(event.target.value)) }), _jsxs("span", { className: css.clock, children: [formatClock(currentTime - trackMin), " / ", formatClock(trackMax - trackMin)] })] })] }), activeStep?.narration && (_jsxs("div", { className: css.subtitleBar, role: "status", "aria-live": "polite", children: [_jsx("p", { className: css.subtitleText, children: activeStep.narration }), _jsx(Button, { type: "button", size: "sm", variant: "ghost", onClick: () => {
                            void speaker.speak(`${callId}:manual:${branchId ?? 'main'}:${stepIndex}`, activeStep.narration, {
                                language: activeStep.speakLanguage,
                                slow: speed < 0.9,
                            });
                        }, children: speaker.playingKey ? t('speechStop') : t('explainerReadStep') })] })), exporting && (_jsx("div", { className: css.exportNotice, role: "status", children: t('explainerExportMp4Working') })), exportError && (_jsx("div", { className: css.exportError, role: "alert", children: exportError })), exportedVideo && (_jsxs("div", { className: css.exportNotice, children: [_jsxs("div", { className: css.exportRow, children: [_jsxs("span", { children: [t('explainerExportMp4Done')
                                        .replace('{sec}', String(exportedVideo.reply.durationSec))
                                        .replace('{kb}', String(Math.max(1, Math.round(exportedVideo.reply.bytes / 1024)))), exportedVideo.reply.savedPath ? ` · ${exportedVideo.reply.savedPath}` : ''] }), exportedVideo.reply.data && (_jsx(Button, { type: "button", size: "sm", variant: "ghost", onClick: () => downloadBlob(base64ToBlob(exportedVideo.reply.data, exportedVideo.reply.mediaType), exportedVideo.reply.filename), children: t('explainerExportMp4Again') }))] }), exportedVideo.objectUrl && (_jsx("video", { className: css.exportVideo, controls: true, src: exportedVideo.objectUrl }))] }))] }));
    return (_jsxs("div", { className: css.card, tabIndex: 0, onKeyDown: handleKeyDown, "aria-label": meta.title, children: [renderControls(callId), !hideExpand && (_jsx(Modal, { open: expanded, onClose: () => setExpanded(false), title: meta.title, closeLabel: t('openmaicClose'), className: cardCss.modal, children: _jsx("div", { className: css.modalBody, children: renderControls(`${callId}:modal`) }) }))] }));
}
/** Keyed toolview for `study_explainer`. */
export function ExplainerCard({ callId, block, t, synthesizeSpeech, exportMp4, }) {
    if (!('kind' in block)) {
        return _jsx("div", { className: css.header, children: t('explainerGenerating') });
    }
    if (block.isError) {
        return _jsxs("div", { className: css.header, children: [t('explainerBrand'), " \u00B7 ", firstResultLine(block.content, t('explainerFailed'))] });
    }
    const meta = explainerMetaFrom(block.meta);
    if (!meta) {
        return _jsx("div", { className: css.header, children: firstResultLine(block.content, t('explainerFailed')) });
    }
    return _jsx(ExplainerPlayer, { meta: meta, callId: callId, t: t, synthesizeSpeech: synthesizeSpeech, exportMp4: exportMp4 });
}
//# sourceMappingURL=ExplainerCard.js.map