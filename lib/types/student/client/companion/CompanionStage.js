import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Interactive learning companion stage supporting bottom-right/bottom-left floating dock, drag repositioning, and sidebar embedding. */
import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { SvgCompanionAvatar } from "./avatar-svg.js";
import { getCompanionLastSpokenTurn, readCompanionBus, readCompanionPrefs, setCompanionLastSpokenTurn, subscribeCompanionBus, updateCompanionPrefs, } from "./companion-bus.js";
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
const PLACEMENTS = ['bottom-right', 'bottom-left', 'sidebar'];
const CHARACTER_LABELS = {
    teacher: 'compCharTeacher',
    otter: 'compCharOtter',
    fox: 'compCharFox',
    astronaut: 'compCharAstronaut',
};
const PLACEMENT_LABELS = {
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
export function CompanionStage({ sessionId, visible, working, floating = false, rewardTheme, pendingRewards, showOnboarding, inProgressExamTitle, resumeListeningSentence, resumeRecitationSentence, recommendedTopicTitle, readyCourseTitle, synthesize, renderer, onAction, t, }) {
    const [prefs, setPrefs] = useState(() => readCompanionPrefs());
    const [mouthOpen, setMouthOpen] = useState(0);
    const [speaking, setSpeaking] = useState(false);
    const [engine, setEngine] = useState(undefined);
    const [speechError, setSpeechError] = useState('');
    const [bus, setBus] = useState(() => readCompanionBus(sessionId));
    const [pulseMood, setPulseMood] = useState(undefined);
    const [dragOffset, setDragOffset] = useState(undefined);
    const [avatar3dReady, setAvatar3dReady] = useState(false);
    const [avatar3dFallback, setAvatar3dFallback] = useState(false);
    const stageRef = useRef(null);
    const dragAnchor = useRef(undefined);
    const playerRef = useRef(undefined);
    const mouthOpenRef = useRef(0);
    const lastMouthSync = useRef(0);
    const lastSignalSeq = useRef(0);
    const synthesizeRef = useRef(synthesize);
    synthesizeRef.current = synthesize;
    const character = prefs.character ?? defaultCharacterForTheme(rewardTheme);
    const { collapsed, autoSpeak, rate, renderMode, placement } = prefs;
    const direct3dMouthRef = useRef(false);
    direct3dMouthRef.current = !renderer && !collapsed && renderMode === '3d' && avatar3dReady && !avatar3dFallback;
    useEffect(() => {
        if (renderMode !== '3d') {
            setAvatar3dReady(false);
            setAvatar3dFallback(false);
        }
    }, [renderMode]);
    useEffect(() => {
        const sync = () => {
            setBus(readCompanionBus(sessionId));
            setPrefs(readCompanionPrefs());
        };
        sync();
        return subscribeCompanionBus(sync);
    }, [sessionId]);
    useEffect(() => {
        const signal = bus.signal;
        if (!signal || signal.sequence === lastSignalSeq.current)
            return;
        lastSignalSeq.current = signal.sequence;
        setPulseMood(signal.mood);
        const timer = window.setTimeout(() => setPulseMood(undefined), 3500);
        return () => window.clearTimeout(timer);
    }, [bus.signal]);
    useEffect(() => {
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
        return () => { player.dispose(); playerRef.current = undefined; };
    }, [sessionId]);
    useEffect(() => {
        if (!visible)
            playerRef.current?.stop();
    }, [visible]);
    const guide = deriveCompanionGuide({
        working,
        listening: bus.listening,
        speaking,
        signalMood: pulseMood,
        latestReplyText: bus.reply?.text,
        pendingRewards,
        showOnboarding,
        inProgressExamTitle,
        resumeListeningSentence,
        resumeRecitationSentence,
        recommendedTopicTitle,
        readyCourseTitle,
    }, t);
    useEffect(() => {
        if (!visible || collapsed || !autoSpeak || working || !bus.reply)
            return;
        if (bus.reply.turn <= getCompanionLastSpokenTurn(sessionId))
            return;
        setCompanionLastSpokenTurn(sessionId, bus.reply.turn);
        setSpeechError('');
        void playerRef.current?.play(bus.reply.text, rate);
    }, [sessionId, visible, collapsed, autoSpeak, working, bus.reply?.turn, bus.reply?.text, rate]);
    useEffect(() => {
        if (!floating || typeof window === 'undefined')
            return;
        const clampCurrent = () => {
            const current = readCompanionPrefs();
            if (current.offsetX === 0 && current.offsetY === 0)
                return;
            const clamped = clampOffset(current.offsetX, current.offsetY);
            if (clamped.x !== current.offsetX || clamped.y !== current.offsetY) {
                updateCompanionPrefs({ offsetX: clamped.x, offsetY: clamped.y });
            }
        };
        clampCurrent();
        window.addEventListener('resize', clampCurrent);
        return () => window.removeEventListener('resize', clampCurrent);
    }, [floating, placement, collapsed]);
    function chooseCharacter(next) {
        updateCompanionPrefs({ character: next });
    }
    function cycleCharacter() {
        const next = CHARACTERS[(CHARACTERS.indexOf(character) + 1) % CHARACTERS.length];
        chooseCharacter(next);
    }
    function cyclePlacement() {
        const next = PLACEMENTS[(PLACEMENTS.indexOf(placement) + 1) % PLACEMENTS.length];
        setDragOffset(undefined);
        updateCompanionPrefs({ placement: next, offsetX: 0, offsetY: 0 });
    }
    function toggleSpeak() {
        setSpeechError('');
        if (speaking) {
            playerRef.current?.stop();
            return;
        }
        void playerRef.current?.play(guide.spokenText, rate);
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
    const placementLabel = t(PLACEMENT_LABELS[placement]);
    const avatarProps = {
        character, mood: guide.mood, mouthOpen, mouthOpenRef, speaking, label: personaLabel,
        onReady: () => { setAvatar3dReady(true); setAvatar3dFallback(false); },
        onFallback: () => { setAvatar3dReady(false); setAvatar3dFallback(true); },
    };
    const svgFallback = _jsx(SvgCompanionAvatar, { character: character, mood: guide.mood, mouthOpen: mouthOpen, speaking: speaking, label: personaLabel });
    const avatarNode = renderer
        ? renderer(avatarProps)
        : renderMode === '3d' && !avatar3dFallback
            ? _jsx(AvatarChunkBoundary, { fallback: svgFallback, onError: () => { setAvatar3dReady(false); setAvatar3dFallback(true); }, children: _jsx(Suspense, { fallback: svgFallback, children: _jsx(LazyThreeCompanionAvatar, { ...avatarProps }) }) })
            : svgFallback;
    const effectiveOffset = dragOffset ?? { x: prefs.offsetX, y: prefs.offsetY };
    const floatingStyle = floating && (effectiveOffset.x !== 0 || effectiveOffset.y !== 0)
        ? { transform: `translate3d(${effectiveOffset.x}px, ${effectiveOffset.y}px, 0)` }
        : undefined;
    if (collapsed) {
        return _jsxs("section", { ref: stageRef, className: css.collapsed + (floating ? ' ' + css.floatingCard : ''), style: floatingStyle, "aria-label": t('compTitle'), "data-companion-placement": placement, children: [_jsxs("div", { className: css.collapsedInfo + (floating ? ' ' + css.dragHandle : ''), title: floating ? t('compDragHint') : undefined, onPointerDown: onDragStart, onPointerMove: onDragMove, onPointerUp: onDragEnd, onPointerCancel: onDragEnd, children: [_jsx("div", { className: css.avatarWrap, children: _jsx(SvgCompanionAvatar, { character: character, mood: guide.mood, mouthOpen: mouthOpen, speaking: speaking, label: personaLabel }) }), _jsx("span", { children: personaLabel })] }), _jsxs("div", { className: css.controls, children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: toggleSpeak, children: t(speaking ? 'compStop' : 'compSpeak') }), _jsx(Button, { size: "sm", variant: "ghost", "aria-label": t('compSwitchPlacement'), onClick: cyclePlacement, children: placementLabel }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => updateCompanionPrefs({ collapsed: false }), children: t('compExpand') })] })] });
    }
    return _jsxs("section", { ref: stageRef, className: css.stage + (floating ? ' ' + css.floatingCard : ''), style: floatingStyle, "aria-label": t('compTitle'), "data-companion-placement": placement, children: [_jsxs("div", { className: css.topRow + (floating ? ' ' + css.dragHandle : ''), title: floating ? t('compDragHint') : undefined, onPointerDown: onDragStart, onPointerMove: onDragMove, onPointerUp: onDragEnd, onPointerCancel: onDragEnd, children: [_jsxs("div", { className: css.titleGroup, children: [_jsx("strong", { children: personaLabel }), engine && _jsx("span", { className: css.engineBadge, children: t(engine === 'host' ? 'compEngineHost' : 'compEngineBrowser') })] }), _jsxs("div", { className: css.controls, children: [_jsx(Button, { size: "sm", variant: "ghost", "aria-label": t('compSwitchPlacement'), onClick: cyclePlacement, children: placementLabel }), !renderer && _jsx(Button, { size: "sm", variant: "outline", "aria-label": t('compToggle3d'), onClick: () => updateCompanionPrefs({ renderMode: renderMode === '3d' ? '2d' : '3d' }), children: t(renderMode === '3d' ? 'compRender3d' : 'compRender2d') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { playerRef.current?.stop(); updateCompanionPrefs({ collapsed: true }); }, children: t('compCollapse') })] })] }), _jsxs("div", { className: css.body, children: [_jsx("button", { type: "button", className: css.avatarButton, "aria-label": t('compSwitchPersona'), onClick: cycleCharacter, children: _jsx("div", { className: css.avatarWrap, children: avatarNode }) }), _jsxs("div", { className: css.bubble, children: [_jsx("p", { children: guide.message }), guide.action && _jsx(Button, { className: css.bubbleAction, size: "sm", variant: "primary", onClick: () => onAction(guide.action.kind), children: guide.action.label })] })] }), _jsxs("div", { className: css.controls, children: [_jsx(Button, { size: "sm", variant: speaking ? 'primary' : 'outline', onClick: toggleSpeak, children: t(speaking ? 'compStop' : 'compSpeak') }), _jsxs("label", { className: css.autoToggle, children: [_jsx("input", { type: "checkbox", checked: autoSpeak, onChange: event => updateCompanionPrefs({ autoSpeak: event.target.checked }) }), t('compAutoSpeak')] }), _jsx("select", { className: css.rateSelect, "aria-label": t('compSpeed'), value: String(rate), onChange: event => updateCompanionPrefs({ rate: Number(event.target.value) }), children: [0.8, 1, 1.2].map(value => _jsxs("option", { value: value, children: [value, "\u00D7"] }, value)) })] }), _jsx("div", { className: css.personaRow, role: "group", "aria-label": t('compPersonaGroup'), children: CHARACTERS.map(item => _jsx(Button, { size: "sm", variant: character === item ? 'primary' : 'ghost', "aria-pressed": character === item, onClick: () => chooseCharacter(item), children: t(CHARACTER_LABELS[item]) }, item)) }), speechError && _jsx("p", { className: css.errorNote, role: "status", children: t('compSpeechUnavailable') })] });
}
//# sourceMappingURL=CompanionStage.js.map