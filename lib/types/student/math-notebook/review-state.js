/** Deterministic review states derived only from actual authorized math notebook answers. */
import { learningStatus } from "../profile/derive.js";
/** Compute descriptive review status for each math notebook entry from all authorized answers. */
export function mathNotebookReviewStates(entries, evidence, now) {
    return Object.fromEntries(entries.map(entry => {
        const title = entry.title.trim().toLocaleLowerCase();
        const rows = evidence.filter(row => {
            if (row.selection?.kind !== 'math-notebook' || !row.selection.entryIds.includes(entry.id))
                return false;
            if (row.targetId && row.selection.entryIds.includes(row.targetId))
                return row.targetId === entry.id;
            if (row.selection.entryIds.length === 1)
                return true;
            return row.question.toLocaleLowerCase().includes(title) || row.answer.toLocaleLowerCase().includes(title);
        });
        return [entry.id, learningStatus(rows, now)];
    }));
}
/** Pick up to eight entries from one current math lesson, ordered by greatest review need. */
export function selectMathDailyReviewBatch(entries, states, isCurrentSource, max = 8) {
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