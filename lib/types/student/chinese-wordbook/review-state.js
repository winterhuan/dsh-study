import { computeNotebookReviewStates, selectNotebookDailyReviewBatch } from "../notebook-review-state.js";
/** Compute descriptive review status for each Chinese wordbook entry from all authorized answers. */
export function chineseWordReviewStates(entries, evidence, now) {
    return computeNotebookReviewStates(entries, evidence, now, {
        selectionKind: 'chinese-wordbook',
        matchExamWordbookId: true,
        matchesRow: (entry, row) => {
            const term = entry.term.trim();
            return row.question.includes(term) || row.answer.includes(term);
        },
    });
}
/** Pick up to eight entries from one current Chinese lesson, ordered by greatest review need. */
export function selectChineseDailyReviewBatch(entries, states, isCurrentSource, max = 8) {
    return selectNotebookDailyReviewBatch(entries, states, isCurrentSource, max);
}
//# sourceMappingURL=review-state.js.map