import { inWorkbookLesson } from "../workbooks/schema.js";
const rank = (page) => page.state === 'ready' ? 0 : page.state === 'draft' ? 1 : 2;
/** Count and assemble the same set of originals. A question may appear in several lessons or mistakes. */
export function cadenceSources(book, lessons, mistakeIds, data) {
    const { mistakes, batches, workbooks, workbookPages, workbookQuestionIds } = data;
    const byId = new Map(mistakes.map(entry => [entry.question.id, entry]));
    const captures = new Map(batches.map(batch => [batch.id, batch]));
    const seen = new Set();
    const mistakeSources = [];
    for (const id of mistakeIds) {
        const entry = byId.get(id);
        if (!entry?.question.confirmed)
            continue;
        const { question, revision, questionId } = entry;
        const batch = captures.get(question.batchId);
        if (!batch || batch.subject !== book.book.subject || !question.stem.trim())
            continue;
        const ref = question.workbookSource;
        const key = questionId ?? (ref ? ref.pageId + '/' + ref.index : 'mistake/' + id);
        if (seen.has(key))
            continue;
        seen.add(key);
        mistakeSources.push({ mistake: question, revision, sourceTitle: batch.title });
    }
    const selection = lessons.filter(lesson => lesson.bookId === book.book.id).map(lesson => lesson.lessonId);
    const companions = new Map(workbooks.filter(w => !w.archived && w.bookId === book.book.id).map(w => [w.id, w]));
    const workbookSources = [];
    if (selection.length && companions.size) {
        const pages = workbookPages.filter(p => !p.archived && companions.has(p.workbookId) && p.indexHash === book.index?.review.candidateSha256);
        for (const page of pages.sort((a, b) => rank(a) - rank(b) || a.number - b.number)) {
            const workbookTitle = companions.get(page.workbookId).title;
            for (const [i, question] of page.questions.entries()) {
                if (!question.prompt.trim() || !selection.some(id => inWorkbookLesson(page, i, id)))
                    continue;
                const slot = page.id + '/' + i, key = workbookQuestionIds?.get(slot) ?? slot;
                if (seen.has(key))
                    continue;
                seen.add(key);
                workbookSources.push({ page, workbookTitle, question });
            }
        }
    }
    return { mistakeSources, workbookSources, count: seen.size };
}
//# sourceMappingURL=sources.js.map