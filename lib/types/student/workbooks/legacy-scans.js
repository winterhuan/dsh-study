import { pageSchema } from "./schema.js";
function readResponse(row) {
    return {
        number: row.number, prompt: row.prompt, reference: row.reference, response: row.response, teacher: row.teacher, status: row.status,
        ...(row.skill_hint === null ? {} : { skillHint: row.skill_hint }),
        ...(row.first_status === null ? {} : { responseEvidence: {
                firstResponseStatus: row.first_status, firstResponse: row.first_response, correctedResponse: row.corrected_response,
                ...(row.marking === null ? {} : { marking: row.marking }),
            } }),
    };
}
export function legacyScans(db) {
    const filter = '1', order = 'p.rowid', params = [];
    const pages = db.prepare(`SELECT * FROM workbook_pages p WHERE ${filter} ORDER BY ${order}`).all(...params);
    if (!pages.length)
        return [];
    const children = (table, by = 'c.page_id') => {
        const query = table === 'workbook_question_knowledge_points'
            ? 'SELECT c.*, k.name FROM workbook_question_knowledge_points c LEFT JOIN knowledge_points k ON k.id=c.knowledge_point_id AND k.owner=c.owner'
            : `SELECT c.* FROM ${table} c`;
        const groups = new Map();
        const rows = db.prepare(`${query} JOIN workbook_pages p ON p.id=c.page_id WHERE ${filter} ORDER BY ${by},c.pos`).iterate(...params);
        for (const row of rows) {
            const id = String(row.page_id);
            if (!groups.has(id))
                groups.set(id, []);
            groups.get(id).push(row);
        }
        return (id) => groups.get(id) ?? [];
    };
    const photos = children('workbook_photos'), lessons = children('workbook_page_lessons'), questions = children('workbook_questions');
    const points = children('workbook_question_knowledge_points', 'c.page_id,c.question_index');
    const attempts = children('workbook_attempts'), links = children('workbook_attempt_links', 'c.page_id,c.attempt_pos');
    return pages.map(page => {
        const id = String(page.id);
        const targets = Map.groupBy(points(id), row => row.question_index);
        const sources = Map.groupBy(links(id), row => row.attempt_pos);
        const key = photos(id).find(photo => photo.is_key);
        return pageSchema.parse({
            id, workbookId: page.workbook, number: page.num, revision: page.rev, title: page.title, state: page.state,
            indexHash: page.index_hash, round: page.round, date: page.date, submitted: page.submitted, archived: !!page.archived,
            sourceId: photos(id).find(photo => photo.is_source)?.id ?? id, ...(key ? { answerKey: key.id } : {}),
            photos: photos(id).map(p => ({
                id: p.id, sha256: p.sha256, mediaType: p.media_type, width: p.width, height: p.height, state: p.state, error: p.error, requestId: p.request_id,
                ...(p.session_id === null ? {} : { sessionId: p.session_id }), ...(p.started_at === null ? {} : { startedAt: p.started_at }),
                ...(p.provider === null ? {} : { model: { provider: p.provider, model: p.model } }),
            })),
            lessons: lessons(id).map(row => row.lesson_id), questions: questions(id).map(readResponse),
            attributions: questions(id).map(({ pos: index, reviewed_at: reviewedAt }) => {
                if (reviewedAt === null)
                    return { index, status: 'pending' };
                const selected = targets.get(index);
                if (!selected)
                    return { index, status: 'no-match', reviewedAt };
                return { index, status: 'linked', reviewedAt, targets: selected.map(t => ({
                        knowledgePointId: t.knowledge_point_id, name: t.name,
                        ...(t.lesson_id === null ? {} : { lessonId: t.lesson_id }), ...(t.concept_id === null ? {} : { conceptId: t.concept_id }),
                    })) };
            }),
            results: attempts(id).map(r => ({
                index: r.question_index, round: r.round, at: r.at, sessionId: r.session_id, sourceId: r.source_id ?? id, online: !!r.online,
                question: readResponse(r), links: (sources.get(r.pos) ?? []).map(l => ({
                    bookId: l.book_id, pageId: l.textbook_page_id, label: l.label, contentSha256: l.content_sha256,
                    ...(l.lesson_id === null ? {} : { lessonId: l.lesson_id }), ...(l.concept_id === null ? {} : { conceptId: l.concept_id }),
                    ...(l.index_sha256 === null ? {} : { indexSha256: l.index_sha256 }),
                })),
            })),
        });
    });
}
//# sourceMappingURL=legacy-scans.js.map