import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Interactive learning companion stage supporting bottom-right/bottom-left floating dock, drag repositioning, and sidebar embedding. */
import { Component, Suspense, lazy, useEffect, useLayoutEffect, useSyncExternalStore, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, IconChevronDownOutlineRegular, IconEllipsisOutlineRegular, IconSpeakerOutlineRegular, IconStopFillRegular, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { SvgCompanionAvatar } from "./avatar-svg.js";
import { getCompanionLastSpokenTurn, readCompanionBus, readCompanionPrefs, setCompanionLastSpokenTurn, subscribeCompanionBus, updateCompanionPrefs, companionAudioState, onCompanionInterrupt, isCompanionExamQuiet, } from "./companion-bus.js";
import { useCompanionDock } from "./companion-dock.js";
import { deriveCompanionGuide } from "./companion-guide.js";
import { createCompanionSpeechPlayer } from "./speech-player.js";
import css from './companion.module.css';
const LazyThreeCompanionAvatar = lazy(() => import("./avatar-3d.js").then(mod => ({ default: mod.ThreeCompanionAvatar })));
class AvatarChunkBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch() { this.props.onError(); }
    render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
const CHARACTERS = ['teacher', 'otter', 'fox', 'astronaut'];
const PLACEMENTS = ['auto', 'bottom-right', 'bottom-left', 'sidebar'];
const CHARACTER_LABELS = {
    teacher: 'compCharTeacher',
    otter: 'compCharOtter',
    fox: 'compCharFox',
    astronaut: 'compCharAstronaut',
};
const PLACEMENT_LABELS = {
    auto: 'compAuto',
    'bottom-right': 'compPlaceRight',
    'bottom-left': 'compPlaceLeft',
    sidebar: 'compPlaceSidebar',
};
function defaultCharacterForTheme(theme) {
    if (theme === 'ocean')
        return 'otter';
    if (theme === 'forest')
        return 'fox';
    if (theme === 'space')
        return 'astronaut';
    return 'teacher';
}
/** Persistent, collapsible companion stage driving 3D/2D avatars, lip-sync, drag positioning and next-step actions.
 * @param props - Session signals, workbench context, optional host TTS callback and localized copy.
 * @returns Companion stage or compact collapsed bar.
 */
export function CompanionStage({ sessionId, visible, working, floating = false, rewardTheme, pendingRewards, showOnboarding, inProgressExamTitle, resumeListeningSentence, resumeRecitationSentence, recommendedTopicTitle, readyCourseTitle, synthesize, renderer, onAction, busy, targetKey, resumeTitle, onInlineAction, t, }) {
    const prefs = useSyncExternalStore(subscribeCompanionBus, readCompanionPrefs);
    const bus = useSyncExternalStore(subscribeCompanionBus, () => readCompanionBus(sessionId));
    const audio = useSyncExternalStore(subscribeCompanionBus, companionAudioState);
    const quiet = useSyncExternalStore(subscribeCompanionBus, isCompanionExamQuiet);
    const [settings, setSettings] = useState(false);
    const [dialog, setDialog] = useState(false);
    const [narrow, setNarrow] = useState(() => window.innerWidth < 640);
    const [typing, setTyping] = useState(false);
    const [playback, setPlayback] = useState();
    const playbackId = useRef(0);
    const [mouthOpen, setMouthOpen] = useState(0);
    const [speaking, setSpeaking] = useState(false);
    const [engine, setEngine] = useState(undefined);
    const [speechError, setSpeechError] = useState('');
    const [pulseMood, setPulseMood] = useState(undefined);
    const [dragOffset, setDragOffset] = useState(undefined);
    const [avatar3dReady, setAvatar3dReady] = useState(false);
    const [avatar3dFallback, setAvatar3dFallback] = useState(false);
    const stageRef = useRef(null);
    const dragAnchor = useRef(undefined);
    const playerRef = useRef(undefined);
    const mouthOpenRef = useRef(0);
    const lastMouthSync = useRef(0);
    const synthesizeRef = useRef(synthesize);
    synthesizeRef.current = synthesize;
    const character = prefs.character ?? defaultCharacterForTheme(rewardTheme);
    const { autoSpeak, rate, renderMode, placement } = prefs;
    const compact = prefs.collapsed || narrow || (floating && (typing || placement === 'auto'));
    const { blocked, slot } = useCompanionDock(stageRef, floating, placement === 'bottom-left', compact, dragOffset ?? { x: prefs.offsetX, y: prefs.offsetY });
    const collapsed = !dialog && (compact || (floating && blocked));
    const muted = quiet || !visible || collapsed || bus.listening || audio !== 'free';
    const mood = speaking ? 'speaking' : undefined;
    const direct3dMouthRef = useRef(false);
    direct3dMouthRef.current = !renderer && !collapsed && renderMode === '3d' && avatar3dReady && !avatar3dFallback;
    useEffect(() => {
        if (renderMode !== '3d') {
            setAvatar3dReady(false);
            setAvatar3dFallback(false);
        }
    }, [renderMode]);
    useEffect(() => {
        const resize = () => setNarrow((window.visualViewport?.width ?? window.innerWidth) < 640);
        const focus = (event) => {
            const node = event.target;
            if (!(node instanceof HTMLElement) || node.closest('[role=dialog]'))
                return;
            setTyping(event.type === 'focusin' && node.matches('textarea,input:not([type=checkbox]),[contenteditable=true]'));
        };
        window.addEventListener('resize', resize);
        window.visualViewport?.addEventListener('resize', resize);
        document.addEventListener('focusin', focus);
        document.addEventListener('focusout', focus);
        return () => {
            window.removeEventListener('resize', resize);
            window.visualViewport?.removeEventListener('resize', resize);
            document.removeEventListener('focusin', focus);
            document.removeEventListener('focusout', focus);
        };
    }, []);
    useEffect(() => {
        const signal = bus.signal;
        const remaining = signal ? signal.at + 2400 - Date.now() : 0;
        if (!signal || remaining <= 0) {
            setPulseMood(undefined);
            return;
        }
        setPulseMood(signal.mood);
        const timer = window.setTimeout(() => setPulseMood(undefined), remaining);
        return () => window.clearTimeout(timer);
    }, [bus.signal]);
    useLayoutEffect(() => {
        const player = createCompanionSpeechPlayer({
            synthesize: (request, signal) => synthesizeRef.current ? synthesizeRef.current(request, signal) : Promise.resolve({ mode: 'browser' }),
            onMouth: value => {
                mouthOpenRef.current = value;
                if (direct3dMouthRef.current)
                    return;
                const now = performance.now();
                if (value === 0 || now - lastMouthSync.current >= 50) {
                    lastMouthSync.current = now;
                    setMouthOpen(value);
                }
            },
            onPlaying: setSpeaking,
            onEngine: setEngine,
            onError: message => setSpeechError(message),
        });
        playerRef.current = player;
        const unsubscribe = onCompanionInterrupt(stop);
        return () => { unsubscribe(); playbackId.current++; player.dispose(); playerRef.current = undefined; };
    }, [sessionId]);
    function stop() {
        playbackId.current++;
        playerRef.current?.stop();
        setPlayback(undefined);
    }
    function play(source, text) {
        if (muted || companionAudioState() !== 'free' || isCompanionExamQuiet() || !playerRef.current)
            return;
        setSpeechError('');
        const id = ++playbackId.current;
        setPlayback(source);
        void playerRef.current.play(text, rate).finally(() => {
            if (id === playbackId.current)
                setPlayback(undefined);
        });
    }
    useLayoutEffect(() => { if (muted)
        stop(); }, [muted]);
    const guide = deriveCompanionGuide({
        working,
        listening: bus.listening || audio === 'recording',
        playingMaterial: audio === 'playback',
        character,
        exercise: bus.exercise,
        speaking,
        signalMood: pulseMood,
        pendingRewards,
        showOnboarding,
        inProgressExamTitle,
        resumeListeningSentence,
        resumeRecitationSentence,
        recommendedTopicTitle,
        readyCourseTitle,
    }, t);
    const enabledAt = useRef(Date.now());
    const observed = useRef(bus.reply?.turn ?? -1);
    useLayoutEffect(() => {
        enabledAt.current = Date.now();
        observed.current = readCompanionBus(sessionId).reply?.turn ?? -1;
    }, [sessionId, autoSpeak, muted]);
    useEffect(() => {
        const reply = bus.reply;
        if (!reply || reply.turn <= observed.current)
            return;
        if (!muted && autoSpeak && working)
            return;
        observed.current = reply.turn;
        if (muted || !autoSpeak || reply.at < enabledAt.current || reply.turn <= getCompanionLastSpokenTurn(sessionId))
            return;
        setCompanionLastSpokenTurn(sessionId, reply.turn);
        play('reply', reply.text);
    }, [sessionId, muted, autoSpeak, working, bus.reply]);
    useEffect(() => {
        if (playback === 'guide')
            stop();
    }, [guide.message, targetKey]);
    function choosePlacement(next) {
        setDragOffset(undefined);
        setDialog(false);
        setSettings(false);
        updateCompanionPrefs({ placement: next, offsetX: 0, offsetY: 0 });
    }
    function clampOffset(x, y) {
        if (typeof window === 'undefined')
            return { x, y };
        const rect = stageRef.current?.getBoundingClientRect();
        const w = rect?.width ?? 320;
        const h = rect?.height ?? 220;
        const maxShiftX = Math.max(0, window.innerWidth - w - 32);
        const maxShiftY = Math.max(0, window.innerHeight - h - 48);
        const clampedX = placement === 'bottom-right'
            ? Math.max(-maxShiftX, Math.min(0, x))
            : Math.max(0, Math.min(maxShiftX, x));
        const clampedY = Math.max(-maxShiftY, Math.min(0, y));
        return { x: Math.round(clampedX), y: Math.round(clampedY) };
    }
    function onDragStart(event) {
        if (!floating)
            return;
        if (event.target?.closest('button, select, input, label'))
            return;
        dragAnchor.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, baseX: prefs.offsetX, baseY: prefs.offsetY };
        event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    function onDragMove(event) {
        const anchor = dragAnchor.current;
        if (!anchor || anchor.pointerId !== event.pointerId)
            return;
        const next = clampOffset(anchor.baseX + (event.clientX - anchor.startX), anchor.baseY + (event.clientY - anchor.startY));
        setDragOffset(next);
    }
    function onDragEnd(event) {
        const anchor = dragAnchor.current;
        if (!anchor || anchor.pointerId !== event.pointerId)
            return;
        dragAnchor.current = undefined;
        if (dragOffset) {
            updateCompanionPrefs({ offsetX: dragOffset.x, offsetY: dragOffset.y });
            setDragOffset(undefined);
        }
    }
    const personaLabel = t(CHARACTER_LABELS[character]);
    const avatarProps = {
        character, mood: mood ?? guide.mood, mouthOpen, mouthOpenRef, speaking, label: personaLabel,
        onReady: () => { setAvatar3dReady(true); setAvatar3dFallback(false); },
        onFallback: () => { setAvatar3dReady(false); setAvatar3dFallback(true); },
    };
    const svgFallback = _jsx(SvgCompanionAvatar, { character: character, mood: mood ?? guide.mood, mouthOpen: mouthOpen, speaking: speaking, label: personaLabel });
    const avatarNode = renderer
        ? renderer(avatarProps)
        : renderMode === '3d' && !avatar3dFallback
            ? _jsx(AvatarChunkBoundary, { fallback: svgFallback, onError: () => { setAvatar3dReady(false); setAvatar3dFallback(true); }, children: _jsx(Suspense, { fallback: svgFallback, children: _jsx(LazyThreeCompanionAvatar, { ...avatarProps }) }) })
            : svgFallback;
    const inlineAction = !floating && !dialog && !collapsed && !quiet && visible ? guide.action?.kind : undefined;
    useLayoutEffect(() => {
        onInlineAction?.(inlineAction);
        return () => onInlineAction?.(undefined);
    }, [onInlineAction, inlineAction]);
    if (quiet || !visible)
        return null;
    const collapse = () => {
        stop();
        setDialog(false);
        updateCompanionPrefs({ collapsed: true });
    };
    const open = () => {
        if (narrow || (floating && (placement === 'auto' || blocked || typing || slot)))
            setDialog(true);
        updateCompanionPrefs({ collapsed: false });
    };
    const speechLabel = t(playback ? 'compStop' : 'compSpeak');
    const action = guide.action;
    const exercise = !action && !muted && !working && !pulseMood ? bus.exercise : undefined;
    const resume = action?.kind === 'listening' || action?.kind === 'recitation';
    const content = _jsxs("div", { "data-companion-stage": "", className: css.stage, children: [_jsx("div", { className: css.avatarWrap, children: avatarNode }), _jsxs("div", { className: css.body, children: [_jsxs("div", { className: css.topRow + (floating && !dialog ? ' ' + css.dragHandle : ''), title: floating && !dialog ? t('compDragHint') : undefined, onPointerDown: dialog ? undefined : onDragStart, onPointerMove: onDragMove, onPointerUp: onDragEnd, onPointerCancel: onDragEnd, children: [_jsx("strong", { children: personaLabel }), _jsx(Tooltip, { label: t('compMore'), portal: true, children: _jsx("button", { className: css.icon, type: "button", "aria-label": t('compMore'), onClick: () => setSettings(true), children: _jsx(IconEllipsisOutlineRegular, {}) }) }), !dialog && _jsx(Tooltip, { label: t('compCollapse'), portal: true, children: _jsx("button", { className: css.icon, type: "button", "aria-label": t('compCollapse'), onClick: collapse, children: _jsx(IconChevronDownOutlineRegular, {}) }) })] }), _jsxs("div", { role: "status", className: css.bubble, children: [resume && resumeTitle && _jsx("strong", { children: resumeTitle }), _jsx("p", { children: guide.message })] }), _jsxs("div", { className: css.controls, children: [action && _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => { stop(); setDialog(false); onAction(action.kind, targetKey); }, children: action.label }), exercise?.ask && _jsx(Button, { size: "sm", variant: "primary", onClick: () => { stop(); setDialog(false); exercise.ask?.(); }, children: t('compHint') }), !muted && _jsx(Tooltip, { label: speechLabel, portal: true, children: _jsx("button", { type: "button", className: css.icon, "aria-label": speechLabel, onClick: () => playback ? stop() : play('guide', guide.spokenText), children: playback ? _jsx(IconStopFillRegular, {}) : _jsx(IconSpeakerOutlineRegular, {}) }) })] }), speechError && _jsx("p", { className: css.errorNote, role: "status", children: t('compSpeechUnavailable') })] })] });
    const entry = _jsx(Tooltip, { label: t('compExpand'), portal: true, children: _jsx("button", { type: "button", className: css.avatarButton, "aria-label": t('compExpand'), onClick: open, children: svgFallback }) });
    return _jsxs(_Fragment, { children: [_jsx("section", { ref: stageRef, "data-companion-placement": placement, "aria-label": t('compTitle'), className: (collapsed || dialog ? css.collapsed : css.expanded) + (floating ? ' ' + css.floatingCard : ''), children: collapsed ? slot ? createPortal(entry, slot) : entry : dialog ? null : content }), dialog && _jsx(Modal, { open: true, title: t('compTitle'), closeLabel: t('compCollapse'), onClose: collapse, children: content }), settings && _jsx(Modal, { open: true, title: t('compMore'), closeLabel: t('compDone'), onClose: () => setSettings(false), children: _jsxs("div", { className: css.preferences, children: [_jsx("div", { className: css.personaRow, role: "group", "aria-label": t('compPersonaGroup'), children: CHARACTERS.map(item => _jsxs("button", { type: "button", "aria-label": t(CHARACTER_LABELS[item]), "aria-pressed": character === item, onClick: () => updateCompanionPrefs({ character: item }), children: [_jsx(SvgCompanionAvatar, { character: item, mood: "idle", mouthOpen: 0, speaking: false, label: t(CHARACTER_LABELS[item]) }), t(CHARACTER_LABELS[item])] }, item)) }), _jsxs("label", { children: [t('compTheme'), _jsx("input", { type: "checkbox", checked: !prefs.character, onChange: event => updateCompanionPrefs({ character: event.target.checked ? undefined : character }) })] }), _jsxs("label", { children: [t('compSwitchPlacement'), _jsx("select", { value: placement, onChange: event => {
                                        const next = PLACEMENTS.find(item => item === event.target.value);
                                        if (next)
                                            choosePlacement(next);
                                    }, children: PLACEMENTS.map(item => _jsx("option", { value: item, children: t(PLACEMENT_LABELS[item]) }, item)) })] }), !renderer && _jsxs("label", { children: [t('compToggle3d'), _jsxs("select", { value: renderMode, onChange: event => updateCompanionPrefs({ renderMode: event.target.value === '3d' ? '3d' : '2d' }), children: [_jsx("option", { value: "3d", children: t('compRender3d') }), _jsx("option", { value: "2d", children: t('compRender2d') })] })] }), _jsxs("label", { children: [t('compSpeed'), _jsx("select", { value: String(rate), onChange: event => updateCompanionPrefs({ rate: Number(event.target.value) }), children: [0.8, 1, 1.2].map(value => _jsxs("option", { value: value, children: [value, "\u00D7"] }, value)) })] }), _jsxs("label", { children: [t('compAutoSpeak'), _jsx("input", { type: "checkbox", checked: autoSpeak, onChange: event => {
                                        if (!event.target.checked && playback === 'reply')
                                            stop();
                                        updateCompanionPrefs({ autoSpeak: event.target.checked });
                                    } })] }), bus.reply && _jsx(Button, { size: "sm", variant: "outline", disabled: muted, onClick: () => {
                                if (playback)
                                    stop();
                                else if (bus.reply)
                                    play('reply', bus.reply.text);
                                setSettings(false);
                            }, children: t(playback ? 'compStop' : 'compReply') }), engine && _jsx("small", { children: t(engine === 'host' ? 'compEngineHost' : 'compEngineBrowser') })] }) })] });
}
//# sourceMappingURL=CompanionStage.js.map