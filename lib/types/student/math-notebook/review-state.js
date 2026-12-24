import { computeNotebookReviewStates, selectNotebookDailyReviewBatch } from "../notebook-review-state.js";
/** Compute descriptive review status for each math notebook entry from all authorized answers. */
export function mathNotebookReviewStates(entries, evidence, now) {
    return computeNotebookReviewStates(entries, evidence, now, {
        selectionKind: 'math-notebook',
        matchesRow: (entry, row) => {
            const title = entry.title.trim().toLocaleLowerCase();
            return row.question.toLocaleLowerCase().includes(title) || row.answer.toLocaleLowerCase().includes(title);
        },
    });
}
/** Pick up to eight entries from one current math lesson, ordered by greatest review need. */
export function selectMathDailyReviewBatch(entries, states, isCurrentSource, max = 8) {
    return selectNotebookDailyReviewBatch(entries, states, isCurrentSource, max);
}
//# sourceMappingURL=review-state.js.map