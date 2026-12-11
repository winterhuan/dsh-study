import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Interactive learning companion stage with persona switcher, real-time lip-sync and contextual guidance. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { ThreeCompanionAvatar } from "./avatar-3d.js";
import { SvgCompanionAvatar } from "./avatar-svg.js";
import { readCompanionBus, subscribeCompanionBus } from "./companion-bus.js";
import { deriveCompanionGuide } from "./companion-guide.js";
import { createCompanionSpeechPlayer } from "./speech-player.js";
import css from './companion.module.css';
const STORAGE_KEY = 'study-companion-prefs:v1';
const CHARACTERS = ['teacher', 'otter', 'fox', 'astronaut'];
const CHARACTER_LABELS = {
    teacher: 'compCharTeacher',
    otter: 'compCharOtter',
    fox: 'compCharFox',
    astronaut: 'compCharAstronaut',
};
function readPrefs() {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw)
            return {};
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object')
            return {};
        const entries = Object.fromEntries(Object.entries(parsed));
        const character = entries.character === 'teacher' || entries.character === 'otter' || entries.character === 'fox' || entries.character === 'astronaut' ? entries.character : undefined;
        const collapsed = typeof entries.collapsed === 'boolean' ? entries.collapsed : undefined;
        const autoSpeak = typeof entries.autoSpeak === 'boolean' ? entries.autoSpeak : undefined;
        const rate = typeof entries.rate === 'number' && entries.rate >= 0.5 && entries.rate <= 2 ? entries.rate : undefined;
        const renderMode = entries.renderMode === '2d' || entries.renderMode === '3d' ? entries.renderMode : undefined;
        return { ...(character ? { character } : {}), ...(collapsed !== undefined ? { collapsed } : {}), ...(autoSpeak !== undefined ? { autoSpeak } : {}), ...(rate !== undefined ? { rate } : {}), ...(renderMode ? { renderMode } : {}) };
    }
    catch {
        return {};
    }
}
function savePrefs(next) {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
    catch { }
}
function defaultCharacterForTheme(theme) {
    if (theme === 'ocean')
        return 'otter';
    if (theme === 'forest')
        return 'fox';
    if (theme === 'space')
        return 'astronaut';
    return 'teacher';
}
/** Persistent, collapsible companion stage driving animated feedback, speech synthesis and next-step actions.
 * @param props - Session signals, workbench context, optional host TTS callback and localized copy.
 * @returns Companion stage or compact collapsed bar.
 */
export function CompanionStage({ sessionId, visible, working, rewardTheme, pendingRewards, showOnboarding, resumeListeningSentence, recommendedTopicTitle, readyCourseTitle, synthesize, renderer, onAction, t, }) {
    const initial = useMemo(() => readPrefs(), []);
    const [character, setCharacter] = useState(() => initial.character ?? defaultCharacterForTheme(rewardTheme));
    const [collapsed, setCollapsed] = useState(() => initial.collapsed ?? false);
    const [autoSpeak, setAutoSpeak] = useState(() => initial.autoSpeak ?? false);
    const [rate, setRate] = useState(() => initial.rate ?? 1);
    const [renderMode, setRenderMode] = useState(() => initial.renderMode ?? '3d');
    const [mouthOpen, setMouthOpen] = useState(0);
    const [speaking, setSpeaking] = useState(false);
    const [engine, setEngine] = useState(undefined);
    const [speechError, setSpeechError] = useState('');
    const [bus, setBus] = useState(() => readCompanionBus(sessionId));
    const [pulseMood, setPulseMood] = useState(undefined);
    const playerRef = useRef(undefined);
    const lastSpokenTurn = useRef(-1);
    const lastSignalSeq = useRef(0);
    const synthesizeRef = useRef(synthesize);
    synthesizeRef.current = synthesize;
    useEffect(() => {
        const sync = () => setBus(readCompanionBus(sessionId));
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
            onMouth: setMouthOpen,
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
        resumeListeningSentence,
        recommendedTopicTitle,
        readyCourseTitle,
    }, t);
    useEffect(() => {
        if (!visible || collapsed || !autoSpeak || working || !bus.reply)
            return;
        if (bus.reply.turn <= lastSpokenTurn.current)
            return;
        lastSpokenTurn.current = bus.reply.turn;
        setSpeechError('');
        void playerRef.current?.play(bus.reply.text, rate);
    }, [visible, collapsed, autoSpeak, working, bus.reply?.turn, bus.reply?.text, rate]);
    function updatePrefs(patch) {
        const next = {
            character: patch.character ?? character,
            collapsed: patch.collapsed ?? collapsed,
            autoSpeak: patch.autoSpeak ?? autoSpeak,
            rate: patch.rate ?? rate,
            renderMode: patch.renderMode ?? renderMode,
        };
        savePrefs(next);
    }
    function chooseCharacter(next) {
        setCharacter(next);
        updatePrefs({ character: next });
    }
    function cycleCharacter() {
        const next = CHARACTERS[(CHARACTERS.indexOf(character) + 1) % CHARACTERS.length];
        chooseCharacter(next);
    }
    function toggleSpeak() {
        setSpeechError('');
        if (speaking) {
            playerRef.current?.stop();
            return;
        }
        void playerRef.current?.play(guide.spokenText, rate);
    }
    const personaLabel = t(CHARACTER_LABELS[character]);
    const ActiveAvatar = renderer ?? (renderMode === '3d' ? ThreeCompanionAvatar : SvgCompanionAvatar);
    if (collapsed) {
        return _jsxs("section", { className: css.collapsed, "aria-label": t('compTitle'), children: [_jsxs("div", { className: css.collapsedInfo, children: [_jsx("div", { className: css.avatarWrap, children: _jsx(SvgCompanionAvatar, { character: character, mood: guide.mood, mouthOpen: mouthOpen, speaking: speaking, label: personaLabel }) }), _jsxs("span", { children: [personaLabel, " \u00B7 ", t('compTitle')] })] }), _jsxs("div", { className: css.controls, children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: toggleSpeak, children: t(speaking ? 'compStop' : 'compSpeak') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { setCollapsed(false); updatePrefs({ collapsed: false }); }, children: t('compExpand') })] })] });
    }
    return _jsxs("section", { className: css.stage, "aria-label": t('compTitle'), children: [_jsxs("div", { className: css.topRow, children: [_jsxs("div", { className: css.titleGroup, children: [_jsx("strong", { children: personaLabel }), engine && _jsx("span", { className: css.engineBadge, children: t(engine === 'host' ? 'compEngineHost' : 'compEngineBrowser') })] }), _jsxs("div", { className: css.controls, children: [!renderer && _jsx(Button, { size: "sm", variant: "outline", "aria-label": t('compToggle3d'), onClick: () => { const next = renderMode === '3d' ? '2d' : '3d'; setRenderMode(next); updatePrefs({ renderMode: next }); }, children: t(renderMode === '3d' ? 'compRender3d' : 'compRender2d') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { playerRef.current?.stop(); setCollapsed(true); updatePrefs({ collapsed: true }); }, children: t('compCollapse') })] })] }), _jsxs("div", { className: css.body, children: [_jsx("button", { type: "button", className: css.avatarButton, "aria-label": t('compSwitchPersona'), onClick: cycleCharacter, children: _jsx("div", { className: css.avatarWrap, children: _jsx(ActiveAvatar, { character: character, mood: guide.mood, mouthOpen: mouthOpen, speaking: speaking, label: personaLabel }) }) }), _jsxs("div", { className: css.bubble, children: [_jsx("p", { children: guide.message }), guide.action && _jsx(Button, { className: css.bubbleAction, size: "sm", variant: "primary", onClick: () => onAction(guide.action.kind), children: guide.action.label })] })] }), _jsxs("div", { className: css.controls, children: [_jsx(Button, { size: "sm", variant: speaking ? 'primary' : 'outline', onClick: toggleSpeak, children: t(speaking ? 'compStop' : 'compSpeak') }), _jsxs("label", { className: css.autoToggle, children: [_jsx("input", { type: "checkbox", checked: autoSpeak, onChange: event => { const next = event.target.checked; setAutoSpeak(next); updatePrefs({ autoSpeak: next }); } }), t('compAutoSpeak')] }), _jsx("select", { className: css.rateSelect, "aria-label": t('compSpeed'), value: String(rate), onChange: event => { const next = Number(event.target.value); setRate(next); updatePrefs({ rate: next }); }, children: [0.8, 1, 1.2].map(value => _jsxs("option", { value: value, children: [value, "\u00D7"] }, value)) })] }), _jsx("div", { className: css.personaRow, role: "group", "aria-label": t('compPersonaGroup'), children: CHARACTERS.map(item => _jsx(Button, { size: "sm", variant: character === item ? 'primary' : 'ghost', "aria-pressed": character === item, onClick: () => chooseCharacter(item), children: t(CHARACTER_LABELS[item]) }, item)) }), speechError && _jsx("p", { className: css.errorNote, role: "status", children: t('compSpeechUnavailable') })] });
}
//# sourceMappingURL=CompanionStage.js.map