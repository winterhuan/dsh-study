const PREFS_STORAGE_KEY = 'study-companion-prefs:v1';
const DEFAULT_PREFS = {
    collapsed: false,
    autoSpeak: false,
    rate: 1,
    renderMode: '3d',
    placement: 'auto',
    offsetX: 0,
    offsetY: 0,
};
const stateBySession = new Map();
const listeners = new Set();
let sequence = 0;
let cachedPrefs;
let liveContext;
let examQuiet = false;
const audioOwners = new Set();
const recordingOwners = new Set();
const interruptions = new Set();
/** Stop pending synthesis synchronously before a recorder or another voice takes over. */
export function onCompanionInterrupt(stop) {
    interruptions.add(stop);
    return () => { interruptions.delete(stop); };
}
/** A release affects only its owner, even when playback overlaps a recording. */
export function setStudyAudio(owner, active, recording = false) {
    if (active === audioOwners.has(owner))
        return;
    if (active) {
        audioOwners.add(owner);
        if (recording)
            recordingOwners.add(owner);
        for (const stop of interruptions)
            stop();
    }
    else {
        audioOwners.delete(owner);
        recordingOwners.delete(owner);
    }
    emit();
}
/** Which higher-priority activity currently owns the audio output. */
export function companionAudioState() {
    return recordingOwners.size ? 'recording' : audioOwners.size ? 'playback' : 'free';
}
/** Keep only the most recently activated exercise, never a previous card's answer. */
export function setCompanionExercise(sessionId, owner, exercise) {
    const current = readCompanionBus(sessionId);
    if (!exercise && current.exercise?.owner !== owner)
        return;
    stateBySession.set(sessionId, { ...current, exercise: exercise ? { owner, ...exercise } : undefined });
    emit();
}
function emit() {
    for (const listener of listeners)
        listener();
}
function loadPrefsFromStorage() {
    if (typeof window === 'undefined')
        return { ...DEFAULT_PREFS };
    try {
        const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
        if (!raw)
            return { ...DEFAULT_PREFS };
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object')
            return { ...DEFAULT_PREFS };
        const entries = Object.fromEntries(Object.entries(parsed));
        const character = entries.character === 'teacher' || entries.character === 'otter' || entries.character === 'fox' || entries.character === 'astronaut' ? entries.character : undefined;
        const collapsed = typeof entries.collapsed === 'boolean' ? entries.collapsed : DEFAULT_PREFS.collapsed;
        const autoSpeak = typeof entries.autoSpeak === 'boolean' ? entries.autoSpeak : DEFAULT_PREFS.autoSpeak;
        const rate = typeof entries.rate === 'number' && entries.rate >= 0.5 && entries.rate <= 2 ? entries.rate : DEFAULT_PREFS.rate;
        const renderMode = entries.renderMode === '2d' || entries.renderMode === '3d' ? entries.renderMode : DEFAULT_PREFS.renderMode;
        const placement = entries.placement === 'bottom-right' || entries.placement === 'bottom-left' || entries.placement === 'sidebar' ? entries.placement : DEFAULT_PREFS.placement;
        const offsetX = typeof entries.offsetX === 'number' && Number.isFinite(entries.offsetX) ? entries.offsetX : 0;
        const offsetY = typeof entries.offsetY === 'number' && Number.isFinite(entries.offsetY) ? entries.offsetY : 0;
        return { ...(character ? { character } : {}), collapsed, autoSpeak, rate, renderMode, placement, offsetX, offsetY };
    }
    catch {
        return { ...DEFAULT_PREFS };
    }
}
/** Read current companion preferences, preserving existing manual placement. */
export function readCompanionPrefs() {
    cachedPrefs ??= loadPrefsFromStorage();
    return cachedPrefs;
}
/** Update and persist companion preferences, notifying both sidebar and floating overlay surfaces. */
export function updateCompanionPrefs(patch) {
    const next = { ...readCompanionPrefs(), ...patch };
    cachedPrefs = next;
    try {
        if (typeof window !== 'undefined')
            window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    }
    catch { }
    emit();
    return next;
}
/** Publish the active Student workbench context so the floating overlay stays synchronized. */
export function publishCompanionContext(next) {
    liveContext = next;
    emit();
}
/** Clear published context when a Student session unmounts. */
export function clearCompanionContext(sessionId) {
    if (liveContext?.sessionId !== sessionId)
        return;
    liveContext = undefined;
    emit();
}
/** Read the currently published Student learning context, if any. */
export function readCompanionContext() { return liveContext; }
/** Suppress the floating companion during formal exam attempts so prompts never distract the learner. */
export function setCompanionExamQuiet(quiet) {
    if (examQuiet === quiet)
        return;
    examQuiet = quiet;
    if (quiet)
        for (const stop of interruptions)
            stop();
    emit();
}
/** Whether a formal exam attempt is currently suppressing the floating companion. */
export function isCompanionExamQuiet() { return examQuiet; }
/** Read current companion signals for one session. */
export function readCompanionBus(sessionId) {
    return stateBySession.get(sessionId) ?? idle;
}
const idle = { listening: false };
/** Record the latest settled assistant reply text for a session so the companion can summarize or speak it. */
export function reportAssistantReply(sessionId, turn, text, completedAt = Date.now()) {
    const trimmed = text.trim();
    if (!trimmed)
        return;
    const current = readCompanionBus(sessionId);
    if (current.reply && current.reply.turn > turn)
        return;
    if (current.reply && current.reply.turn === turn && current.reply.text === trimmed)
        return;
    stateBySession.set(sessionId, { ...current, reply: { turn, text: trimmed, at: completedAt } });
    emit();
}
/** Update whether the learner is actively recording audio in this session. */
export function reportCompanionListening(sessionId, listening) {
    const current = readCompanionBus(sessionId);
    if (current.listening === listening)
        return;
    if (listening)
        for (const stop of interruptions)
            stop();
    stateBySession.set(sessionId, { ...current, listening });
    emit();
}
/** Trigger a brief encouragement or celebration pulse after a real submission or reward claim. */
export function reportCompanionSignal(sessionId, mood) {
    const current = readCompanionBus(sessionId);
    stateBySession.set(sessionId, { ...current, signal: { mood, at: Date.now(), sequence: ++sequence } });
    emit();
}
/** Subscribe to companion bus updates across the conversation, workbench and floating overlay slots. */
export function subscribeCompanionBus(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
/** Read the last assistant turn automatically spoken for this session across dock switches. */
export function getCompanionLastSpokenTurn(sessionId) {
    return spokenTurns.get(sessionId) ?? -1;
}
/** Record the last assistant turn automatically spoken for this session. */
export function setCompanionLastSpokenTurn(sessionId, turn) {
    spokenTurns.set(sessionId, turn);
}
const spokenTurns = new Map();
/** Clear all stored companion signals, context and cached preferences (used by tests). */
export function clearCompanionBus() {
    stateBySession.clear();
    spokenTurns.clear();
    audioOwners.clear();
    recordingOwners.clear();
    cachedPrefs = undefined;
    liveContext = undefined;
    examQuiet = false;
}
//# sourceMappingURL=companion-bus.js.map