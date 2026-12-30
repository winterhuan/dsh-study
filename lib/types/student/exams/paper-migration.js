/** One-time conversion of legacy exam stores. Never publish mistakes from migration. */
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { migrateTables } from "../shared-io.js";
import { answerInputSchema, examPhotoSchema, examVersionSchema, reviewedAnswerSchema } from "./schema.js";
import { paperTables } from "./paper-tables.js";
import { clearDetails, hasTable, writeVersion } from "./paper-versions.js";
import { activityTables, archiveGrades, onlineInput, readInputs, readResult, readReview, recordResult, reservePhotos, writeReview } from "./paper-answers.js";
const resultSchema = z.object({ score: z.number(), totalPoints: z.number(), confirmedAt: z.number().int(), reviewerSessionId: z.string() });
const receipt = z.union([z.object({ id: z.string() }), z.object({ versionId: z.string() }), z.object({ attemptId: z.string(), questionId: z.string() })]);
const generation = z.object({ versionId: z.string().optional(), failed: z.boolean().optional() });
const legacy = ['exam_operations', 'exam_generations', 'exam_transcriptions', 'exam_hints', 'exam_corrections', 'exam_photos', 'exam_attempts', 'exam_versions', 'exam_papers'];
const sqlValue = (value) => value == null || typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint' || value instanceof Uint8Array ? value : String(value);
export function ensureExamStorage(db, code) {
    migrateTables(db, () => {
        addColumns(db, 'questions', ['rubric TEXT', 'hint TEXT', 'normalize_spaces INTEGER', 'case_sensitive INTEGER', 'updated_at INTEGER']);
        addColumns(db, 'answers', ['max_points REAL', 'seen_revision INTEGER']);
        addColumns(db, 'papers', ['first_mode TEXT', 'scope_title TEXT', 'kind TEXT', 'feedback TEXT', 'time_limit INTEGER', 'hints_allowed INTEGER']);
        addColumns(db, 'paper_results', ['total_points REAL']);
        migrateV5PaperSchema(db, code);
        if (tableColumns(db, 'attempts').has('version_id')) {
            db.exec(`DROP INDEX IF EXISTS attempts_version; DROP INDEX IF EXISTS school_import_attempt;
        ALTER TABLE attempts DROP COLUMN version_id;
        CREATE UNIQUE INDEX school_import_attempt ON attempts(paper_id) WHERE source='school' AND attempt_code IS NULL`);
        }
        if (tableColumns(db, 'papers').has('latest_version_id'))
            db.exec('ALTER TABLE papers DROP COLUMN latest_version_id');
        db.exec(paperTables + activityTables);
        if (hasTable(db, 'exam_papers'))
            convert(db, code);
        db.exec("UPDATE paper_transcriptions SET state='unknown' WHERE state='running'");
    });
}
function addColumns(db, table, fields) {
    const existing = tableColumns(db, table);
    if (!existing.size)
        return;
    for (const field of fields) {
        if (!existing.has(field.split(' ')[0]))
            db.exec(`ALTER TABLE ${table} ADD COLUMN ${field}`);
    }
}
function tableColumns(db, table) {
    return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(row => String(row.name)));
}
function migrateV5PaperSchema(db, code) {
    if (!hasTable(db, 'paper_versions') || !hasTable(db, 'paper_questions'))
        return;
    const oldQuestionColumns = tableColumns(db, 'paper_questions');
    if (!oldQuestionColumns.has('version_id'))
        return;
    const versions = db.prepare('SELECT * FROM paper_versions ORDER BY paper_id,version_number,rowid').all();
    const papers = db.prepare('SELECT * FROM papers').all();
    const paperById = new Map(papers.map(row => [String(row.id), row]));
    const versionById = new Map(versions.map(row => [String(row.version_id), row]));
    const currentVersion = new Map();
    for (const paper of papers) {
        const paperId = String(paper.id);
        const latest = paper.latest_version_id && versionById.has(String(paper.latest_version_id))
            ? String(paper.latest_version_id) : versions.filter(row => String(row.paper_id) === paperId).at(-1)?.version_id;
        if (latest)
            currentVersion.set(paperId, String(latest));
    }
    db.exec(`CREATE TABLE IF NOT EXISTS paper_version_aliases(
    version_id TEXT PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE
  ) STRICT`);
    const alias = db.prepare('INSERT INTO paper_version_aliases(version_id,paper_id) VALUES(?,?) ON CONFLICT(version_id) DO UPDATE SET paper_id=excluded.paper_id');
    const paperUpdate = db.prepare(`UPDATE papers SET latest_version_id=?,title=?,subject_id=?,book_id=?,total_score=?,duration_minutes=?,
    first_mode=?,scope_title=?,kind=?,feedback=?,time_limit=?,hints_allowed=?,row_revision=?,updated_at=? WHERE id=?`);
    for (const version of versions) {
        const paperId = String(version.paper_id);
        alias.run(String(version.version_id), paperId);
        if (currentVersion.get(paperId) !== String(version.version_id))
            continue;
        paperUpdate.run(...[paperId, version.title, version.subject, version.book_id, version.total_points, version.time_limit,
            version.first_mode, version.scope_title, version.kind, version.feedback, version.time_limit, version.hints_allowed,
            version.row_revision, version.created_at, paperId].map(sqlValue));
    }
    const oldQuestions = db.prepare('SELECT * FROM paper_questions ORDER BY rowid').all();
    const questionColumns = tableColumns(db, 'questions');
    const insertQuestion = db.prepare(`INSERT OR IGNORE INTO questions(
    id,owner,subject_id,type,stem,reference_answer,rubric,hint,normalize_spaces,case_sensitive,created_at,updated_at,revision
  ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const sourceRows = [...oldQuestions].sort((a, b) => Number(currentVersion.get(String(b.paper_id)) === String(b.version_id)) - Number(currentVersion.get(String(a.paper_id)) === String(a.version_id)));
    for (const row of sourceRows) {
        const paper = paperById.get(String(row.paper_id));
        if (!paper || !questionColumns.has('rubric'))
            continue;
        const createdAt = Number(paper.created_at ?? Date.now());
        insertQuestion.run(...[String(row.question_id), String(paper.owner), String(row.subject ?? paper.subject_id), String(row.type ?? 'short-answer'),
            String(row.stem ?? ''), row.reference_answer ?? null, row.rubric ?? null, row.hint ?? null,
            row.normalize_spaces == null ? null : Number(row.normalize_spaces), row.case_sensitive == null ? null : Number(row.case_sensitive),
            createdAt, createdAt, 1].map(sqlValue));
    }
    const attempts = hasTable(db, 'attempts')
        ? db.prepare('SELECT id,version_id FROM attempts WHERE version_id IS NOT NULL').all() : [];
    if (attempts.length) {
        const legacyCode = db.prepare('UPDATE attempts SET attempt_code=? WHERE id=? AND attempt_code IS NULL');
        for (const attempt of attempts)
            legacyCode.run(code(), String(attempt.id));
    }
    const answersReady = hasTable(db, 'answers');
    const answerInsert = answersReady ? db.prepare(`INSERT OR IGNORE INTO answers(id,attempt_id,question_id,slot,position,number,judgment,max_points,seen_revision)
    VALUES(lower(hex(randomblob(16))),?,?,?,?,?,'pending',?,(SELECT revision FROM questions WHERE id=?))`) : undefined;
    const answerUpdate = answersReady ? db.prepare(`UPDATE answers SET question_id=?,position=?,number=?,max_points=?,seen_revision=(SELECT revision FROM questions WHERE id=?)
    WHERE attempt_id=? AND slot=?`) : undefined;
    for (const attempt of attempts) {
        const versionId = String(attempt.version_id), version = versionById.get(versionId);
        if (!version || !answerInsert || !answerUpdate)
            continue;
        const rows = oldQuestions.filter(row => String(row.version_id) === versionId);
        for (const row of rows) {
            const questionId = String(row.question_id), slot = String(row.slot);
            answerInsert.run(...[String(attempt.id), questionId, slot, Number(row.position), String(row.number ?? ''), row.points ?? null, questionId].map(sqlValue));
            answerUpdate.run(...[questionId, Number(row.position), String(row.number ?? ''), row.points ?? null, questionId, String(attempt.id), slot].map(sqlValue));
        }
    }
    const selected = oldQuestions.filter(row => row.page_id != null ||
        (paperById.get(String(row.paper_id))?.source !== 'school' && currentVersion.get(String(row.paper_id)) === String(row.version_id)));
    const retained = new Set(selected.map(row => row.id));
    for (const row of oldQuestions)
        if (!retained.has(row.id))
            clearDetails(db, Number(row.id));
    if (hasTable(db, 'paper_results'))
        db.exec(`UPDATE paper_results SET total_points=(
    SELECT v.total_points FROM attempts a JOIN paper_versions v ON v.version_id=a.version_id
    WHERE a.id=paper_results.attempt_id) WHERE total_points IS NULL`);
    const receipts = ['paper_operations', 'paper_generations'].filter(table => hasTable(db, table));
    for (const table of receipts)
        db.exec(`ALTER TABLE ${table} RENAME TO old_${table}`);
    db.exec(activityTables);
    for (const table of receipts) {
        db.exec(`INSERT INTO ${table} SELECT * FROM old_${table}; DROP TABLE old_${table}`);
    }
    db.exec(`CREATE TABLE paper_questions_new(
    id INTEGER PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES papers, page_id TEXT,
    slot TEXT NOT NULL, question_id TEXT NOT NULL REFERENCES questions, position INTEGER NOT NULL,
    number TEXT NOT NULL, points REAL, passage_id TEXT, explicit_bank INTEGER NOT NULL DEFAULT 0,
    question_revision INTEGER NOT NULL DEFAULT 1, UNIQUE(paper_id,slot), UNIQUE(paper_id,position)
  ) STRICT`);
    const insertSlot = db.prepare(`INSERT INTO paper_questions_new(id,paper_id,page_id,slot,question_id,position,number,points,passage_id,explicit_bank,question_revision)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
    for (const row of selected) {
        const questionId = String(row.question_id);
        insertSlot.run(...[Number(row.id ?? row.rowid), String(row.paper_id), row.page_id ?? null, String(row.slot), questionId,
            Number(row.position), String(row.number ?? ''), row.points ?? null, row.passage_id ?? null, Number(row.explicit_bank ?? 0),
            Number(row.question_revision ?? 1)].map(sqlValue));
    }
    db.exec('DROP TABLE paper_questions; ALTER TABLE paper_questions_new RENAME TO paper_questions');
    rebuildVersionDetails(db, 'paper_ranges', currentVersion, versionById, `paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE, start INTEGER NOT NULL, end INTEGER NOT NULL, PRIMARY KEY(paper_id,start)`, row => [String(versionById.get(String(row.version_id))?.paper_id ?? ''), Number(row.start), Number(row.end)]);
    rebuildVersionDetails(db, 'paper_passages', currentVersion, versionById, `paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE, position INTEGER NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, sourceLessonId TEXT, PRIMARY KEY(paper_id,id), UNIQUE(paper_id,position)`, row => [String(versionById.get(String(row.version_id))?.paper_id ?? ''), Number(row.position), String(row.id), String(row.title), String(row.content), row.sourceLessonId ?? null]);
    db.exec('DROP TABLE paper_versions');
}
function rebuildVersionDetails(db, table, currentVersion, versionById, schema, values) {
    if (!hasTable(db, table))
        return;
    const rows = db.prepare(`SELECT * FROM ${table}`).all();
    db.exec(`CREATE TABLE ${table}_new(${schema}) STRICT`);
    const placeholders = values(rows[0] ?? {}).map(() => '?').join(',');
    if (placeholders) {
        const insert = db.prepare(`INSERT INTO ${table}_new VALUES(${placeholders})`);
        for (const row of rows) {
            const paperId = String(versionById.get(String(row.version_id))?.paper_id ?? row.paper_id ?? '');
            if (currentVersion.get(paperId) && currentVersion.get(paperId) !== String(row.version_id))
                continue;
            const mapped = values(row);
            if (mapped[0])
                insert.run(...mapped.map(sqlValue));
        }
    }
    db.exec(`DROP TABLE ${table}; ALTER TABLE ${table}_new RENAME TO ${table}`);
}
function convert(db, code) {
    const rows = (name) => hasTable(db, name) ? db.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all() : [];
    db.exec(`INSERT INTO papers(id,owner,title,subject_id,book_id,row_revision,created_at,updated_at,source)
    SELECT paper_id,owner,title,subject,book_id,row_revision,created_at,updated_at,'generated' FROM exam_papers`);
    const slots = new Map();
    const bodies = new Map();
    for (const r of db.prepare(`SELECT v.*,p.owner FROM exam_versions v JOIN exam_papers p ON p.paper_id=v.paper_id ORDER BY v.paper_id,(v.version_id=p.latest_version_id),v.version_number`).all()) {
        const body = examVersionSchema.parse(JSON.parse(String(r.body)));
        if (body.paperId !== r.paper_id)
            throw new Error('试卷版本与来源不匹配');
        const id = String(r.version_id);
        bodies.set(id, body);
        writeVersion(db, body, { id, owner: String(r.owner), number: 1, revision: Number(r.row_revision), createdAt: Number(r.created_at), status: 'draft' });
        slots.set(id, db.prepare('SELECT slot,question_id,position,number,points FROM paper_questions WHERE paper_id=?').all(body.paperId));
    }
    for (const a of rows('exam_attempts')) {
        const id = String(a.attempt_id);
        const body = bodies.get(String(a.version_id));
        if (!body)
            throw new Error('试卷版本缺失');
        db.prepare(`INSERT INTO attempts(id,source,owner,learner_id,term_id,source_session_id,paper_id,mode,status,started_at,submitted_at,actual_date,duration_minutes,row_revision,request_id,attempt_code,confirm_request_id,confirm_hash)
      VALUES(?,'generated',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, String(a.owner), String(a.learner_id), String(a.term_id), a.source_session_id ?? null, String(a.paper_id), String(a.mode), String(a.state), Number(a.started_at), a.submitted_at ?? null, a.actual_date ?? null, a.duration_minutes ?? null, Number(a.row_revision), a.request_id ?? null, a.attempt_code ?? code(), a.confirm_request_id ?? null, a.confirm_hash ?? null);
        const reserve = db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,number,judgment,max_points)
      VALUES(lower(hex(randomblob(16))),?,?,?,?,?,'pending',?)`);
        for (const slot of slots.get(String(a.version_id)) ?? [])
            reserve.run(id, slot.question_id, slot.slot, slot.position, slot.number, slot.points);
        const inputs = answerInputSchema.array().parse(JSON.parse(String(a.answers_json ?? '[]')));
        const review = reviewedAnswerSchema.array().parse(JSON.parse(String(a.review_json ?? '[]')));
        for (const input of inputs)
            onlineInput(db, id, input);
        writeReview(db, id, review, 'review');
        const result = a.result_json ? resultSchema.parse(JSON.parse(String(a.result_json))) : undefined;
        if (result)
            recordResult(db, id, result.score, result.confirmedAt, result.reviewerSessionId);
        if (!isDeepStrictEqual(readInputs(db, id), inputs.map(i => ({ ...i, hintCount: 0 }))) ||
            !isDeepStrictEqual(readReview(db, id), review) || !isDeepStrictEqual(readResult(db, id), result))
            throw new Error('试卷作答迁移校验失败');
    }
    if (hasTable(db, 'exam_photos'))
        db.exec('INSERT INTO paper_photos SELECT photo_id,attempt_id,page_number,sha256,media_type,relative_path,selected,created_at FROM exam_photos');
    if (hasTable(db, 'exam_hints'))
        db.exec('INSERT INTO paper_hints SELECT request_id,attempt_id,question_id,created_at FROM exam_hints');
    for (const row of rows('exam_transcriptions')) {
        const photos = examPhotoSchema.array().parse(JSON.parse(String(row.photos_json ?? '[]')));
        const answers = reviewedAnswerSchema.array().parse(JSON.parse(String(row.answers_json ?? '[]')));
        const state = !row.state || row.state === 'unknown' ? (answers.length ? 'complete' : 'unknown') : String(row.state);
        reservePhotos(db, String(row.request_id), String(row.attempt_id), photos, state, Number(row.created_at));
        archiveGrades(db, String(row.attempt_id), String(row.request_id), 'transcribed', answers, Number(row.created_at));
    }
    for (const row of rows('exam_corrections')) {
        for (const phase of ['before', 'after']) {
            const grade = reviewedAnswerSchema.parse(JSON.parse(String(phase === 'before' ? row.previous_json : row.current_json)));
            if (grade.questionId !== row.question_id)
                throw new Error('改判题目不匹配');
            archiveGrades(db, String(row.attempt_id), String(row.request_id), phase, [grade], Number(row.created_at), String(row.reviewer_session_id), String(row.correction_id));
        }
    }
    for (const row of rows('exam_generations')) {
        const saved = generation.parse(JSON.parse(String(row.result_json)));
        db.prepare('INSERT INTO paper_generations VALUES(?,?,?,?,?)').run(String(row.request_id), String(row.input_hash), saved.failed ? 'failed' : row.state ?? 'complete', saved.versionId ?? null, Number(row.created_at));
    }
    for (const row of rows('exam_operations')) {
        const raw = JSON.parse(String(row.result_json));
        const saved = receipt.parse(raw);
        db.prepare('INSERT INTO paper_operations VALUES(?,?,?,?,?,?)').run(String(row.request_id), String(row.input_hash), Number(row.created_at), 'id' in saved ? saved.id : 'attemptId' in saved ? saved.attemptId : null, 'versionId' in saved ? saved.versionId : null, 'questionId' in saved ? saved.questionId : null);
        if ('id' in saved && raw.result && raw.result.confirmedAt && raw.review &&
            db.prepare('SELECT 1 FROM attempts WHERE id=? AND confirm_request_id=?').get(saved.id, String(row.request_id))) {
            const result = resultSchema.parse(raw.result);
            archiveGrades(db, saved.id, String(row.request_id), 'confirmed', reviewedAnswerSchema.array().parse(raw.review), result.confirmedAt, result.reviewerSessionId);
        }
    }
    for (const name of legacy)
        db.exec(`DROP TABLE IF EXISTS ${name}`);
    db.exec('DROP TABLE IF EXISTS paper_versions');
}
//# sourceMappingURL=paper-migration.js.map