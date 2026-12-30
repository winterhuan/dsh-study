import { randomUUID, createHash } from 'node:crypto';
import { z } from 'zod';
import { migrateTables } from "../shared-io.js";
import { publishQuestionChange } from "../mistakes/projections.js";
import { ownerParts } from "../records/learning.js";
import { mistakeSchema } from "../mistakes/schema.js";
import { paperTables } from "./paper-tables.js";
import { hasTable } from "./paper-versions.js";
import { evidenceColumns, evidenceFields, rawResponse } from "./paper-answers.js";
import { schoolQuestionSchema } from "./school-schema.js";
const tables = `
DROP INDEX IF EXISTS school_single_attempt;
CREATE UNIQUE INDEX IF NOT EXISTS school_import_attempt ON attempts(paper_id) WHERE source='school' AND attempt_code IS NULL;
CREATE TABLE IF NOT EXISTS school_pages(
  paper TEXT NOT NULL REFERENCES papers, page TEXT NOT NULL, position INTEGER NOT NULL,
  PRIMARY KEY(paper,page), UNIQUE(paper,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_page_revisions(
  id INTEGER PRIMARY KEY, paper TEXT NOT NULL, page TEXT NOT NULL, revision INTEGER NOT NULL,
  operation TEXT NOT NULL, reviewed INTEGER NOT NULL CHECK(reviewed IN (0,1)), at INTEGER NOT NULL,
  reviewer TEXT NOT NULL, digest TEXT NOT NULL, UNIQUE(paper,page,revision), UNIQUE(paper,page,operation),
  FOREIGN KEY(paper,page) REFERENCES school_pages(paper,page)
) STRICT;
CREATE TABLE IF NOT EXISTS school_transcripts(
  id INTEGER PRIMARY KEY, revision_id INTEGER NOT NULL REFERENCES school_page_revisions,
  slot TEXT NOT NULL, position INTEGER NOT NULL, number TEXT NOT NULL, stem TEXT NOT NULL, reference_answer TEXT,
  response TEXT NOT NULL, judgment TEXT NOT NULL, first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT,
  UNIQUE(revision_id,slot), UNIQUE(revision_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_parts(
  transcript INTEGER NOT NULL REFERENCES school_transcripts, position INTEGER NOT NULL,
  prompt TEXT NOT NULL, response TEXT NOT NULL, reference_answer TEXT, judgment TEXT NOT NULL,
  first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT, PRIMARY KEY(transcript,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_regions(
  transcript INTEGER NOT NULL REFERENCES school_transcripts, position INTEGER NOT NULL,
  pageId TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL, width REAL NOT NULL, height REAL NOT NULL,
  PRIMARY KEY(transcript,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_revoked_notes(
  mistake TEXT PRIMARY KEY, paper TEXT NOT NULL REFERENCES papers, reference TEXT NOT NULL, note TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS school_revoked_tags(
  mistake TEXT NOT NULL REFERENCES school_revoked_notes ON DELETE CASCADE, position INTEGER NOT NULL,
  tag TEXT NOT NULL, PRIMARY KEY(mistake,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_revoked_links(
  mistake TEXT NOT NULL REFERENCES school_revoked_notes ON DELETE CASCADE, position INTEGER NOT NULL,
  bookId TEXT NOT NULL, pageId TEXT NOT NULL, lessonId TEXT, conceptId TEXT, indexSha256 TEXT,
  contentSha256 TEXT NOT NULL, label TEXT NOT NULL, PRIMARY KEY(mistake,position)
) STRICT;`;
const annotations = z.object(mistakeSchema.shape).pick({ reference: true, note: true, links: true, errorTags: true });
/** A v4 revocation could leave annotations without a retained mistake. Consume them on reactivation. */
export function revokedAnnotations(db, paper, id) {
    const note = db.prepare('SELECT reference,note FROM school_revoked_notes WHERE paper=? AND mistake=?').get(paper, id);
    if (!note)
        return;
    const errorTags = db.prepare('SELECT tag FROM school_revoked_tags WHERE mistake=? ORDER BY position').all(id).map(r => r.tag);
    const links = db.prepare(`SELECT bookId,pageId,lessonId,conceptId,indexSha256,contentSha256,label
    FROM school_revoked_links WHERE mistake=? ORDER BY position`).all(id).map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)));
    return annotations.parse({ ...note, errorTags, links });
}
export function schoolDigest(questions) {
    return createHash('sha256').update(JSON.stringify(schoolQuestionSchema.array().parse(questions))).digest('hex');
}
export function insertSchool(db, owner, batch, pages, receipt, now) {
    const { learnerId, termId } = ownerParts(owner);
    db.prepare(`INSERT INTO papers(id,owner,subject_id,title,source,exam_date,created_at,updated_at,receipt)
    VALUES(?,?,?,?,'school',?,?,?,?)`).run(batch.id, owner, batch.subject, batch.title, batch.date, now, now, receipt);
    db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,paper_id,started_at,mode,status,actual_date)
    VALUES(?,?,?,?,'school',?,?,'paper','review',?)`).run(randomUUID(), owner, learnerId, termId, batch.id, now, batch.date);
    pages.forEach((page, i) => db.prepare('INSERT INTO school_pages VALUES(?,?,?)').run(batch.id, page, i));
}
export function readTranscript(db, revision) {
    return db.prepare('SELECT * FROM school_transcripts WHERE revision_id=? ORDER BY position').all(revision).map(q => {
        const parts = db.prepare('SELECT * FROM school_parts WHERE transcript=? ORDER BY position').all(Number(q.id)).map(p => ({
            prompt: p.prompt, answer: p.response, reference: p.reference_answer ?? '', judgment: p.judgment, ...evidenceFields(p),
        }));
        const regions = db.prepare('SELECT pageId,x,y,width,height FROM school_regions WHERE transcript=? ORDER BY position').all(Number(q.id));
        return schoolQuestionSchema.parse({ id: q.slot, number: q.number, stem: q.stem, reference: q.reference_answer ?? '',
            answer: q.response, judgment: q.judgment, ...evidenceFields(q), ...(parts.length && { parts }), regions });
    });
}
export function recordPage(db, input, current = true) {
    const { paper, page, revision, operation, reviewed, at, reviewer, questions } = input;
    const rev = db.prepare(`INSERT INTO school_page_revisions(paper,page,revision,operation,reviewed,at,reviewer,digest)
    VALUES(?,?,?,?,?,?,?,?)`).run(paper, page, revision, operation, Number(reviewed), at, reviewer, schoolDigest(questions)).lastInsertRowid;
    questions.forEach((q, i) => {
        const entry = db.prepare(`INSERT INTO school_transcripts(revision_id,slot,position,number,stem,reference_answer,response,judgment,first_status,first_response,corrected_response,marking)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(rev, q.id, i, q.number, q.stem, q.reference || null, q.answer, q.judgment, ...evidenceColumns(q.responseEvidence)).lastInsertRowid;
        q.regions.forEach((r, n) => db.prepare('INSERT INTO school_regions VALUES(?,?,?,?,?,?,?)').run(entry, n, r.pageId, r.x, r.y, r.width, r.height));
        q.parts?.forEach((p, n) => db.prepare('INSERT INTO school_parts VALUES(?,?,?,?,?,?,?,?,?,?)').run(entry, n, p.prompt, p.answer, p.reference || null, p.judgment, ...evidenceColumns(p.responseEvidence)));
    });
    if (current)
        projectPage(db, input);
    return Number(rev);
}
function projectPage(db, { paper, page, reviewed, at, questions }) {
    const attempt = db.prepare(`SELECT a.id,a.owner,p.subject_id,s.position FROM attempts a JOIN papers p ON p.id=a.paper_id
    JOIN school_pages s ON s.paper=p.id WHERE a.paper_id=? AND s.page=? AND a.source='school' AND a.attempt_code IS NULL`).get(paper, page);
    const attemptId = String(attempt.id);
    const prior = db.prepare('SELECT * FROM paper_questions WHERE paper_id=? AND page_id=?').all(paper, page);
    const existing = new Map(prior.map(r => [String(r.slot), r]));
    // A replacement OCR pass may retire provisional slots. They remain in transcript history.
    for (const r of prior) {
        if (questions.some(q => q.id === r.slot))
            continue;
        db.prepare('DELETE FROM answers WHERE attempt_id=? AND slot=? AND confirmed=0').run(attemptId, String(r.slot));
        db.prepare('DELETE FROM paper_questions WHERE id=?').run(Number(r.id));
        db.prepare(`DELETE FROM questions WHERE id=? AND review_status='pending' AND NOT EXISTS(SELECT 1 FROM answers WHERE question_id=questions.id)
      AND NOT EXISTS(SELECT 1 FROM paper_questions WHERE question_id=questions.id)`).run(String(r.question_id));
    }
    questions.forEach((q, i) => {
        const old = existing.get(q.id), id = old ? String(old.question_id) : randomUUID();
        const position = Number(attempt.position) * 150 + i;
        if (!old) {
            db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,created_at) VALUES(?,?,?,'school',?,?,?)`).run(id, String(attempt.owner), String(attempt.subject_id), q.stem, q.reference || null, at);
            db.prepare(`INSERT INTO paper_questions(paper_id,page_id,slot,question_id,position,number,points)
        VALUES(?,?,?,?,?,?,?)`).run(paper, page, q.id, id, position, q.number, 1);
        }
        else {
            if (old.stem !== q.stem || (old.reference_answer ?? '') !== q.reference) {
                db.prepare(`UPDATE questions SET stem=?,reference_answer=CASE WHEN ? THEN ? ELSE reference_answer END,revision=revision+1 WHERE id=?`)
                    .run(q.stem, Number((old.reference_answer ?? '') !== q.reference), q.reference || null, id);
                if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='question_amendments'").get()) {
                    if ((old.reference_answer ?? '') !== q.reference)
                        db.prepare('DELETE FROM question_amendments WHERE question_id=?').run(id);
                    publishQuestionChange(db, id, 'content');
                }
            }
            db.prepare('UPDATE paper_questions SET position=?,number=? WHERE id=?').run(position, q.number, Number(old.id));
        }
        db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,number,response,display_response,judgment,grading,answered_at,confirmed,first_status,first_response,corrected_response,marking)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(attempt_id,slot) DO UPDATE SET
      position=excluded.position,number=excluded.number,response=CASE WHEN answers.confirmed THEN answers.response ELSE excluded.response END,display_response=excluded.display_response,
      judgment=excluded.judgment,grading=excluded.grading,confirmed=excluded.confirmed,first_status=excluded.first_status,
      first_response=excluded.first_response,corrected_response=excluded.corrected_response,marking=excluded.marking`)
            .run(randomUUID(), attemptId, id, q.id, position, q.number, rawResponse(q.answer, q.responseEvidence), q.answer, q.judgment, reviewed ? 'parent' : 'transcribed', at, Number(reviewed && q.judgment !== 'unknown'), ...evidenceColumns(q.responseEvidence));
    });
    const incomplete = db.prepare(`SELECT 1 FROM school_pages p WHERE p.paper=? AND NOT COALESCE((SELECT reviewed FROM school_page_revisions r
    WHERE r.paper=p.paper AND r.page=p.page ORDER BY revision DESC LIMIT 1),0) LIMIT 1`).get(paper);
    db.prepare('UPDATE papers SET updated_at=MAX(updated_at,?),row_revision=row_revision+1 WHERE id=?').run(at, paper);
    db.prepare('UPDATE attempts SET status=?,submitted_at=COALESCE(submitted_at,?),row_revision=row_revision+1 WHERE id=?').run(incomplete ? 'review' : 'confirmed', at, attemptId);
}
export function ensureSchoolStorage(db, batch) {
    migrateTables(db, () => {
        db.exec(paperTables + tables);
        if (!hasTable(db, 'school_papers'))
            return;
        for (const r of db.prepare('SELECT * FROM school_papers ORDER BY rowid').all()) {
            const paper = String(r.id), pages = z.array(z.string()).parse(JSON.parse(String(r.manifest)));
            const history = db.prepare(`SELECT *,MAX(revision) OVER(PARTITION BY page) AS latest FROM school_reviews
        WHERE paper=? ORDER BY at,revision`).all(paper);
            insertSchool(db, String(r.owner), batch(paper), pages, String(r.receipt), Number(history[0]?.at ?? 0));
            for (const h of history) {
                const questions = schoolQuestionSchema.array().parse(JSON.parse(String(h.body)));
                const rev = recordPage(db, { paper, page: String(h.page), revision: Number(h.revision), operation: String(h.operation),
                    reviewed: !!h.reviewed, at: Number(h.at), reviewer: String(h.reviewer), questions }, h.latest === h.revision);
                if (schoolDigest(readTranscript(db, rev)) !== schoolDigest(questions))
                    throw new Error('学校试卷迁移校验失败');
            }
        }
        if (hasTable(db, 'school_mistake_metadata')) {
            for (const r of db.prepare('SELECT * FROM school_mistake_metadata').all()) {
                const id = String(r.question), value = annotations.parse(JSON.parse(String(r.body)));
                db.prepare('INSERT INTO school_revoked_notes VALUES(?,?,?,?)').run(id, String(r.paper), value.reference, value.note);
                value.errorTags.forEach((tag, i) => db.prepare('INSERT INTO school_revoked_tags VALUES(?,?,?)').run(id, i, tag));
                value.links.forEach((l, i) => db.prepare('INSERT INTO school_revoked_links VALUES(?,?,?,?,?,?,?,?,?)')
                    .run(id, i, l.bookId, l.pageId, l.lessonId ?? null, l.conceptId ?? null, l.indexSha256 ?? null, l.contentSha256, l.label));
            }
        }
        db.exec('DROP TABLE school_reviews; DROP TABLE IF EXISTS school_mistake_metadata; DROP TABLE school_papers');
    });
}
//# sourceMappingURL=school-rows.js.map