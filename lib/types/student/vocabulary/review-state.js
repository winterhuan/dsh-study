import { computeNotebookReviewStates, selectNotebookDailyReviewBatch } from "../notebook-review-state.js";
/** Compute descriptive review status for each English vocabulary entry from authorized answers. */
export function vocabularyReviewStates(entries, evidence, now) {
    const matchers = new Map(entries.map(entry => {
        const escaped = entry.term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
        return [entry.id, new RegExp('(^|[^\\p{L}\\p{N}_])' + escaped + '(?=$|[^\\p{L}\\p{N}_])', 'iu')];
    }));
    return computeNotebookReviewStates(entries, evidence, now, {
        selectionKind: 'vocabulary',
        matchExamWordbookId: true,
        matchesRow: (entry, row) => {
            const mention = matchers.get(entry.id);
            return mention.test(row.question) || mention.test(row.answer);
        },
    });
}
/** Pick up to eight words from one current lesson, led by greatest need. */
export function selectDailyReviewBatch(entries, states, isCurrentSource, max = 8) {
    return selectNotebookDailyReviewBatch(entries, states, isCurrentSource, max);
}
//# sourceMappingURL=review-state.js.map