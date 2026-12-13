let current;
let currentSection;
let sequence = 0;
const listeners = new Set();
function emit() {
    for (const listener of listeners)
        listener();
}
/** Request opening a specific textbook lesson (and optionally focusing one audio transcript editor). */
export function requestKnowledgeLesson(sessionId, bookId, lessonId, audioId) {
    const next = ++sequence;
    current = { sessionId, bookId, lessonId, ...(audioId ? { audioId } : {}), sequence: next };
    currentSection = { section: 'shelf', sequence: next };
    emit();
}
/** Request switching to one of the top-level knowledge library tabs. */
export function requestKnowledgeSection(section) {
    currentSection = { section, sequence: ++sequence };
    emit();
}
/** Read the pending lesson navigation intent, if any. */
export function readKnowledgeIntent() { return current; }
/** Clear a consumed lesson navigation intent. */
export function clearKnowledgeIntent(value) { if (current?.sequence === value.sequence)
    current = undefined; }
/** Read the pending top-level section navigation intent, if any. */
export function readKnowledgeSectionIntent() { return currentSection; }
/** Clear a consumed section navigation intent. */
export function clearKnowledgeSectionIntent(value) { if (currentSection?.sequence === value.sequence)
    currentSection = undefined; }
/** Subscribe to cross-panel knowledge navigation intents. */
export function subscribeKnowledgeIntent(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
//# sourceMappingURL=knowledge-intent.js.map