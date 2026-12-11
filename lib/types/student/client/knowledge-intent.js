let current;
let currentSection;
let sequence = 0;
const listeners = new Set();
function emit() {
    for (const listener of listeners)
        listener();
}
export function requestKnowledgeLesson(sessionId, bookId, lessonId) {
    const next = ++sequence;
    current = { sessionId, bookId, lessonId, sequence: next };
    currentSection = { section: 'shelf', sequence: next };
    emit();
}
export function requestKnowledgeSection(section) {
    currentSection = { section, sequence: ++sequence };
    emit();
}
export function readKnowledgeIntent() { return current; }
export function clearKnowledgeIntent(value) { if (current?.sequence === value.sequence)
    current = undefined; }
export function readKnowledgeSectionIntent() { return currentSection; }
export function clearKnowledgeSectionIntent(value) { if (currentSection?.sequence === value.sequence)
    currentSection = undefined; }
export function subscribeKnowledgeIntent(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
//# sourceMappingURL=knowledge-intent.js.map