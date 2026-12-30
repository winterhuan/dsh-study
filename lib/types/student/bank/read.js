import { materialReader } from "../workbooks/materials.js";
import { listSchema } from "./schema.js";
const activityFilter = `t.mode='bank' AND t.source IN ('targeted','correction','redo','variant')`;
export const ownedActivity = `FROM attempts t WHERE t.owner=? AND t.id=? AND ${activityFilter}`;
const mistake = `SELECT 1 FROM answers a JOIN mistakes m ON m.answer_id=a.id WHERE a.question_id=q.id
  AND a.confirmed=1 AND m.confirmed=1 AND m.status<>'revoked'`;
const sections = `SELECT 1 FROM workbook_questions w JOIN workbook_sections s ON s.id=w.section_id WHERE w.question_id=q.id`;
function criteria(owner, f) {
    const args = [owner], clauses = ['q.owner=?'];
    const add = (sql, ...params) => { clauses.push(sql); args.push(...params); };
    if (f.subject)
        add('q.subject_id=?', f.subject);
    if (f.status)
        add('q.review_status=?', f.status);
    if (f.search)
        add(`(instr(lower(coalesce(c.stem,q.stem)),lower(?)) OR EXISTS(SELECT 1 FROM question_knowledge_points qp
    JOIN knowledge_points k ON k.id=qp.knowledge_point_id WHERE qp.question_id=q.id AND
    (instr(lower(k.name),lower(?)) OR EXISTS(SELECT 1 FROM knowledge_aliases a WHERE a.knowledge_point_id=k.id AND instr(a.name_key,lower(?))))))`, f.search, f.search, f.search);
    if (f.pointId)
        add('EXISTS(SELECT 1 FROM question_knowledge_points WHERE question_id=q.id AND knowledge_point_id=?)', f.pointId);
    if (f.questionIds)
        add(`q.id IN (${f.questionIds.map(() => '?').join(',')})`, ...f.questionIds);
    if (f.sectionId)
        add(`EXISTS(${sections} AND s.id=?)`, f.sectionId);
    if (f.workbookId)
        add(`EXISTS(${sections} AND s.workbook_id=?)`, f.workbookId);
    if (f.paperId)
        add('EXISTS(SELECT 1 FROM paper_questions WHERE question_id=q.id AND paper_id=?)', f.paperId);
    if (f.mistakeId)
        add(`EXISTS(${mistake} AND m.id=?)`, f.mistakeId);
    if (f.bookId || f.unitId || f.lessonId) {
        const match = [], params = [];
        if (f.bookId) {
            match.push('book_id=?');
            params.push(f.bookId);
        }
        if (f.unitId) {
            match.push('unit_id=?');
            params.push(f.unitId);
        }
        if (f.lessonId) {
            match.push('chapter_id=?');
            params.push(f.lessonId);
        }
        add(`EXISTS(SELECT 1 FROM (
      SELECT l.book_id,l.unit_id,l.chapter_id FROM question_knowledge_points p JOIN lesson_knowledge_points lk USING(knowledge_point_id)
        JOIN lessons l ON l.chapter_id=lk.lesson_id WHERE p.question_id=q.id AND l.retired_at IS NULL
      UNION ALL SELECT b.textbook_id,coalesce(l.unit_id,s.unit_id),l.chapter_id FROM workbook_questions w
        JOIN workbook_sections s ON s.id=w.section_id JOIN workbooks b ON b.id=s.workbook_id
        LEFT JOIN workbook_section_lessons x ON x.section_id=s.id LEFT JOIN lessons l ON l.chapter_id=x.lesson_id
        WHERE w.question_id=q.id
    ) WHERE ${match.join(' AND ')})`, ...params);
    }
    switch (f.source) {
        case 'workbook':
            add(`EXISTS(${sections})`);
            break;
        case 'mistakes':
            add(`EXISTS(${mistake})`);
            break;
        case 'school':
        case 'generated':
            add(`EXISTS(SELECT 1 FROM paper_questions x JOIN papers p ON p.id=x.paper_id WHERE x.question_id=q.id AND p.source=?)`, f.source);
            break;
        case 'weak':
            add(`(SELECT a.judgment FROM answers a JOIN attempts t ON t.id=a.attempt_id WHERE a.question_id=q.id AND a.confirmed=1
       AND a.judgment IN ('wrong','partial','correct') ORDER BY coalesce(a.answered_at,t.submitted_at,t.started_at) DESC,a.rowid DESC LIMIT 1) IN ('wrong','partial')`);
            break;
        case 'manual':
            add(`(q.type='manual' OR q.manual=1)`);
            break;
        case 'suggested':
        case 'unresolved':
            add("q.review_status='pending'");
            add((f.source === 'unresolved' ? 'NOT ' : '') + `(EXISTS(SELECT 1 FROM question_proposals WHERE question_id=q.id))`);
            break;
    }
    return { sql: ' FROM questions q LEFT JOIN question_amendments c ON c.question_id=q.id WHERE ' + clauses.join(' AND '), args };
}
/** Scope first and paginate questions before expanding their many-to-many relations. */
export function readBank(db, owner, filter) {
    const { sql, args } = criteria(owner, filter);
    const offset = filter.offset ?? 0;
    const totals = db.prepare(`SELECT count(*) total,count(*) FILTER(WHERE review_status='pending') pending ${sql}`).get(...args);
    const items = db.prepare(`SELECT q.id,q.revision,q.manual,q.variant_of AS variant,q.subject_id subject,q.type,coalesce(c.stem,q.stem) stem,coalesce(c.reference_answer,q.reference_answer,'') reference,
    coalesce(q.explanation,'') explanation,q.review_status status ${sql} ORDER BY q.created_at DESC,q.rowid DESC LIMIT 20 OFFSET ?`).all(...args, offset);
    const linked = db.prepare(`SELECT k.id,k.subject_id subject,k.name FROM question_knowledge_points x JOIN knowledge_points k ON k.id=x.knowledge_point_id
    WHERE x.question_id=? ORDER BY x.position`);
    const suggested = db.prepare(`SELECT k.id,k.name,c.reason FROM question_proposals c JOIN knowledge_points k ON k.id=c.knowledge_point_id
    WHERE c.question_id=? UNION ALL SELECT NULL,name,reason FROM question_proposals WHERE question_id=? AND name IS NOT NULL`);
    const history = db.prepare(`SELECT a.id,t.source,a.judgment,a.score,a.response,a.answered_at AS 'at',a.confirmed,m.id AS mistakeId,
    a.corrected_response correctedResponse FROM answers a JOIN attempts t ON t.id=a.attempt_id
    LEFT JOIN mistakes m ON m.answer_id=a.id AND m.status<>'revoked' WHERE a.question_id=? AND t.owner=?
    ORDER BY coalesce(a.answered_at,t.submitted_at,t.started_at) DESC,a.rowid DESC`);
    const placements = db.prepare(`SELECT s.id,s.title,b.title workbook,w.number FROM workbook_questions w JOIN workbook_sections s ON s.id=w.section_id
    JOIN workbooks b ON b.id=s.workbook_id WHERE w.question_id=? AND b.owner=?`);
    const materials = materialReader(db, owner);
    const questions = items.map(q => ({ ...q, materials: materials(String(q.id)), manual: !!q.manual, variant: !!q.variant, points: linked.all(q.id), candidates: suggested.all(q.id, q.id), sections: placements.all(q.id, owner),
        answers: history.all(q.id, owner).map(a => ({ ...a, confirmed: !!a.confirmed })) }));
    return listSchema.parse({ kind: 'list', ...totals, offset, questions,
        open: db.prepare(`SELECT t.id,t.source,t.status,t.started_at startedAt,count(*) count FROM attempts t JOIN answers a ON a.attempt_id=t.id
      WHERE t.owner=? AND ${activityFilter} GROUP BY t.id ORDER BY t.status='graded',t.started_at DESC LIMIT 50`).all(owner),
        points: db.prepare('SELECT id,name,subject_id subject FROM knowledge_points WHERE owner=? ORDER BY subject_id,name').all(owner),
        books: db.prepare('SELECT book_id id,title,subject_id subject FROM textbooks WHERE archived_at IS NULL ORDER BY title').all(),
        units: db.prepare('SELECT unit_id id,book_id bookId,title FROM units WHERE EXISTS(SELECT 1 FROM lessons l WHERE l.unit_id=units.unit_id AND l.retired_at IS NULL) ORDER BY book_id,position').all(),
        lessons: db.prepare('SELECT chapter_id id,book_id bookId,unit_id unitId,title FROM lessons WHERE retired_at IS NULL ORDER BY book_id,position').all(),
        workbooks: db.prepare('SELECT id,title,textbook_id bookId FROM workbooks WHERE owner=? AND archived=0 ORDER BY title').all(owner),
        sections: db.prepare(`SELECT s.id,s.title,s.workbook_id workbookId FROM workbook_sections s JOIN workbooks w ON w.id=s.workbook_id
      WHERE w.owner=? AND w.archived=0 AND EXISTS(SELECT 1 FROM workbook_questions q WHERE q.section_id=s.id) ORDER BY s.position`).all(owner),
    });
}
//# sourceMappingURL=read.js.map