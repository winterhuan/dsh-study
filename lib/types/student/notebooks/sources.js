/** Resolve a retained source against today's catalog. Older entries may omit the index digest. */
export function currentSource(books, subject, source) {
    const book = books?.find(item => item.book.id === source.bookId);
    if (!book?.index || book.indexState !== 'current' || book.book.enabled === false || book.book.subject !== subject)
        return;
    const indexSha256 = book.index.review.candidateSha256;
    if (source.indexSha256 && source.indexSha256 !== indexSha256)
        return;
    const lesson = book.index.lessons.find(item => item.id === source.lessonId && item.pageIds.includes(source.pageId));
    const page = book.pages.find(item => item.id === source.pageId);
    if (!lesson || !page?.hasContent || page.status !== 'confirmed' || !page.contentSha256 || page.contentSha256 !== source.contentSha256)
        return;
    return { book, lesson, page, source: { ...source, indexSha256 } };
}
/** Prefer a current excerpt in the selected lesson, keeping its own page attribution. */
export function lessonSource(books, subject, sources, selection) {
    const matches = sources.flatMap(source => {
        if (source.bookId !== selection.bookId || source.lessonId !== selection.lessonId)
            return [];
        const resolved = currentSource(books, subject, source);
        return resolved && (!selection.indexSha256 || resolved.source.indexSha256 === selection.indexSha256) ? [resolved.source] : [];
    });
    return matches.find(item => item.sentence || item.excerpt) ?? matches[0];
}
//# sourceMappingURL=sources.js.map