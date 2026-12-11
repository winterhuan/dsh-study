const stateBySession = new Map();
const listeners = new Set();
let sequence = 0;
function emit() {
    for (const listener of listeners)
        listener();
}
/** Read current companion signals for one session. */
export function readCompanionBus(sessionId) {
    return stateBySession.get(sessionId) ?? { listening: false };
}
/** Record the latest settled assistant reply text for a session so the companion can summarize or speak it. */
export function reportAssistantReply(sessionId, turn, text) {
    const trimmed = text.trim();
    if (!trimmed)
        return;
    const current = readCompanionBus(sessionId);
    if (current.reply && current.reply.turn > turn)
        return;
    if (current.reply && current.reply.turn === turn && current.reply.text === trimmed)
        return;
    stateBySession.set(sessionId, { ...current, reply: { turn, text: trimmed, at: Date.now() } });
    emit();
}
/** Update whether the learner is actively recording audio in this session. */
export function reportCompanionListening(sessionId, listening) {
    const current = readCompanionBus(sessionId);
    if (current.listening === listening)
        return;
    stateBySession.set(sessionId, { ...current, listening });
    emit();
}
/** Trigger a brief encouragement or celebration pulse after a real submission or reward claim. */
export function reportCompanionSignal(sessionId, mood) {
    const current = readCompanionBus(sessionId);
    stateBySession.set(sessionId, { ...current, signal: { mood, sequence: ++sequence } });
    emit();
}
/** Subscribe to companion bus updates across the conversation and workbench slots. */
export function subscribeCompanionBus(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
/** Clear all stored companion signals (used by tests). */
export function clearCompanionBus() {
    stateBySession.clear();
}
//# sourceMappingURL=companion-bus.js.map