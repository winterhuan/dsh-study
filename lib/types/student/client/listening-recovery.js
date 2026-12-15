/** Older text submissions identify the sentence in the original request. */
export function recoverScope(draft, segments) {
    if (draft.scope)
        return draft.scope;
    if (!segments.length)
        return { kind: 'whole' };
    if (!draft.request)
        return undefined;
    try {
        const id = JSON.parse(draft.request.payload)?.source?.segmentId;
        if (id === '')
            return { kind: 'whole' };
        if (typeof id === 'string' && id)
            return { kind: 'sentence', segmentId: id };
    }
    catch { /* Leave ambiguous text for explicit reassignment. */ }
    return undefined;
}
/** A position is meaningful only for the same reviewed recording and lesson. */
export function matchesListeningResume(saved, target) {
    return saved.bookId === target.bookId && saved.lessonId === target.lessonId &&
        (!saved.indexSha256 || saved.indexSha256 === target.indexSha256) &&
        saved.audioId === target.audioId && saved.sha256 === target.sha256 &&
        saved.revision === target.revision && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < target.total;
}
//# sourceMappingURL=listening-recovery.js.map