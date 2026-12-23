import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { lstatSync, realpathSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import { mkdir, lstat, realpath, writeFile, rename, readFile, rm } from 'node:fs/promises';
import { join, sep } from 'node:path';
import sharp from 'sharp';
import { textbookId } from "../textbooks/schema.js";
import { scoreExamAnswer } from "./scoring.js";
import { captureSchema, mistakeSchema } from "../mistakes/schema.js";
import { examCommandSchema, examPageRanges, examPhotoSchema, examQuestionPage, examVersionSchema } from "./schema.js";
function requireSheetReferences(version) {
    for (const question of version.questions) {
        if (!question.chineseSheet && !question.englishSheet)
            continue;
        const reference = question.concepts[0];
        if (!reference.pageId || !reference.contentSha256)
            throw new ExamError('invalid', '请先为听写题关联来源课页');
    }
}
export class ExamError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
const hash = (value) => createHash('sha256').update(value).digest('hex');
const json = JSON.stringify;
export class ExamStore {
    db;
    workspace;
    constructor(db, workspace) {
        this.db = db;
        this.workspace = workspace;
        db.exec([
            'CREATE TABLE IF NOT EXISTS exam_papers (paper_id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, subject TEXT NOT NULL, book_id TEXT NOT NULL, latest_version_id TEXT, row_revision INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL) STRICT;',
            'CREATE INDEX IF NOT EXISTS exam_papers_owner_updated ON exam_papers(owner, updated_at DESC);',
            "CREATE TABLE IF NOT EXISTS exam_versions (version_id TEXT PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES exam_papers, version_number INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','sealed')), body TEXT NOT NULL CHECK(json_valid(body)), body_hash TEXT NOT NULL, row_revision INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, sealed_at INTEGER, UNIQUE(paper_id,version_number)) STRICT;",
            "CREATE TABLE IF NOT EXISTS exam_attempts (attempt_id TEXT PRIMARY KEY, attempt_code TEXT NOT NULL UNIQUE, request_id TEXT NOT NULL UNIQUE, owner TEXT NOT NULL, learner_id TEXT NOT NULL, term_id TEXT NOT NULL, source_session_id TEXT NOT NULL, paper_id TEXT NOT NULL REFERENCES exam_papers, version_id TEXT NOT NULL REFERENCES exam_versions, mode TEXT NOT NULL CHECK(mode IN ('online','paper')), state TEXT NOT NULL CHECK(state IN ('in-progress','awaiting-pages','submitted','review','confirmed')), started_at INTEGER NOT NULL, submitted_at INTEGER, actual_date TEXT, duration_minutes INTEGER, answers_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(answers_json)), review_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(review_json)), result_json TEXT CHECK(result_json IS NULL OR json_valid(result_json)), row_revision INTEGER NOT NULL DEFAULT 1, confirm_request_id TEXT, confirm_hash TEXT) STRICT;",
            'CREATE INDEX IF NOT EXISTS exam_attempts_paper ON exam_attempts(paper_id,started_at DESC);',
            'CREATE INDEX IF NOT EXISTS exam_attempts_owner_started ON exam_attempts(owner,started_at DESC);',
            'CREATE INDEX IF NOT EXISTS exam_attempts_owner_state_started ON exam_attempts(owner,state,started_at DESC);',
            'CREATE INDEX IF NOT EXISTS exam_attempts_version ON exam_attempts(version_id);',
            "CREATE TABLE IF NOT EXISTS exam_transcriptions (request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES exam_attempts, photos_json TEXT NOT NULL CHECK(json_valid(photos_json)), answers_json TEXT NOT NULL CHECK(json_valid(answers_json)), state TEXT NOT NULL CHECK(state IN ('running','complete','unknown','superseded')), created_at INTEGER NOT NULL) STRICT;",
            'CREATE INDEX IF NOT EXISTS exam_transcriptions_attempt_state ON exam_transcriptions(attempt_id,state);',
            "CREATE TABLE IF NOT EXISTS exam_generations (request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('running','complete')), result_json TEXT NOT NULL CHECK(json_valid(result_json)), created_at INTEGER NOT NULL) STRICT;",
            'CREATE TABLE IF NOT EXISTS exam_photos (photo_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES exam_attempts, page_number INTEGER NOT NULL, sha256 TEXT NOT NULL, media_type TEXT NOT NULL, relative_path TEXT NOT NULL UNIQUE, selected INTEGER NOT NULL DEFAULT 0 CHECK(selected IN (0,1)), created_at INTEGER NOT NULL, UNIQUE(attempt_id,page_number,photo_id)) STRICT;',
            'CREATE INDEX IF NOT EXISTS exam_photos_page ON exam_photos(attempt_id,page_number,created_at);',
            'CREATE TABLE IF NOT EXISTS exam_corrections (correction_id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE, attempt_id TEXT NOT NULL REFERENCES exam_attempts, question_id TEXT NOT NULL, previous_json TEXT NOT NULL CHECK(json_valid(previous_json)), current_json TEXT NOT NULL CHECK(json_valid(current_json)), reviewer_session_id TEXT NOT NULL, created_at INTEGER NOT NULL) STRICT;',
            'CREATE TABLE IF NOT EXISTS exam_hints (request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES exam_attempts, question_id TEXT NOT NULL, created_at INTEGER NOT NULL) STRICT;',
            'CREATE INDEX IF NOT EXISTS exam_hints_attempt_question ON exam_hints(attempt_id,question_id);',
            'CREATE TABLE IF NOT EXISTS exam_operations (request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, result_json TEXT NOT NULL CHECK(json_valid(result_json)), created_at INTEGER NOT NULL) STRICT;',
        ].join(''));
        this.migrateAttemptCodes();
        this.migrateGenerationState();
        this.migrateTranscriptionState();
        this.recoverPhotoWrites();
    }
    transaction(fn) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const result = fn();
            this.db.exec('COMMIT');
            return result;
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    run(owner, requestId, input, fn) {
        const digest = hash(json({ owner, input }));
        return this.transaction(() => {
            const old = this.db.prepare('SELECT input_hash,result_json FROM exam_operations WHERE request_id=?').get(requestId);
            if (old) {
                if (old.input_hash !== digest)
                    throw new ExamError('conflict', '同一请求编号不能用于不同内容');
                const saved = JSON.parse(String(old.result_json));
                if (saved && typeof saved === 'object' && 'id' in saved && typeof saved.id === 'string')
                    return this.getAttempt(saved.id);
                return saved;
            }
            const result = fn();
            this.db.prepare('INSERT INTO exam_operations VALUES(?,?,?,?)').run(requestId, digest, json(result), Date.now());
            return result;
        });
    }
    version(id, cache) {
        const cached = cache?.get(id);
        if (cached)
            return cached;
        const row = this.db.prepare('SELECT exam_versions.*,exam_papers.owner FROM exam_versions JOIN exam_papers USING(paper_id) WHERE version_id=?').get(id);
        if (!row)
            throw new ExamError('missing', '试卷版本不存在');
        const parsed = { ...row, body: examVersionSchema.parse(JSON.parse(String(row.body))) };
        cache?.set(id, parsed);
        return parsed;
    }
    attemptRow(id) {
        const row = this.db.prepare('SELECT * FROM exam_attempts WHERE attempt_id=?').get(id);
        if (!row)
            throw new ExamError('missing', '本次作答不存在');
        return row;
    }
    toAttempt(row, versionCache) {
        const attemptId = String(row.attempt_id);
        const version = this.version(String(row.version_id), versionCache), result = row.result_json ? JSON.parse(String(row.result_json)) : undefined;
        const hintCounts = new Map();
        for (const hintRow of this.db.prepare('SELECT question_id,COUNT(*) AS n FROM exam_hints WHERE attempt_id=? GROUP BY question_id').all(attemptId))
            hintCounts.set(String(hintRow.question_id), Number(hintRow.n));
        const parsedAnswers = JSON.parse(String(row.answers_json));
        return {
            id: attemptId, paperId: String(row.paper_id), versionId: String(row.version_id),
            code: String(row.attempt_code), expectedPageCount: this.pageCount(version.body),
            versionNumber: Number(version.version_number), title: version.body.title, subject: version.body.subject,
            scopeTitle: version.body.scopeTitle, mode: row.mode, state: row.state,
            startedAt: Number(row.started_at), ...(row.submitted_at == null ? {} : { submittedAt: Number(row.submitted_at) }),
            ...(row.actual_date == null ? {} : { actualDate: String(row.actual_date) }),
            ...(row.duration_minutes == null ? {} : { durationMinutes: Number(row.duration_minutes) }),
            hintedQuestionIds: [...hintCounts.keys()],
            answers: parsedAnswers.map(answer => ({ ...answer, hintCount: hintCounts.get(answer.questionId) ?? 0 })),
            ...(row.mode === 'online' && row.state === 'in-progress' && version.body.rules.feedback === 'per-question' ? { feedback: parsedAnswers.map(answer => scoreExamAnswer(version.body.questions.find(question => question.id === answer.questionId), answer.response)) } : {}),
            review: JSON.parse(String(row.review_json)),
            photos: this.photos(attemptId), ...(result ? { result } : {}), rowRevision: Number(row.row_revision),
        };
    }
    list(owner) {
        const versionCache = new Map();
        const papers = this.db.prepare('SELECT * FROM exam_papers WHERE owner=? ORDER BY updated_at DESC').all(owner).map(row => {
            const v = row.latest_version_id ? this.version(String(row.latest_version_id), versionCache) : undefined;
            const last = this.db.prepare('SELECT attempt_id,state FROM exam_attempts WHERE paper_id=? ORDER BY started_at DESC LIMIT 1').get(String(row.paper_id));
            return {
                id: String(row.paper_id), title: String(row.title), subject: row.subject, bookId: String(row.book_id),
                versionId: String(row.latest_version_id ?? ''), versionNumber: Number(v?.version_number ?? 0), sealed: v?.status === 'sealed',
                state: last ? String(last.state) : v?.status === 'draft' ? 'draft' : 'confirmed',
                questionCount: v?.body.questions.length ?? 0, totalPoints: v?.body.totalPoints ?? 0,
                ...(last ? { latestAttemptId: String(last.attempt_id) } : {}), createdAt: Number(row.created_at),
            };
        });
        return { papers, attempts: this.db.prepare('SELECT * FROM exam_attempts WHERE owner=? ORDER BY started_at DESC LIMIT 100').all(owner).map(row => this.toAttempt(row, versionCache)) };
    }
    /** List unconfirmed exam attempts with their owning session IDs for authorized home and parent summaries. */
    pendingSummaries(owner) {
        const rows = this.db.prepare(`SELECT a.attempt_id,a.attempt_code,a.mode,a.state,a.source_session_id,a.started_at,
      json_extract(v.body,'$.title') AS title, json_extract(v.body,'$.subject') AS subject
      FROM exam_attempts a JOIN exam_versions v ON v.version_id=a.version_id
      WHERE a.owner=? AND a.state <> 'confirmed' ORDER BY a.started_at DESC,a.attempt_id`).all(owner);
        return rows.map(row => {
            return {
                attemptId: String(row.attempt_id),
                code: String(row.attempt_code),
                title: String(row.title),
                subject: String(row.subject),
                mode: row.mode,
                state: row.state,
                sourceSessionId: String(row.source_session_id),
                startedAt: Number(row.started_at),
            };
        });
    }
    getAttempt(id, owner) {
        const row = this.attemptRow(id);
        if (owner !== undefined)
            this.assertOwner(row, owner);
        return this.toAttempt(row);
    }
    getAttemptForPhone(locator, owner) {
        const row = this.db.prepare('SELECT * FROM exam_attempts WHERE attempt_id=? OR attempt_code=?').get(locator, locator.toUpperCase());
        if (!row)
            throw new ExamError('missing', '本次作答不存在');
        this.assertOwner(row, owner);
        const attempt = this.toAttempt(row);
        if (attempt.mode !== 'paper')
            throw new ExamError('invalid', '只能交回纸面作答');
        return { attemptId: attempt.id, code: attempt.code, title: attempt.title, paperId: attempt.paperId, versionId: attempt.versionId, versionNumber: attempt.versionNumber, state: attempt.state, expectedPageCount: attempt.expectedPageCount, pages: attempt.photos };
    }
    getVersion(id, owner) {
        const row = this.version(id);
        if (owner !== undefined && row.owner !== owner)
            throw new ExamError('missing', '试卷版本不存在');
        return { paperId: String(row.paper_id), version: row.body, versionId: id, versionNumber: Number(row.version_number), sealed: row.status === 'sealed', revision: Number(row.row_revision) };
    }
    confirmed(owner) {
        const versionCache = new Map();
        return this.db.prepare("SELECT * FROM exam_attempts WHERE owner=? AND state='confirmed' ORDER BY started_at DESC").all(owner).map(row => {
            const version = this.version(String(row.version_id), versionCache);
            return {
                attempt: this.toAttempt(row, versionCache),
                sourceSessionId: String(row.source_session_id),
                version: version.body,
            };
        });
    }
    command(owner, learnerId, termId, sourceSessionId, reviewer, input) {
        const c = examCommandSchema.parse(input);
        if (c.action === 'list')
            return this.list(owner);
        if (c.action === 'get-attempt')
            return this.getAttempt(c.attemptId, owner);
        if (c.action === 'get-version')
            return this.getVersion(c.versionId, owner);
        if (c.action === 'save-draft')
            return this.saveDraft(owner, c.requestId, c.version, c.versionId, c.revision);
        if (c.action === 'seal')
            return this.seal(owner, c.requestId, c.paperId, c.versionId, c.revision);
        if (c.action === 'new-version')
            return this.newVersion(owner, c.requestId, c.paperId, c.versionId);
        if (c.action === 'start')
            return this.start(owner, learnerId, termId, sourceSessionId, c.requestId, c.paperId, c.versionId, c.mode);
        if (c.action === 'answer')
            return this.answer(owner, c.requestId, c.attemptId, c.answer);
        if (c.action === 'hint')
            return this.hint(owner, c.requestId, c.attemptId, c.questionId);
        if (c.action === 'submit')
            return this.submit(owner, c.requestId, c.attemptId);
        if (c.action === 'review')
            return this.review(owner, c.requestId, c.attemptId, c.revision, c.actualDate, c.durationMinutes, c.answers);
        if (c.action === 'confirm')
            return this.confirm(owner, c.requestId, c.attemptId, c.revision, reviewer);
        if (c.action === 'correct')
            return this.correct(owner, c.requestId, c.attemptId, c.question, c.revision, reviewer);
        if (c.action === 'recognize')
            return this.prepareReview(owner, c.requestId, c.attemptId);
        if (c.action === 'select-photo')
            return this.selectPhoto(owner, c.requestId, c.attemptId, c.pageNumber, c.photoId, c.revision);
        return assertNever(c);
    }
    saveDraft(owner, requestId, input, versionId, revision) {
        const version = examVersionSchema.parse(input);
        requireSheetReferences(version);
        return this.run(owner, requestId, { action: 'save-draft', version, versionId, revision }, () => {
            const current = this.db.prepare("SELECT exam_versions.*,exam_papers.owner FROM exam_versions JOIN exam_papers USING(paper_id) WHERE paper_id=? AND status='draft' ORDER BY version_number DESC LIMIT 1").get(version.paperId);
            if (versionId !== undefined) {
                if (!current || current.version_id !== versionId || Number(current.row_revision) !== revision || current.owner !== owner)
                    throw new ExamError('conflict', '试卷草稿已变化，请刷新后核对');
            }
            else if (current)
                throw new ExamError('conflict', '已有试卷草稿，请先载入后编辑');
            return this.persistDraft(owner, version);
        });
    }
    persistDraft(owner, version) {
        const body = json(version), now = Date.now();
        const paper = this.db.prepare('SELECT * FROM exam_papers WHERE paper_id=?').get(version.paperId);
        if (!paper)
            this.db.prepare('INSERT INTO exam_papers(paper_id,owner,title,subject,book_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(version.paperId, owner, version.title, version.subject, version.bookId, now, now);
        else {
            if (paper.owner !== owner)
                throw new ExamError('missing', '试卷不存在');
            const latest = paper.latest_version_id ? this.version(String(paper.latest_version_id)) : undefined;
            if (latest?.status === 'sealed')
                throw new ExamError('conflict', '已固定版本不能修改，请另存新版本');
        }
        const draft = this.db.prepare("SELECT * FROM exam_versions WHERE paper_id=? AND status='draft' ORDER BY version_number DESC LIMIT 1").get(version.paperId);
        if (draft && this.db.prepare('SELECT 1 FROM exam_attempts WHERE version_id=?').get(String(draft.version_id)))
            throw new ExamError('conflict', '已有作答引用此版本，不能覆盖');
        const versionId = draft ? String(draft.version_id) : randomUUID();
        const number = draft ? Number(draft.version_number) : Number(this.db.prepare('SELECT COALESCE(MAX(version_number),0)+1 AS n FROM exam_versions WHERE paper_id=?').get(version.paperId).n);
        this.db.prepare("INSERT INTO exam_versions(version_id,paper_id,version_number,status,body,body_hash,row_revision,created_at) VALUES(?,?,?,'draft',?,?,1,?) ON CONFLICT(version_id) DO UPDATE SET body=excluded.body,body_hash=excluded.body_hash,row_revision=exam_versions.row_revision+1 WHERE exam_versions.status='draft'").run(versionId, version.paperId, number, body, hash(body), now);
        this.db.prepare('UPDATE exam_papers SET title=?,subject=?,book_id=?,latest_version_id=?,row_revision=row_revision+1,updated_at=? WHERE paper_id=?').run(version.title, version.subject, version.bookId, versionId, now, version.paperId);
        const saved = this.db.prepare('SELECT row_revision FROM exam_versions WHERE version_id=?').get(versionId);
        return { paperId: version.paperId, versionId, versionNumber: number, sealed: false, version, revision: Number(saved.row_revision) };
    }
    /** Return the set of question IDs for which the learner requested at least one hint in this attempt. */
    hintedQuestionIds(attemptId) {
        const rows = this.db.prepare('SELECT DISTINCT question_id FROM exam_hints WHERE attempt_id=?').all(attemptId);
        return new Set(rows.map(row => String(row.question_id)));
    }
    beginGeneration(requestId, inputHash) {
        const saved = this.db.prepare('SELECT input_hash,state,result_json FROM exam_generations WHERE request_id=?').get(requestId);
        if (!saved)
            return undefined;
        if (saved.input_hash !== inputHash)
            throw new ExamError('conflict', '同一生成编号不能用于不同试卷要求');
        if (saved.state !== 'complete') {
            const meta = (() => { try {
                return JSON.parse(String(saved.result_json));
            }
            catch {
                return {};
            } })();
            if (meta.failed)
                throw new ExamError('conflict', '上次出题请求已失败且结果未知。请刷新试卷列表，确认没有草稿后发起新的出题请求。');
            throw new ExamError('conflict', '上次出题请求的结果未知。请刷新试卷列表，确认没有草稿后再明确重试。');
        }
        return JSON.parse(String(saved.result_json));
    }
    reserveGeneration(requestId, inputHash) {
        return this.transaction(() => {
            const prior = this.beginGeneration(requestId, inputHash);
            if (prior)
                return prior;
            this.db.prepare("INSERT INTO exam_generations(request_id,input_hash,state,result_json,created_at) VALUES(?,?,'running','{}',?)").run(requestId, inputHash, Date.now());
            return undefined;
        });
    }
    commitGeneratedDraft(owner, requestId, inputHash, input) {
        return this.transaction(() => {
            const reservation = this.db.prepare('SELECT state,input_hash,result_json FROM exam_generations WHERE request_id=?').get(requestId);
            if (!reservation || reservation.input_hash !== inputHash)
                throw new ExamError('conflict', '出题请求没有有效预留');
            if (reservation.state === 'complete')
                return JSON.parse(String(reservation.result_json));
            const meta = (() => { try {
                return JSON.parse(String(reservation.result_json));
            }
            catch {
                return {};
            } })();
            if (reservation.state !== 'running' || meta.failed)
                throw new ExamError('conflict', '出题请求已失效，请发起新的出题请求');
            const result = this.persistDraft(owner, examVersionSchema.parse(input));
            this.db.prepare("UPDATE exam_generations SET state='complete',result_json=?,created_at=? WHERE request_id=? AND state='running'").run(json(result), Date.now(), requestId);
            return result;
        });
    }
    /** Mark a failed or canceled generation reservation so callers can distinguish aborted work from live runs. */
    failGeneration(requestId) {
        this.db.prepare("UPDATE exam_generations SET result_json=?,created_at=? WHERE request_id=? AND state='running'").run(json({ failed: true, at: Date.now() }), Date.now(), requestId);
    }
    beginTranscription(owner, requestId, attemptId, revision, allowRetry = false) {
        return this.transaction(() => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            const version = this.version(String(row.version_id)).body, attempt = this.toAttempt(row), photos = attempt.photos.filter(photo => photo.state === 'selected');
            this.assertPages(version, photos);
            const prior = this.db.prepare('SELECT attempt_id,photos_json,answers_json,state FROM exam_transcriptions WHERE request_id=?').get(requestId);
            if (prior) {
                if (prior.attempt_id !== attemptId || hash(String(prior.photos_json)) !== hash(json(photos)))
                    throw new ExamError('conflict', '相同转写编号不能用于不同照片');
                const answers = JSON.parse(String(prior.answers_json));
                if (prior.state === 'complete' && answers.length)
                    return { cached: this.getAttempt(attemptId, owner), version, photos };
                throw new ExamError('conflict', '上次答案转写的结果未知。请对照原图手动核验，或明确发起新的转写。');
            }
            const completed = this.db.prepare("SELECT 1 FROM exam_transcriptions WHERE attempt_id=? AND photos_json=? AND state='complete' LIMIT 1").get(attemptId, json(photos));
            if (completed)
                return { cached: this.getAttempt(attemptId, owner), version, photos };
            const running = this.db.prepare("SELECT request_id FROM exam_transcriptions WHERE attempt_id=? AND photos_json=? AND state='running' LIMIT 1").get(attemptId, json(photos));
            if (running)
                throw new ExamError('conflict', '相同照片已有正在进行的转写请求，请等待结果或对照原图手动核验。');
            const unknown = this.db.prepare("SELECT request_id FROM exam_transcriptions WHERE attempt_id=? AND photos_json=? AND state='unknown'").all(attemptId, json(photos));
            if (unknown.length && !allowRetry)
                throw new ExamError('conflict', '上次答案转写的结果未知。刷新确认没有已保存结果后，使用“重新发起”明确重试。');
            if (unknown.length)
                this.db.prepare("UPDATE exam_transcriptions SET state='superseded',created_at=? WHERE attempt_id=? AND photos_json=? AND state='unknown'").run(Date.now(), attemptId, json(photos));
            if (Number(row.row_revision) !== revision || !['awaiting-pages', 'review'].includes(String(row.state)))
                throw new ExamError('conflict', '照片或核验内容已变化，请刷新后核对');
            this.db.prepare("INSERT INTO exam_transcriptions(request_id,attempt_id,photos_json,answers_json,state,created_at) VALUES(?,?,?,'[]','running',?)").run(requestId, attemptId, json(photos), Date.now());
            return { version, photos };
        });
    }
    /** Keep a failed model result reserved until the parent explicitly starts a new request. */
    failTranscription(requestId, attemptId) {
        this.db.prepare("UPDATE exam_transcriptions SET state='unknown',created_at=? WHERE request_id=? AND attempt_id=? AND state='running'").run(Date.now(), requestId, attemptId);
    }
    seal(owner, requestId, paperId, versionId, revision) {
        return this.run(owner, requestId, { action: 'seal', paperId, versionId, revision }, () => {
            const row = this.version(versionId);
            if (row.owner !== owner || row.paper_id !== paperId || row.status !== 'draft' || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '试卷版本已变化，请刷新后核对');
            requireSheetReferences(row.body);
            const now = Date.now();
            this.db.prepare("UPDATE exam_versions SET status='sealed',sealed_at=?,row_revision=row_revision+1 WHERE version_id=? AND row_revision=? AND status='draft'").run(now, versionId, revision);
            this.db.prepare('UPDATE exam_papers SET updated_at=?,row_revision=row_revision+1 WHERE paper_id=?').run(now, paperId);
            return { paperId, versionId, versionNumber: Number(row.version_number), sealed: true, version: row.body, revision: revision + 1 };
        });
    }
    newVersion(owner, requestId, paperId, versionId) {
        return this.run(owner, requestId, { action: 'new-version', paperId, versionId }, () => {
            const source = this.version(versionId);
            if (source.owner !== owner || source.paper_id !== paperId || source.status !== 'sealed')
                throw new ExamError('conflict', '只能从已固定版本创建新版本');
            if (this.db.prepare("SELECT 1 FROM exam_versions WHERE paper_id=? AND status='draft'").get(paperId))
                throw new ExamError('conflict', '已有试卷草稿，请先完成或继续编辑');
            const version = source.body, nextId = randomUUID(), number = Number(this.db.prepare('SELECT COALESCE(MAX(version_number),0)+1 AS n FROM exam_versions WHERE paper_id=?').get(paperId).n), now = Date.now();
            this.db.prepare("INSERT INTO exam_versions(version_id,paper_id,version_number,status,body,body_hash,row_revision,created_at) VALUES(?,?,?,'draft',?,?,1,?)").run(nextId, paperId, number, json(version), hash(json(version)), now);
            this.db.prepare('UPDATE exam_papers SET latest_version_id=?,updated_at=?,row_revision=row_revision+1 WHERE paper_id=?').run(nextId, now, paperId);
            return { paperId, versionId: nextId, versionNumber: number, sealed: false, version, revision: 1 };
        });
    }
    start(owner, learnerId, termId, sourceSessionId, requestId, paperId, versionId, mode) {
        return this.run(owner, requestId, { action: 'start', paperId, versionId, mode }, () => {
            const paper = this.db.prepare('SELECT owner FROM exam_papers WHERE paper_id=?').get(paperId), version = this.version(versionId);
            if (!paper || paper.owner !== owner || String(version.paper_id) !== paperId || version.status !== 'sealed')
                throw new ExamError('conflict', '请先确认这份试卷版本');
            const attemptId = randomUUID(), code = this.attemptCode(), now = Date.now();
            this.db.prepare("INSERT INTO exam_attempts(attempt_id,attempt_code,request_id,owner,learner_id,term_id,source_session_id,paper_id,version_id,mode,state,started_at) VALUES(?,?,?,?,?,?,?,?,?,?,'in-progress',?)").run(attemptId, code, requestId, owner, learnerId, termId, sourceSessionId, paperId, versionId, mode, now);
            return this.getAttempt(attemptId);
        });
    }
    answer(owner, requestId, attemptId, input) {
        return this.run(owner, requestId, { action: 'answer', attemptId, answer: input }, () => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            const version = this.version(String(row.version_id)).body;
            if (row.mode !== 'online' || row.state !== 'in-progress')
                throw new ExamError('conflict', '本次作答已提交或不是线上作答');
            if (version.rules.timeLimitMinutes && Date.now() > Number(row.started_at) + version.rules.timeLimitMinutes * 60_000)
                throw new ExamError('conflict', '作答时间已结束，请交卷');
            if (!version.questions.some(question => question.id === input.questionId))
                throw new ExamError('missing', '题目不属于本次试卷');
            const answers = JSON.parse(String(row.answers_json));
            const hintCount = Number(this.db.prepare('SELECT COUNT(*) AS n FROM exam_hints WHERE attempt_id=? AND question_id=?').get(attemptId, input.questionId).n);
            const next = { ...input, hintCount }, index = answers.findIndex(item => item.questionId === input.questionId);
            next.updatedAt = Date.now();
            if (index >= 0)
                answers[index] = next;
            else
                answers.push(next);
            this.db.prepare('UPDATE exam_attempts SET answers_json=?,row_revision=row_revision+1 WHERE attempt_id=?').run(json(answers), attemptId);
            return this.getAttempt(attemptId);
        });
    }
    hint(owner, requestId, attemptId, questionId) {
        return this.run(owner, requestId, { action: 'hint', attemptId, questionId }, () => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            const version = this.version(String(row.version_id)).body;
            if (!version.questions.some(question => question.id === questionId) || row.mode !== 'online' || row.state !== 'in-progress' || !version.rules.hintsAllowed)
                throw new ExamError('invalid', '当前作答不能使用提示');
            if (!this.hintedQuestionIds(attemptId).has(questionId)) {
                this.db.prepare('INSERT INTO exam_hints VALUES(?,?,?,?)').run(requestId, attemptId, questionId, Date.now());
                this.db.prepare('UPDATE exam_attempts SET row_revision=row_revision+1 WHERE attempt_id=?').run(attemptId);
            }
            return { attemptId, questionId, hintCount: Number(this.db.prepare('SELECT COUNT(*) AS n FROM exam_hints WHERE attempt_id=? AND question_id=?').get(attemptId, questionId).n), hint: version.questions.find(question => question.id === questionId).hint };
        });
    }
    submit(owner, requestId, attemptId) {
        return this.run(owner, requestId, { action: 'submit', attemptId }, () => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            if (row.mode !== 'online' || row.state !== 'in-progress')
                throw new ExamError('conflict', '本次作答已提交');
            const version = this.version(String(row.version_id)).body, now = Date.now();
            this.db.prepare("UPDATE exam_attempts SET state='submitted',submitted_at=?,row_revision=row_revision+1 WHERE attempt_id=?").run(now, attemptId);
            const answers = new Map(JSON.parse(String(row.answers_json)).map(item => [item.questionId, item]));
            const review = version.questions.map(question => scoreExamAnswer(question, answers.get(question.id)?.response ?? ''));
            this.db.prepare("UPDATE exam_attempts SET state='review',review_json=?,row_revision=row_revision+1 WHERE attempt_id=?").run(json(review), attemptId);
            return this.getAttempt(attemptId);
        });
    }
    prepareReview(owner, requestId, attemptId) {
        return this.run(owner, requestId, { action: 'recognize', attemptId }, () => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            const version = this.version(String(row.version_id)).body;
            if (row.mode !== 'paper' || row.state !== 'awaiting-pages')
                throw new ExamError('conflict', '纸面作答页面尚未收齐');
            const pages = this.pageCount(version), present = new Set(this.photos(attemptId).filter(photo => photo.state === 'selected').map(photo => photo.pageNumber));
            if (Array.from({ length: pages }, (_, index) => index + 1).some(page => !present.has(page)))
                throw new ExamError('conflict', '试卷有缺页，请补拍后再识别');
            const review = version.questions.map(question => ({ questionId: question.id, response: '', status: 'pending', score: null, reason: '等待对照原图核验' }));
            this.db.prepare("UPDATE exam_attempts SET state='review',submitted_at=?,review_json=?,row_revision=row_revision+1 WHERE attempt_id=?").run(Date.now(), json(review), attemptId);
            return this.getAttempt(attemptId);
        });
    }
    /** Commit one transcription only while the selected photos and answer revision still match. */
    saveTranscription(owner, requestId, attemptId, revision, answers) {
        return this.transaction(() => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            if (row.mode !== 'paper' || !['awaiting-pages', 'review'].includes(String(row.state)) || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '照片或核验内容已变化，请刷新后核对');
            const version = this.version(String(row.version_id)).body, photos = this.photos(attemptId).filter(photo => photo.state === 'selected');
            this.assertPages(version, photos);
            this.assertReview(version, answers, false);
            const current = this.db.prepare('SELECT photos_json,answers_json,state FROM exam_transcriptions WHERE request_id=?').get(requestId);
            if (!current || hash(String(current.photos_json)) !== hash(json(photos)))
                throw new ExamError('conflict', '转写照片已变化，请刷新后核验');
            if (current.state === 'complete' && String(current.answers_json) !== '[]')
                return this.getAttempt(attemptId, owner);
            if (current.state !== 'running')
                throw new ExamError('conflict', '这次转写请求已结束，请发起新的明确请求');
            this.db.prepare("UPDATE exam_transcriptions SET answers_json=?,state='complete',created_at=? WHERE request_id=? AND state='running'").run(json(answers), Date.now(), requestId);
            this.db.prepare("UPDATE exam_attempts SET state='review',submitted_at=COALESCE(submitted_at,?),review_json=?,row_revision=row_revision+1 WHERE attempt_id=?").run(Date.now(), json(answers), attemptId);
            return this.getAttempt(attemptId);
        });
    }
    /** Selected page coverage is required for both manual review and model transcription. */
    assertPages(version, photos) {
        const present = new Set(photos.filter(photo => photo.state === 'selected').map(photo => photo.pageNumber));
        if (Array.from({ length: this.pageCount(version) }, (_, index) => index + 1).some(page => !present.has(page)))
            throw new ExamError('conflict', '试卷有缺页，请补拍后再核验');
    }
    review(owner, requestId, attemptId, revision, actualDate, duration, input) {
        return this.run(owner, requestId, { action: 'review', attemptId, revision, actualDate, duration, answers: input }, () => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            const version = this.version(String(row.version_id)).body;
            if (row.state !== 'review' || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '作答已变化，请刷新后核验');
            this.assertReview(version, input, false);
            this.db.prepare('UPDATE exam_attempts SET review_json=?,actual_date=?,duration_minutes=?,row_revision=row_revision+1 WHERE attempt_id=?').run(json(input), actualDate ?? null, duration ?? null, attemptId);
            return this.getAttempt(attemptId);
        });
    }
    confirm(owner, requestId, attemptId, revision, reviewer) {
        const digest = hash(json({ owner, action: 'confirm', attemptId, revision }));
        return this.transaction(() => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            if (row.confirm_request_id === requestId) {
                if (row.confirm_hash !== digest)
                    throw new ExamError('conflict', '相同确认编号不能用于不同内容');
                return this.getAttempt(attemptId);
            }
            const priorOp = this.db.prepare('SELECT input_hash FROM exam_operations WHERE request_id=?').get(requestId);
            if (priorOp)
                throw new ExamError('conflict', '同一请求编号不能用于不同内容');
            if (row.state !== 'review' || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '作答已变化，请刷新后核验');
            const version = this.version(String(row.version_id)).body, review = JSON.parse(String(row.review_json));
            this.assertReview(version, review);
            if (row.mode === 'paper') {
                this.assertPages(version, this.photos(attemptId));
                for (const photo of this.photos(attemptId).filter(item => item.state === 'selected'))
                    this.photo(attemptId, photo.id);
            }
            const now = Date.now(), score = review.reduce((sum, item) => sum + (item.score ?? 0), 0);
            this.db.prepare("UPDATE exam_attempts SET state='confirmed',result_json=?,confirm_request_id=?,confirm_hash=?,row_revision=row_revision+1 WHERE attempt_id=?").run(json({ score, totalPoints: version.totalPoints, confirmedAt: now, reviewerSessionId: reviewer }), requestId, digest, attemptId);
            this.writeMistakeAssociations(attemptId, version, review, now);
            this.db.prepare('INSERT INTO exam_operations VALUES(?,?,?,?)').run(requestId, digest, json(this.getAttempt(attemptId)), now);
            return this.getAttempt(attemptId);
        });
    }
    correct(owner, requestId, attemptId, input, revision, reviewer) {
        return this.run(owner, requestId, { action: 'correct', attemptId, question: input, revision }, () => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            if (row.state !== 'confirmed' || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '作答已变化，请刷新后更正');
            const version = this.version(String(row.version_id)).body, q = version.questions.find(item => item.id === input.questionId);
            if (!q || input.score === null || input.score > q.maxPoints || unresolved(input))
                throw new ExamError('invalid', '更正结果不完整或分数超出本题分值');
            const answers = JSON.parse(String(row.review_json)), index = answers.findIndex(item => item.questionId === input.questionId);
            if (index < 0)
                throw new ExamError('missing', '题目结果不存在');
            const previous = answers[index], now = Date.now();
            answers[index] = input;
            this.assertReview(version, answers);
            const score = answers.reduce((sum, item) => sum + (item.score ?? 0), 0);
            this.db.prepare('INSERT INTO exam_corrections VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(), requestId, attemptId, input.questionId, json(previous), json(input), reviewer, now);
            this.db.prepare('UPDATE exam_attempts SET review_json=?,result_json=?,row_revision=row_revision+1 WHERE attempt_id=?').run(json(answers), json({ score, totalPoints: version.totalPoints, confirmedAt: now, reviewerSessionId: reviewer }), attemptId);
            this.writeMistakeAssociations(attemptId, version, answers, now, input.questionId);
            return this.getAttempt(attemptId);
        });
    }
    async uploadPhoto(attemptId, pageNumber, photoId, bytes) {
        textbookId.parse(attemptId);
        textbookId.parse(photoId);
        if (!Number.isInteger(pageNumber))
            throw new ExamError('invalid', '请提供有效页码');
        if (!bytes.length || bytes.length > 20 * 1024 * 1024)
            throw new ExamError('invalid', '请选择 20 MB 以内的照片');
        const attempt = this.attemptRow(attemptId), version = this.version(String(attempt.version_id)).body;
        if (pageNumber < 1 || pageNumber > this.pageCount(version))
            throw new ExamError('invalid', '页码不属于本次试卷');
        const digest = hash(bytes), old = this.db.prepare('SELECT * FROM exam_photos WHERE photo_id=?').get(photoId);
        if (old) {
            if (old.attempt_id !== attemptId || old.sha256 !== digest || Number(old.page_number) !== pageNumber)
                throw new ExamError('conflict', '相同照片编号不能用于其他内容');
            this.photo(attemptId, photoId);
            return this.photos(attemptId);
        }
        if (attempt.mode !== 'paper' || !['in-progress', 'awaiting-pages', 'review'].includes(String(attempt.state)))
            throw new ExamError('conflict', '本次作答不能接收照片');
        const info = await sharp(bytes, { limitInputPixels: 60_000_000 }).metadata();
        if (!['jpeg', 'png', 'webp'].includes(info.format ?? '') || !info.width || !info.height)
            throw new ExamError('invalid', '请选择有效的 JPEG、PNG 或 WebP 照片');
        await sharp(bytes, { limitInputPixels: 60_000_000 }).resize({ width: 1, height: 1 }).toBuffer();
        const target = this.photoPath(attemptId, photoId), directory = join(this.workspace, '.study', 'exam-sources', attemptId, 'pages');
        for (const path of [join(this.workspace, '.study'), join(this.workspace, '.study', 'exam-sources'), join(this.workspace, '.study', 'exam-sources', attemptId), directory]) {
            const info = await lstat(path).catch(() => undefined);
            if (info?.isSymbolicLink())
                throw new ExamError('invalid', '试卷照片目录不能是符号链接');
            await mkdir(path, { recursive: true, mode: 0o700 });
        }
        for (const path of [target, target + '.upload']) {
            if ((await lstat(path).catch(() => undefined))?.isSymbolicLink())
                throw new ExamError('invalid', '试卷照片不能是符号链接');
        }
        await writeFile(target + '.upload', bytes, { mode: 0o600, flush: true });
        await rename(target + '.upload', target);
        try {
            return this.transaction(() => {
                const current = this.attemptRow(attemptId);
                if (!['in-progress', 'awaiting-pages', 'review'].includes(String(current.state)))
                    throw new ExamError('conflict', '本次作答已开始核验，请刷新后核对');
                const selected = !this.db.prepare('SELECT 1 FROM exam_photos WHERE attempt_id=? AND page_number=? AND selected=1').get(attemptId, pageNumber);
                this.db.prepare('INSERT INTO exam_photos(photo_id,attempt_id,page_number,sha256,media_type,relative_path,selected,created_at) VALUES(?,?,?,?,?,?,?,?)').run(photoId, attemptId, pageNumber, digest, 'image/' + info.format, '.study/exam-sources/' + attemptId + '/pages/' + photoId, Number(selected), Date.now());
                this.db.prepare("UPDATE exam_attempts SET state=CASE WHEN state='in-progress' THEN 'awaiting-pages' ELSE state END,row_revision=row_revision+1 WHERE attempt_id=?").run(attemptId);
                return this.photos(attemptId);
            });
        }
        catch (error) {
            await rm(target, { force: true }).catch(() => undefined);
            throw error;
        }
    }
    selectPhoto(owner, requestId, attemptId, page, photoId, revision) {
        return this.run(owner, requestId, { action: 'select-photo', attemptId, page, photoId, revision }, () => {
            const row = this.attemptRow(attemptId);
            this.assertOwner(row, owner);
            if (Number(row.row_revision) !== revision || !['awaiting-pages', 'in-progress', 'review'].includes(String(row.state)))
                throw new ExamError('conflict', '作答页面已变化，请刷新');
            if (!this.db.prepare('SELECT 1 FROM exam_photos WHERE attempt_id=? AND page_number=? AND photo_id=?').get(attemptId, page, photoId))
                throw new ExamError('missing', '照片候选不存在');
            if (row.state === 'review') {
                const version = this.version(String(row.version_id)).body;
                const range = examPageRanges(version)[page - 1];
                const affected = new Set((range ? version.questions.slice(range.start, range.end) : []).map(question => question.id));
                const review = JSON.parse(String(row.review_json)).map(answer => affected.has(answer.questionId) ? { ...answer, status: 'pending', score: null, reason: '照片已更换，请重新核验' } : answer);
                this.db.prepare('UPDATE exam_attempts SET review_json=? WHERE attempt_id=?').run(json(review), attemptId);
            }
            this.db.prepare('UPDATE exam_photos SET selected=0 WHERE attempt_id=? AND page_number=?').run(attemptId, page);
            this.db.prepare('UPDATE exam_photos SET selected=1 WHERE photo_id=?').run(photoId);
            this.db.prepare('UPDATE exam_attempts SET row_revision=row_revision+1 WHERE attempt_id=?').run(attemptId);
            return this.getAttempt(attemptId);
        });
    }
    photo(attemptId, photoId) {
        const row = this.db.prepare('SELECT relative_path,sha256,media_type FROM exam_photos WHERE attempt_id=? AND photo_id=?').get(attemptId, photoId);
        if (!row)
            throw new ExamError('missing', '试卷照片不存在');
        const file = join(this.workspace, String(row.relative_path));
        const study = join(this.workspace, '.study'), root = join(study, 'exam-sources'), pages = join(root, attemptId, 'pages');
        for (const path of [study, root, join(root, attemptId), pages, file])
            if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink())
                throw new ExamError('invalid', '试卷照片目录不能是符号链接');
        const info = lstatSync(file, { throwIfNoEntry: false });
        if (!info?.isFile())
            throw new ExamError('missing', '试卷照片不存在');
        if (info.size > 20 * 1024 * 1024)
            throw new ExamError('invalid', '试卷照片超过 20 MB 上限');
        const realRoot = realpathSync(this.workspace), realFile = realpathSync(file);
        if (realFile !== realRoot && !realFile.startsWith(realRoot + sep))
            throw new ExamError('invalid', '试卷照片超出工作区范围');
        const bytes = readFileSync(realFile);
        if (hash(bytes) !== row.sha256)
            throw new ExamError('conflict', '试卷照片已改变，请重新同步');
        return { bytes, sha256: String(row.sha256), mediaType: String(row.media_type) };
    }
    /** Asynchronously read a retained exam photo without blocking the event loop. */
    async photoAsync(attemptId, photoId) {
        const row = this.db.prepare('SELECT relative_path,sha256,media_type FROM exam_photos WHERE attempt_id=? AND photo_id=?').get(attemptId, photoId);
        if (!row)
            throw new ExamError('missing', '试卷照片不存在');
        const file = join(this.workspace, String(row.relative_path));
        const study = join(this.workspace, '.study'), root = join(study, 'exam-sources'), pages = join(root, attemptId, 'pages');
        for (const path of [study, root, join(root, attemptId), pages, file]) {
            if ((await lstat(path).catch(() => undefined))?.isSymbolicLink())
                throw new ExamError('invalid', '试卷照片目录不能是符号链接');
        }
        const info = await lstat(file).catch(() => undefined);
        if (!info?.isFile())
            throw new ExamError('missing', '试卷照片不存在');
        if (info.size > 20 * 1024 * 1024)
            throw new ExamError('invalid', '试卷照片超过 20 MB 上限');
        const realRoot = await realpath(this.workspace), realFile = await realpath(file);
        if (realFile !== realRoot && !realFile.startsWith(realRoot + sep))
            throw new ExamError('invalid', '试卷照片超出工作区范围');
        const bytes = await readFile(realFile);
        if (hash(bytes) !== row.sha256)
            throw new ExamError('conflict', '试卷照片已改变，请重新同步');
        return { bytes, sha256: String(row.sha256), mediaType: String(row.media_type) };
    }
    /** Validate a structured mistake source against the confirmed attempt's current paper record. */
    validateMistakeSource(owner, source) {
        const attempt = this.getAttempt(source.attemptId, owner);
        if (attempt.state !== 'confirmed' || attempt.paperId !== source.paperId || attempt.versionId !== source.versionId)
            throw new ExamError('invalid', '错题来源必须属于已确认的试卷作答');
        const version = this.version(attempt.versionId).body, index = version.questions.findIndex(question => question.id === source.questionId);
        const answer = attempt.review.find(row => row.questionId === source.questionId);
        if (index < 0 || !answer || !['incorrect', 'partial', 'blank'].includes(answer.status))
            throw new ExamError('invalid', '这道题没有已确认的错题结果');
        const expectedPhotos = attempt.mode === 'paper' ? attempt.photos.filter(photo => photo.state === 'selected' && photo.pageNumber === examQuestionPage(version, index)).map(photo => photo.id) : [];
        if (JSON.stringify(source.photos) !== JSON.stringify(expectedPhotos))
            throw new ExamError('invalid', '错题来源照片与已确认试卷不匹配');
        return { attempt, question: version.questions[index], answer, number: String(index + 1) };
    }
    photos(attemptId) {
        return this.db.prepare('SELECT * FROM exam_photos WHERE attempt_id=? ORDER BY page_number,created_at,photo_id').all(attemptId).map(row => examPhotoSchema.parse({
            id: row.photo_id, attemptId: row.attempt_id, pageNumber: row.page_number, sha256: row.sha256, mediaType: row.media_type,
            state: row.selected ? 'selected' : 'received', createdAt: row.created_at,
        }));
    }
    pageCount(version) { return Math.max(1, examPageRanges(version).length); }
    assertReview(version, answers, complete = true) {
        if (answers.length !== version.questions.length || new Set(answers.map(item => item.questionId)).size !== answers.length)
            throw new ExamError('invalid', '核验必须包含每一道题');
        for (const item of answers) {
            const question = version.questions.find(value => value.id === item.questionId);
            if (!question)
                throw new ExamError('invalid', '题目不属于本次试卷');
            if (!complete && unresolved(item) && item.score === null)
                continue;
            if (unresolved(item) || item.score === null || item.score > question.maxPoints)
                throw new ExamError('invalid', '仍有题目未判定或分数超出范围');
            if (item.status === 'correct' && item.score !== question.maxPoints)
                throw new ExamError('invalid', '答对题的得分必须等于本题满分');
            if (item.status === 'correct' && !item.response.trim())
                throw new ExamError('invalid', '答对题必须保留核验后的答案');
            if (item.status === 'incorrect' && item.score !== 0)
                throw new ExamError('invalid', '答错题的得分必须为 0');
            if (item.status === 'incorrect' && !item.response.trim())
                throw new ExamError('invalid', '空白答题区必须标记为未作答');
            if (item.status === 'blank' && (item.score !== 0 || item.response.trim()))
                throw new ExamError('invalid', '未作答必须确认答案为空并记 0 分');
            if (item.status === 'partial' && !(item.score > 0 && item.score < question.maxPoints))
                throw new ExamError('invalid', '部分正确的得分必须介于 0 和满分之间');
        }
    }
    writeMistakeAssociations(attemptId, version, answers, at, onlyQuestionId) {
        const attempt = this.attemptRow(attemptId);
        const selectedPhotos = String(attempt.mode) === 'paper' ? this.photos(attemptId).filter(photo => photo.state === 'selected') : [];
        const batch = captureSchema.parse({ id: attemptId, title: version.title, subject: version.subject, date: String(attempt.actual_date ?? ''), closed: true, pages: [] });
        const batchKey = 'batch/' + attemptId;
        if (!this.db.prepare('SELECT 1 FROM mistake_current WHERE key=?').get(batchKey)) {
            this.db.exec('UPDATE mistake_clock SET value=value+1 WHERE id=1');
            const revision = Number(this.db.prepare('SELECT value FROM mistake_clock WHERE id=1').get().value);
            this.db.prepare('INSERT INTO mistake_current VALUES(?,?,?,?,?)').run(batchKey, revision, 'exam-' + attemptId, hash(json(batch)), json(batch));
        }
        const active = new Set();
        for (const answer of answers.filter(item => ['incorrect', 'partial', 'blank'].includes(item.status))) {
            const question = version.questions.find(item => item.id === answer.questionId);
            const mistakeId = hash(attemptId + '/' + question.id).slice(0, 40), key = 'question/' + mistakeId;
            active.add(mistakeId);
            if (onlyQuestionId && question.id !== onlyQuestionId)
                continue;
            const existingRow = this.db.prepare('SELECT body FROM mistake_current WHERE key=? AND body IS NOT NULL').get(key);
            let existing;
            if (existingRow) {
                try {
                    existing = mistakeSchema.parse(JSON.parse(existingRow.body));
                }
                catch { /* replace malformed body */ }
            }
            const defaultLinks = question.concepts.flatMap(concept => concept.pageId && concept.contentSha256 ? [{
                    bookId: concept.bookId, pageId: concept.pageId, lessonId: concept.lessonId, conceptId: concept.conceptId,
                    indexSha256: concept.indexSha256, contentSha256: concept.contentSha256, label: concept.conceptTitle,
                }] : []);
            const mergedLinks = existing?.links.length
                ? [...existing.links, ...defaultLinks.filter(link => !existing.links.some(old => old.bookId === link.bookId && old.pageId === link.pageId && old.lessonId === link.lessonId && old.conceptId === link.conceptId))].slice(0, 20)
                : defaultLinks;
            const defaultChineseTags = version.subject === 'chinese'
                ? question.kind === 'dictation' ? ['typo'] : question.kind === 'recitation' ? ['recitation'] : []
                : [];
            const mistake = mistakeSchema.parse({
                id: mistakeId, batchId: attemptId, number: String(version.questions.indexOf(question) + 1), stem: question.prompt,
                answer: answer.response, reference: question.acceptedAnswers.join(' / '), note: (answer.status === 'blank' ? '确认未作答 · ' : '') + answer.reason,
                ...(existing?.errorTags?.length ? { errorTags: existing.errorTags } : defaultChineseTags.length ? { errorTags: defaultChineseTags } : {}),
                judgment: answer.status === 'partial' ? 'partial' : 'wrong', grading: 'parent', confirmed: true,
                regions: existing?.regions ?? [], examSource: { paperId: version.paperId, versionId: String(attempt.version_id), attemptId, questionId: question.id, photos: selectedPhotos.filter(photo => photo.pageNumber === examQuestionPage(version, version.questions.indexOf(question))).map(photo => photo.id) },
                links: mergedLinks,
            });
            this.db.exec('UPDATE mistake_clock SET value=value+1 WHERE id=1');
            const revision = Number(this.db.prepare('SELECT value FROM mistake_clock WHERE id=1').get().value);
            this.db.prepare('INSERT INTO mistake_current VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision,operation_id=excluded.operation_id,operation_hash=excluded.operation_hash,body=excluded.body')
                .run(key, revision, 'exam-result-' + attemptId, hash(json(mistake)), json(mistake));
        }
        for (const old of this.db.prepare("SELECT key,body FROM mistake_current WHERE key LIKE 'question/%' AND body IS NOT NULL").all()) {
            try {
                const value = JSON.parse(String(old.body));
                if (value.examSource?.attemptId !== attemptId || active.has(value.id))
                    continue;
                if (onlyQuestionId && value.examSource.questionId !== onlyQuestionId)
                    continue;
                this.db.exec('UPDATE mistake_clock SET value=value+1 WHERE id=1');
                const revision = Number(this.db.prepare('SELECT value FROM mistake_clock WHERE id=1').get().value);
                this.db.prepare('UPDATE mistake_current SET revision=?,operation_id=?,operation_hash=?,body=NULL WHERE key=?').run(revision, 'exam-result-' + attemptId, hash(json({ deleted: value.id, at })), String(old.key));
            }
            catch { /* Keep unrelated mistake records even if another schema version is present. */ }
        }
    }
    photoPath(attemptId, photoId) { return join(this.workspace, '.study', 'exam-sources', attemptId, 'pages', photoId); }
    assertOwner(row, owner) { if (row.owner !== owner)
        throw new ExamError('missing', '本次作答不存在'); }
    migrateAttemptCodes() {
        const columns = this.db.prepare('PRAGMA table_info(exam_attempts)').all();
        if (!columns.some(column => column.name === 'attempt_code'))
            this.db.exec('ALTER TABLE exam_attempts ADD COLUMN attempt_code TEXT');
        this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS exam_attempt_code ON exam_attempts(attempt_code)');
        for (const row of this.db.prepare('SELECT attempt_id FROM exam_attempts WHERE attempt_code IS NULL').all())
            this.db.prepare('UPDATE exam_attempts SET attempt_code=? WHERE attempt_id=?').run(this.attemptCode(), row.attempt_id);
    }
    migrateGenerationState() {
        const columns = this.db.prepare('PRAGMA table_info(exam_generations)').all();
        if (!columns.some(column => column.name === 'state'))
            this.db.exec("ALTER TABLE exam_generations ADD COLUMN state TEXT NOT NULL DEFAULT 'complete'");
    }
    migrateTranscriptionState() {
        const columns = this.db.prepare('PRAGMA table_info(exam_transcriptions)').all();
        if (!columns.some(column => column.name === 'photos_json'))
            this.db.exec("ALTER TABLE exam_transcriptions ADD COLUMN photos_json TEXT NOT NULL DEFAULT '[]'");
        if (!columns.some(column => column.name === 'answers_json'))
            this.db.exec("ALTER TABLE exam_transcriptions ADD COLUMN answers_json TEXT NOT NULL DEFAULT '[]'");
        if (!columns.some(column => column.name === 'state'))
            this.db.exec("ALTER TABLE exam_transcriptions ADD COLUMN state TEXT NOT NULL DEFAULT 'unknown' CHECK(state IN ('running','complete','unknown','superseded'))");
        this.db.exec("UPDATE exam_transcriptions SET state=CASE WHEN answers_json<>'[]' THEN 'complete' ELSE 'unknown' END WHERE state='unknown'; UPDATE exam_transcriptions SET state='unknown' WHERE state='running'");
    }
    attemptCode() {
        const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        let code = '';
        do {
            code = Array.from(randomBytes(8), byte => alphabet[byte % alphabet.length]).join('');
        } while (this.db.prepare('SELECT 1 FROM exam_attempts WHERE attempt_code=?').get(code));
        return code;
    }
    recoverPhotoWrites() {
        const keep = new Set(this.db.prepare('SELECT relative_path FROM exam_photos').all().map(row => String(row.relative_path)));
        const study = join(this.workspace, '.study');
        if (lstatSync(study, { throwIfNoEntry: false })?.isSymbolicLink())
            throw new Error('Study exam photo directory must not be a symbolic link.');
        const root = join(this.workspace, '.study', 'exam-sources');
        const rootInfo = lstatSync(root, { throwIfNoEntry: false });
        if (!rootInfo?.isDirectory() || rootInfo.isSymbolicLink())
            return;
        for (const attempt of readdirSync(root, { withFileTypes: true }))
            if (attempt.isDirectory() && !attempt.isSymbolicLink()) {
                const pages = join(root, attempt.name, 'pages');
                const info = lstatSync(pages, { throwIfNoEntry: false });
                if (!info?.isDirectory() || info.isSymbolicLink())
                    continue;
                for (const page of readdirSync(pages, { withFileTypes: true })) {
                    if (!page.isFile() || page.isSymbolicLink())
                        continue;
                    const relativePath = '.study/exam-sources/' + attempt.name + '/pages/' + page.name;
                    if (page.name.endsWith('.upload') || !keep.has(relativePath))
                        rmSync(join(pages, page.name), { force: true });
                }
            }
    }
}
function unresolved(answer) { return answer.status === 'unreadable' || answer.status === 'pending'; }
function assertNever(value) { throw new ExamError('invalid', 'Unsupported exam command: ' + String(value)); }
//# sourceMappingURL=store.js.map