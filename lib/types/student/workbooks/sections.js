import { assignedScope } from "./scope.js";
import { randomUUID } from 'node:crypto';
export function readScope(row, lessons) {
    switch (row.scope) {
        case 'lessons': return { kind: 'lessons', lessons };
        case 'unit': return { kind: 'unit', unitId: Number(row.unit_id) };
        case 'whole': return { kind: 'whole', title: String(row.title) };
        default: return { kind: 'pending' };
    }
}
/** Scope identity is the verified set of chapter IDs, not a scan title or page number. */
export function resolveSection(db, book, page, index) {
    let scope = assignedScope(page, index);
    let title = '待核对', unit = null;
    const chapters = [];
    if (scope.kind === 'lessons') {
        const ids = new Set(scope.lessons);
        if (ids.size !== scope.lessons.length)
            throw new Error('请勿重复选择课文');
        const lookup = db.prepare('SELECT * FROM lessons WHERE book_id=? AND chapter_id=? AND retired_at IS NULL');
        for (const id of ids) {
            const chapter = lookup.get(book.bookId, book.bookId + ':' + id);
            if (chapter)
                chapters.push(chapter);
        }
        if (chapters.length !== ids.size) {
            if (page.assignments?.[index])
                throw new Error('课文不属于当前教材');
            chapters.length = 0;
            scope = { kind: 'pending' };
        }
        else {
            chapters.sort((a, b) => Number(a.position) - Number(b.position) || String(a.chapter_id).localeCompare(String(b.chapter_id)));
            title = chapters.map(l => l.title).join(' · ');
            if (chapters.every(l => l.unit_id === chapters[0].unit_id) && chapters[0].unit_id != null)
                unit = Number(chapters[0].unit_id);
        }
    }
    else if (scope.kind === 'unit') {
        const row = db.prepare('SELECT title FROM units WHERE book_id=? AND unit_id=?').get(book.bookId, scope.unitId);
        if (!row)
            throw new Error('单元不属于当前教材');
        unit = scope.unitId;
        title = `${row.title} · 综合练习`;
    }
    else if (scope.kind === 'whole')
        title = scope.title;
    const candidates = db.prepare(`SELECT id FROM workbook_sections WHERE workbook_id=? AND scope=? AND unit_id IS ?
    AND (scope!='whole' OR title=?)`).all(book.id, scope.kind, unit, title);
    const keys = new Set(chapters.map(c => c.chapter_id));
    const lookup = db.prepare('SELECT lesson_id FROM workbook_section_lessons WHERE section_id=?');
    for (const row of candidates) {
        const prior = lookup.all(row.id);
        if (prior.length !== keys.size || !prior.every(l => keys.has(l.lesson_id)))
            continue;
        db.prepare('UPDATE workbook_sections SET title=? WHERE id=? AND title!=?').run(title, row.id, title);
        return String(row.id);
    }
    const id = randomUUID();
    db.prepare(`INSERT INTO workbook_sections(id,workbook_id,title,position,scope,unit_id)
    SELECT ?,?,?,COALESCE(MAX(position)+1,0),?,? FROM workbook_sections WHERE workbook_id=?`).run(id, book.id, title, scope.kind, unit, book.id);
    const add = db.prepare('INSERT INTO workbook_section_lessons VALUES(?,?,?)');
    chapters.forEach((chapter, i) => add.run(id, chapter.chapter_id, i));
    return id;
}
export function listSections(db, owner) {
    const rows = db.prepare(`WITH placed AS (
    SELECT q.section_id,x.page_id,x.question_index,q.position,q.phase,q.round FROM workbook_questions q
      JOIN workbook_question_sources x ON x.question_id=q.question_id
    UNION ALL SELECT section_id,page_id,NULL,NULL,NULL,NULL FROM workbook_scan_placements
    ) SELECT s.*,w.textbook_id,x.page_id,x.phase,a.judgment,a.display_response
    FROM workbook_sections s JOIN workbooks w ON w.id=s.workbook_id JOIN placed x ON x.section_id=s.id
    JOIN workbook_scans p ON p.id=x.page_id AND p.workbook=w.id AND p.archived=0
    LEFT JOIN workbook_answer_sources r ON r.page_id=x.page_id AND r.question_index=x.question_index AND r.round=x.round
    LEFT JOIN answers a ON a.id=r.answer_id WHERE w.owner=? ORDER BY w.rowid,s.scope='pending',s.position,x.position`).all(owner);
    return [...Map.groupBy(rows, r => r.id).values()].map(group => {
        const row = group[0], id = String(row.id);
        const lessons = db.prepare('SELECT lesson_id FROM workbook_section_lessons WHERE section_id=? ORDER BY position').all(id)
            .map(l => String(l.lesson_id).slice(String(row.textbook_id).length + 1));
        return { id, workbookId: String(row.workbook_id), title: String(row.title), scope: readScope(row, lessons), lessons,
            pageIds: [...new Set(group.map(r => String(r.page_id)))], total: group.filter(r => r.phase !== null).length,
            done: group.filter(r => r.phase === 'complete').length, wrong: group.filter(r => r.phase === 'complete' && (r.judgment === 'wrong' || r.judgment === 'partial')).length,
            written: group.filter(r => String(r.display_response ?? '').trim()).length, review: group.filter(r => r.phase === 'review').length,
            editing: group.filter(r => r.phase === 'edit').length };
    });
}
//# sourceMappingURL=sections.js.map