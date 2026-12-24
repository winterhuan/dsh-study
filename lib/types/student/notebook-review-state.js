/** Pure browser-safe review-state derivation and daily batch selection for subject notebooks. */
import { learningStatus } from "./profile/derive.js";
const REVIEW_PRIORITY = ['weak', 'assisted', 'review', 'uncertain', 'unknown', 'progress'];
/** Compute descriptive review statuses for notebook entries from authorized learning evidence. */
export function computeNotebookReviewStates(entries, evidence, now, options) {
    return Object.fromEntries(entries.map(entry => {
        const rows = evidence.filter(row => {
            if (options.matchExamWordbookId && row.exam?.wordbookEntryId === entry.id)
                return true;
            if (row.selection?.kind !== options.selectionKind || !row.selection.entryIds.includes(entry.id))
                return false;
            if (row.targetId && row.selection.entryIds.includes(row.targetId))
                return row.targetId === entry.id;
            return row.selection.entryIds.length === 1 || options.matchesRow(entry, row);
        });
        return [entry.id, learningStatus(rows, now)];
    }));
}
/** Pick up to eight notebook entries from one current lesson, ordered by greatest review need. */
export function selectNotebookDailyReviewBatch(entries, states, isCurrentSource, max = 8) {
    const ranked = entries
        .filter(entry => REVIEW_PRIORITY.includes(states[entry.id] ?? 'unknown'))
        .sort((a, b) => REVIEW_PRIORITY.indexOf(states[a.id] ?? 'unknown') - REVIEW_PRIORITY.indexOf(states[b.id] ?? 'unknown'));
    const resolve = (source) => {
        const current = isCurrentSource(source);
        return typeof current === 'string' ? current : current ? source.indexSha256 : undefined;
    };
    const source = ranked.flatMap(entry => entry.sources).find(item => resolve(item));
    if (!source || max < 1)
        return;
    const indexSha256 = resolve(source);
    const entryIds = ranked
        .filter(entry => entry.sources.some(item => item.bookId === source.bookId && item.lessonId === source.lessonId && resolve(item) === indexSha256))
        .slice(0, Math.min(8, Math.floor(max)))
        .map(entry => entry.id);
    return { bookId: source.bookId, lessonId: source.lessonId, indexSha256, entryIds };
}
//# sourceMappingURL=notebook-review-state.js.map