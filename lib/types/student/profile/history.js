/** Filter after session authorization. Course membership and reviewed knowledge links are independent dimensions. */
export function scopeHistory(db, owner, rows, books, filter) {
    const { subject, bookId, unit, lessonId } = filter;
    const catalog = new Map(books.map(b => [b.book.id, b]));
    const selected = !!(bookId || unit || lessonId);
    const matches = new Set();
    if (selected) {
        const query = db.prepare(`WITH membership AS (
      SELECT p.question_id,l.book_id,l.unit_id,l.chapter_id FROM question_knowledge_points p
        JOIN lesson_knowledge_points k USING(knowledge_point_id) JOIN lessons l ON l.chapter_id=k.lesson_id WHERE l.retired_at IS NULL
      UNION ALL SELECT x.question_id,w.textbook_id,coalesce(l.unit_id,s.unit_id),l.chapter_id FROM workbook_questions x
        JOIN workbook_sections s ON s.id=x.section_id JOIN workbooks w ON w.id=s.workbook_id
        LEFT JOIN workbook_section_lessons sl ON sl.section_id=s.id LEFT JOIN lessons l ON l.chapter_id=sl.lesson_id
    ) SELECT DISTINCT m.question_id FROM membership m JOIN questions q ON q.id=m.question_id LEFT JOIN units u ON u.unit_id=m.unit_id
      WHERE q.owner=? AND (? IS NULL OR m.book_id=?) AND (? IS NULL OR u.title=?) AND (? IS NULL OR m.chapter_id=m.book_id||':'||?)`);
        for (const row of query.all(owner, bookId ?? null, bookId ?? null, unit ?? null, unit ?? null, lessonId ?? null, lessonId ?? null))
            matches.add(String(row.question_id));
    }
    return rows.filter(row => {
        const ref = row.selection && 'bookId' in row.selection ? row.selection : row.courseMaterial;
        const book = ref && catalog.get(ref.bookId);
        if (subject && (row.subject ?? book?.book.subject) !== subject)
            return false;
        if (filter.pointId && !row.knowledgePoints?.some(point => point.id === filter.pointId))
            return false;
        if (!selected || (row.questionId && matches.has(row.questionId)))
            return true;
        if (!ref || (bookId && bookId !== ref.bookId) || (row.answerId && row.source !== 'classroom' && row.source !== 'practice'))
            return false;
        const lesson = 'lessonId' in ref ? ref.lessonId : undefined;
        const group = 'unit' in ref ? ref.unit : book?.index?.lessons.find(l => l.id === lesson)?.unit;
        return (!unit || group === unit) && (!lessonId || lessonId === lesson);
    });
}
/** Unknown dates count toward lifetime results only. Rates never use pending or ungraded rows. */
export function historySummary(rows, now) {
    const result = { total: 0, correct: 0, wrong: 0, partial: 0, corrected: 0, consolidated: 0,
        recent: 0, recentCorrect: 0, previous: 0, previousCorrect: 0, latestAt: null };
    const week = 7 * 86400000;
    for (const r of rows) {
        if (r.outcome === 'unknown' || r.assessed === false)
            continue;
        result.total++;
        if (r.outcome === 'correct')
            result.correct++;
        else if (r.judgment === 'partial')
            result.partial++;
        else
            result.wrong++;
        if (r.correction || r.consolidation === 'corrected')
            result.corrected++;
        if (r.consolidation === 'consolidated')
            result.consolidated++;
        if (r.at === null)
            continue;
        result.latestAt = Math.max(result.latestAt ?? 0, r.at);
        if (r.at > now || r.at <= now - 2 * week)
            continue;
        if (r.at > now - week) {
            result.recent++;
            if (r.outcome === 'correct')
                result.recentCorrect++;
        }
        else {
            result.previous++;
            if (r.outcome === 'correct')
                result.previousCorrect++;
        }
    }
    return result;
}
//# sourceMappingURL=history.js.map