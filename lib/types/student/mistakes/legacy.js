import { randomUUID } from 'node:crypto';
import { captureSchema, mistakeSchema } from "./schema.js";
import { workbookSource } from "../workbooks/associations.js";
export class PreviousMistakes {
    db;
    constructor(db) {
        this.db = db;
    }
    read(key) {
        const db = this.db;
        if (key.startsWith('batch/')) {
            const row = db.prepare('SELECT * FROM mistake_batches WHERE key=?').get(key);
            const pages = db.prepare('SELECT * FROM mistake_photos WHERE batch=? ORDER BY pos').all(row.id).map(p => ({
                id: p.id, sha256: p.sha256, mediaType: p.mediaType, width: p.width, height: p.height, state: p.state, error: p.error, requestId: p.requestId,
                ...(p.sessionId !== null && { sessionId: p.sessionId }), ...(p.startedAt !== null && { startedAt: p.startedAt }),
                ...(p.provider !== null && { model: { provider: p.provider, model: p.model } }),
            }));
            return captureSchema.parse({ id: row.id, title: row.title, subject: row.subject, date: row.date, closed: !!row.closed, ...(row.school_paper && { schoolPaper: true }), pages });
        }
        const row = db.prepare('SELECT * FROM mistake_questions WHERE key=?').get(key);
        const id = String(row.id);
        const responses = new Map(db.prepare('SELECT * FROM mistake_responses WHERE id=?').all(id).map(r => [r.part, {
                firstResponseStatus: r.firstResponseStatus, firstResponse: r.firstResponse, correctedResponse: r.correctedResponse,
                ...(r.marking !== null && { marking: r.marking }),
            }]));
        const parts = db.prepare('SELECT * FROM mistake_parts WHERE id=? ORDER BY pos').all(id).map(p => ({
            prompt: p.prompt, answer: p.answer, reference: p.reference, judgment: p.judgment, ...(responses.has(p.pos) && { responseEvidence: responses.get(p.pos) }),
        }));
        const school = db.prepare('SELECT paperId,questionId,pageId FROM mistake_school_sources WHERE id=?').get(id);
        const exam = db.prepare('SELECT paperId,versionId,attemptId,questionId FROM mistake_exam_sources WHERE id=?').get(id);
        const workbook = db.prepare('SELECT * FROM mistake_workbook_attempts WHERE id=?').get(id);
        const links = db.prepare('SELECT * FROM mistake_links WHERE id=? ORDER BY pos').all(id).map(l => ({
            bookId: l.bookId, pageId: l.pageId, contentSha256: l.contentSha256, label: l.label,
            ...(l.lessonId !== null && { lessonId: l.lessonId }), ...(l.conceptId !== null && { conceptId: l.conceptId }), ...(l.indexSha256 !== null && { indexSha256: l.indexSha256 }),
        }));
        return mistakeSchema.parse({
            id, batchId: row.batchId, number: row.number, stem: row.stem, answer: row.answer, reference: row.reference, note: row.note,
            judgment: row.judgment, grading: row.grading, confirmed: !!row.confirmed, links,
            ...(parts.length && { parts }), ...(responses.has(-1) && { responseEvidence: responses.get(-1) }),
            ...(school && { schoolSource: school }), ...(workbook && { workbookSource: this.attempt(id) }),
            ...(exam && { examSource: { ...exam, photos: db.prepare('SELECT photo FROM mistake_exam_photos WHERE id=? ORDER BY pos').all(id).map(r => r.photo) } }),
            regions: db.prepare('SELECT pageId,x,y,width,height FROM mistake_regions WHERE id=? ORDER BY pos').all(id),
            errorTags: db.prepare('SELECT tag FROM mistake_tags WHERE id=? ORDER BY pos').all(id).map(r => r.tag),
        });
    }
    attempt(id) {
        const source = this.db.prepare(`SELECT p.workbook AS workbookId, p.id AS pageId, coalesce(a.source_id,p.id) AS sourceId,
      a.round, a.question_index AS 'index', q.reviewed_at FROM mistake_workbook_attempts m
      JOIN workbook_attempts a USING(page_id,question_index,round) JOIN workbook_pages p ON p.id=a.page_id JOIN workbook_questions q ON q.page_id=a.page_id AND q.pos=a.question_index WHERE m.id=?`).get(id);
        const points = this.db.prepare(`SELECT k.id,k.name,k.subject FROM mistake_workbook_attempts m
      JOIN workbook_question_knowledge_points q USING(page_id,question_index) JOIN knowledge_points k ON k.id=q.knowledge_point_id
      WHERE m.id=? ORDER BY q.pos`).all(id);
        const { reviewed_at, ...ref } = source;
        return { ...ref, ...(points.length ? { points } : reviewed_at !== null ? { noMatch: true } : {}) };
    }
}
/** Use only a unique, closed, explicitly labelled source batch and a unique incorrect occurrence.
 * A photo corroborates an edited transcription during import. It is never part of the new identity. */
function restoreProvenance(rows, snapshot) {
    const captures = new Map(rows.flatMap(({ value }) => value && 'pages' in value ? [[value.id, value]] : []));
    const books = new Map(snapshot.books.map(w => [w.id, w]));
    const printed = (s) => s.normalize('NFKC').replace(/\s+/gu, '');
    const sources = snapshot.pages.flatMap(p => {
        const book = books.get(p.workbookId);
        return p.results.filter(r => r.question.status === 'wrong').map(r => ({ p, r, book,
            title: `${book.title} · 第 ${p.number} 页`, source: workbookSource(p, r, book.subject) }));
    });
    const key = (s) => JSON.stringify([s.workbookId, s.pageId, s.index, s.round]);
    const matches = new Map();
    for (const { value: q } of rows) {
        if (!q || !('stem' in q) || !q.confirmed || q.examSource || q.schoolSource)
            continue;
        const batch = captures.get(q.batchId);
        if (!batch?.closed || batch.schoolPaper)
            continue;
        const found = sources.filter(({ p, r, book, title, source }) => {
            if (q.workbookSource)
                return key(q.workbookSource) === key(source);
            if (batch.subject !== book.subject || title !== batch.title || printed(q.number) !== printed(r.question.number))
                return false;
            const receipt = q.note.split('\n', 1)[0] === title && batch.pages.some(photo => p.photos.some(src => src.sha256 === photo.sha256));
            return receipt || printed(q.stem) === printed(r.question.prompt) && printed(q.answer) === printed(r.question.response);
        });
        if (found.length !== 1)
            continue;
        const id = key(found[0].source);
        const prior = matches.get(id) ?? [];
        prior.push(q);
        matches.set(id, prior);
    }
    for (const { source } of sources) {
        const match = matches.get(key(source));
        if (match?.length === 1)
            match[0].workbookSource ??= source;
    }
}
/** Hold projections only in process memory until all source answers have been migrated. */
export function stageMistakes(db) {
    const present = (table) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
    if (!present('mistake_current'))
        return;
    const previous = new PreviousMistakes(db);
    const entries = db.prepare('SELECT * FROM mistake_current ORDER BY rowid').all().map(row => {
        const key = String(row.key);
        let value = null;
        if ('body' in row) {
            if (row.body !== null) {
                const raw = JSON.parse(String(row.body));
                if (raw.workbookSource)
                    delete raw.workbookSource.skill;
                value = key.startsWith('batch/') ? captureSchema.parse(raw) : mistakeSchema.parse(raw);
            }
        }
        else if (!row.deleted)
            value = previous.read(key);
        if (value && key !== ('pages' in value ? 'batch/' : 'question/') + value.id)
            throw new Error('旧错题编号与内容不一致');
        return { key, revision: Number(row.revision), operation: String(row.operation_id), digest: String(row.operation_hash), value };
    });
    const revisions = present('mistake_link_revisions') ? db.prepare('SELECT * FROM mistake_link_revisions').all() : [];
    for (const table of ['link_revisions', 'links', 'regions', 'tags', 'responses', 'parts', 'exam_photos', 'exam_sources', 'school_sources',
        'workbook_attempts', 'questions', 'photos', 'batches', 'current'])
        db.exec(`DROP TABLE IF EXISTS mistake_${table}`);
    db.exec('CREATE TEMP TABLE legacy_mistake_questions(id TEXT PRIMARY KEY,question_id TEXT NOT NULL)');
    return {
        prepare(data, owner, store) {
            restoreProvenance(entries, store.snapshot(owner));
            const insert = db.prepare('INSERT INTO mistake_current(key,owner,revision,operation_id,operation_hash,deleted) VALUES(?,?,?,?,?,?)');
            const question = db.prepare('INSERT INTO legacy_mistake_questions VALUES(?,?)');
            for (const { key, value, revision, operation, digest } of entries) {
                if (!value || 'pages' in value) {
                    insert.run(key, owner, revision, operation, digest, Number(!value));
                    if (value)
                        data.save(key, value);
                    continue;
                }
                const s = value.workbookSource;
                if (s) {
                    const row = db.prepare(`SELECT a.question_id FROM workbook_answer_sources w JOIN answers a ON a.id=w.answer_id
            WHERE w.workbook_id=? AND w.page_id=? AND w.question_index=? AND w.round=?`).get(s.workbookId, s.pageId, s.index, s.round);
                    if (!row)
                        throw new Error('旧错题缺少对应练习作答');
                    question.run(value.id, row.question_id);
                }
                else if (!value.schoolSource && !value.examSource) {
                    const id = randomUUID();
                    question.run(value.id, id);
                    data.seedStandalone(value, id);
                }
            }
        },
        translate(migrate) {
            for (const { value } of entries)
                if (value && 'stem' in value)
                    value.links = value.links.map(migrate);
        },
        finish(data, owner) {
            const insert = db.prepare('INSERT INTO mistake_current(key,owner,revision,operation_id,operation_hash,deleted) VALUES(?,?,?,?,?,0)');
            for (const { key, value, revision, operation, digest } of entries) {
                if (!value || !('stem' in value))
                    continue;
                insert.run(key, owner, revision, operation, digest);
                data.save(key, value);
            }
            const add = db.prepare('INSERT INTO mistake_link_revisions VALUES(?,?,?)');
            for (const row of revisions) {
                const history = 'prior_json' in row ? JSON.parse(String(row.prior_json)) : [row.previous];
                for (const revision of history)
                    add.run(row.key, row.current_revision, revision);
            }
            db.exec('DROP TABLE temp.legacy_mistake_questions');
        },
    };
}
//# sourceMappingURL=legacy.js.map