/** States describe actual vocabulary answers, never opened materials. */
import { learningStatus } from "../profile/derive.js";
export function vocabularyReviewStates(entries, evidence, now) {
    return Object.fromEntries(entries.map(entry => {
        const escaped = entry.term.replace(/[.*+?^$\{\}()|[\]\\]/gu, '\\$&');
        const mention = new RegExp('(^|[^\\p{L}\\p{N}_])' + escaped + '(?=$|[^\\p{L}\\p{N}_])', 'iu');
        const rows = evidence.filter(row => {
            if (row.exam?.wordbookEntryId === entry.id)
                return true;
            if (row.selection?.kind !== 'vocabulary' || !row.selection.entryIds.includes(entry.id))
                return false;
            if (row.targetId && row.selection.entryIds.includes(row.targetId))
                return row.targetId === entry.id;
            return row.selection.entryIds.length === 1 || mention.test(row.question) || mention.test(row.answer);
        });
        return [entry.id, learningStatus(rows, now)];
    }));
}
/** Pick up to eight words from one current lesson, led by greatest need. */
export function selectDailyReviewBatch(entries, states, isCurrentSource, max = 8) {
    const priority = ['weak', 'assisted', 'review', 'uncertain', 'unknown', 'progress'];
    const ranked = entries.filter(entry => priority.includes(states[entry.id] ?? 'unknown')).sort((a, b) => priority.indexOf(states[a.id] ?? 'unknown') - priority.indexOf(states[b.id] ?? 'unknown'));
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