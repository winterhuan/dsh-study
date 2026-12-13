/**
 * Group authorized `kind === 'writing'` submissions by lesson to surface draft-to-revision growth.
 * Strictly read-only, never assigns essay scores or mastery percentages.
 */
export function deriveWritingPortfolio(evidence, chineseBookIds) {
    const groups = new Map();
    for (const row of evidence) {
        if (row.selection?.kind !== 'writing')
            continue;
        if (chineseBookIds && !chineseBookIds.has(row.selection.bookId))
            continue;
        if (!row.answer.trim())
            continue;
        const key = `${row.selection.bookId}:${row.selection.lessonId}`;
        const list = groups.get(key) ?? [];
        list.push(row);
        groups.set(key, list);
    }
    const entries = [];
    for (const [key, rows] of groups) {
        const ordered = [...rows].sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || a.id.localeCompare(b.id));
        const first = ordered[0];
        const latest = ordered.at(-1);
        if (first.selection?.kind !== 'writing')
            continue;
        entries.push({
            id: key,
            title: latest.title || first.title,
            bookId: first.selection.bookId,
            lessonId: first.selection.lessonId,
            firstDraft: first.answer.trim(),
            latestDraft: latest.answer.trim(),
            draftCount: ordered.length,
            firstAt: first.at,
            latestAt: latest.at,
            sessionId: latest.sessionId,
        });
    }
    return entries.sort((a, b) => (b.latestAt ?? 0) - (a.latestAt ?? 0)).slice(0, 30);
}
//# sourceMappingURL=writing-archive.js.map