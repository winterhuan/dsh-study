/** Deterministic review states derived only from actual authorized Chinese wordbook answers. */
import { learningStatus } from "../profile/derive.js";
/** Compute descriptive review status for each Chinese wordbook entry from all authorized answers. */
export function chineseWordReviewStates(entries, evidence, now) {
    return Object.fromEntries(entries.map(entry => {
        const term = entry.term.trim();
        const rows = evidence.filter(row => {
            if (row.exam?.wordbookEntryId === entry.id)
                return true;
            if (row.selection?.kind !== 'chinese-wordbook' || !row.selection.entryIds.includes(entry.id))
                return false;
            if (row.targetId && row.selection.entryIds.includes(row.targetId))
                return row.targetId === entry.id;
            if (row.selection.entryIds.length === 1)
                return true;
            return row.question.includes(term) || row.answer.includes(term);
        });
        return [entry.id, learningStatus(rows, now)];
    }));
}
/** Pick up to eight entries from one current Chinese lesson, ordered by greatest review need. */
export function selectChineseDailyReviewBatch(entries, states, isCurrentSource, max = 8) {
    const priority = ['weak', 'assisted', 'review', 'uncertain', 'unknown', 'progress'];
    const ranked = entries
        .filter(entry => priority.includes(states[entry.id] ?? 'unknown'))
        .sort((a, b) => priority.indexOf(states[a.id] ?? 'unknown') - priority.indexOf(states[b.id] ?? 'unknown'));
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
//# sourceMappingURL=review-state.js.map