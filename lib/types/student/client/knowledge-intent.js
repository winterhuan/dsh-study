let current;
let sequence = 0;
export function requestKnowledgeLesson(sessionId, bookId, lessonId) {
    current = { sessionId, bookId, lessonId, sequence: ++sequence };
}
export function readKnowledgeIntent() { return current; }
export function clearKnowledgeIntent(value) { if (current?.sequence === value.sequence)
    current = undefined; }
//# sourceMappingURL=knowledge-intent.js.map