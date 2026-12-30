import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { lstatSync, realpathSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import { mkdir, lstat, realpath, writeFile, rename, readFile, rm } from 'node:fs/promises';
import { join, sep } from 'node:path';
import sharp from 'sharp';
import { runImmediateTransaction } from "../shared-io.js";
import { materialReader } from "../workbooks/materials.js";
import { hasTable, readVersion, writeVersion } from "./paper-versions.js";
import { archiveGrades, onlineInput, photoHash, readInputs, readResult, readReview, recordResult, reservePhotos, writeReview } from "./paper-answers.js";
import { ensureExamStorage } from "./paper-migration.js";
import { textbookId } from "../textbooks/schema.js";
import { scoreExamAnswer } from "./scoring.js";
import { captureSchema, mistakeSchema } from "../mistakes/schema.js";
import { MistakeStore } from "../mistakes/store.js";
import { examCommandSchema, examPageRanges, examPhotoSchema, examQuestionPage, examVersionSchema, } from "./schema.js";
function requireSheetReferences(version) {
    for (const question of version.questions) {
        if (!question.chineseSheet && !question.englishSheet)
            continue;
        const reference = question.concepts[0];
        if (!reference?.pageId || !reference.contentSha256)
            throw new ExamError('invalid', '请先为听写题关联来源课页');
    }
}
/** Structured domain error raised by ExamStore for invalid, missing, conflicting, or unavailable operations. */
export class ExamError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
const hash = (value) => createHash('sha256').update(value).digest('hex');
const json = JSON.stringify;
const unresolved = (answer) => answer.status === 'unreadable' || answer.status === 'pending';
/** Durable SQLite store for Study exam versions, attempts, photos, reviews, hints, and mistake links. */
export class ExamStore {
    db;
    workspace;
    mistakes;
    constructor(db, workspace, mistakes = new MistakeStore(db, workspace)) {
        this.db = db;
        this.workspace = workspace;
        this.mistakes = mistakes;
        ensureExamStorage(db, () => this.attemptCode());
        this.recoverPhotoWrites();
    }
    transaction(fn) { return this.db.isTransaction ? fn() : runImmediateTransaction(this.db, fn); }
    run(owner, requestId, input, fn) {
        const digest = hash(json({ owner, input }));
        return this.transaction(() => {
            const old = this.db.prepare('SELECT * FROM paper_operations WHERE request_id=?').get(requestId);
            if (old) {
                if (old.input_hash !== digest)
                    throw new ExamError('conflict', '同一请求编号不能用于不同内容');
                if (old.version_id)
                    return this.getVersion(String(old.version_id), owner);
                const attemptId = String(old.attempt_id), questionId = String(old.hint_slot);
                if (!old.hint_slot)
                    return this.getAttempt(attemptId, owner);
                const row = this.attemptRow(attemptId, owner);
                const hint = this.attemptVersion(row).questions.find(q => q.id === questionId).hint;
                return { attemptId, questionId, hint, hintCount: this.questionHintCount(attemptId, questionId) };
            }
            const result = fn();
            this.db.prepare('INSERT INTO paper_operations VALUES(?,?,?,?,?,?)').run(requestId, digest, Date.now(), 'id' in result ? result.id : 'attemptId' in result ? result.attemptId : null, 'version' in result ? result.versionId : null, 'questionId' in result ? result.questionId : null);
            return result;
        });
    }
    version(id, cache) {
        const cached = cache?.get(id);
        if (cached)
            return cached;
        const alias = this.db.prepare('SELECT paper_id FROM paper_version_aliases WHERE version_id=?').get(id);
        const paperId = String(alias?.paper_id ?? id);
        const row = this.db.prepare('SELECT p.*,p.subject_id AS subject,p.total_score AS total_points,p.duration_minutes AS time_limit,p.row_revision AS version_revision,p.id AS version_id FROM papers p WHERE p.id=?').get(paperId);
        if (!row)
            throw new ExamError('missing', '试卷版本不存在');
        const parsed = { ...row, body: readVersion(this.db, row) };
        cache?.set(id, parsed);
        return parsed;
    }
    attemptVersion(row) {
        const paper = this.db.prepare('SELECT * FROM papers WHERE id=? AND owner=?').get(String(row.paper_id), String(row.owner));
        if (!paper)
            throw new ExamError('missing', '试卷不存在');
        return readVersion(this.db, paper, String(row.attempt_id));
    }
    attemptRow(id, owner) {
        const row = this.db.prepare("SELECT *,id AS attempt_id,status AS state FROM attempts WHERE attempt_code IS NOT NULL AND (id=?)").get(id);
        if (!row || (owner !== undefined && row.owner !== owner))
            throw new ExamError('missing', '本次作答不存在');
        return row;
    }
    questionHintCount(attemptId, questionId) {
        return Number(this.db.prepare('SELECT COUNT(*) AS n FROM paper_hints WHERE attempt_id=? AND question_id=?').get(attemptId, questionId).n);
    }
    toAttempt(row, versionCache) {
        const attemptId = String(row.attempt_id), version = this.version(String(row.paper_id), versionCache), body = this.attemptVersion(row);
        const result = readResult(this.db, attemptId);
        const hintCounts = new Map();
        for (const hintRow of this.db.prepare('SELECT question_id,COUNT(*) AS n FROM paper_hints WHERE attempt_id=? GROUP BY question_id').all(attemptId)) {
            hintCounts.set(String(hintRow.question_id), Number(hintRow.n));
        }
        const parsedAnswers = readInputs(this.db, attemptId);
        return {
            id: attemptId, paperId: String(row.paper_id), versionId: String(row.paper_id), code: String(row.attempt_code),
            expectedPageCount: this.pageCount(body), versionNumber: 1,
            title: body.title, subject: body.subject, scopeTitle: body.scopeTitle,
            mode: row.mode, state: row.state,
            startedAt: Number(row.started_at), ...(row.submitted_at == null ? {} : { submittedAt: Number(row.submitted_at) }),
            ...(row.actual_date == null ? {} : { actualDate: String(row.actual_date) }),
            ...(row.duration_minutes == null ? {} : { durationMinutes: Number(row.duration_minutes) }),
            hintedQuestionIds: [...hintCounts.keys()],
            answers: parsedAnswers.map(answer => ({ ...answer, hintCount: hintCounts.get(answer.questionId) ?? 0 })),
            ...(row.mode === 'online' && row.state === 'in-progress' && version.body.rules.feedback === 'per-question' && !this.requiresReview(attemptId)
                ? { feedback: parsedAnswers.map(answer => scoreExamAnswer(body.questions.find(q => q.id === answer.questionId), answer.response)) } : {}),
            review: readReview(this.db, attemptId), photos: this.photos(attemptId), ...(result ? { result } : {}), rowRevision: Number(row.row_revision),
        };
    }
    list(owner) {
        const versionCache = new Map();
        const papers = this.db.prepare("SELECT *,id AS paper_id,subject_id AS subject FROM papers WHERE source='generated' AND owner=? ORDER BY updated_at DESC").all(owner).map(row => {
            const v = this.version(String(row.paper_id), versionCache);
            const last = this.db.prepare('SELECT id AS attempt_id,status AS state FROM attempts WHERE paper_id=? ORDER BY started_at DESC LIMIT 1').get(String(row.paper_id));
            return {
                id: String(row.paper_id), title: String(row.title), subject: row.subject, bookId: String(row.book_id),
                versionId: String(row.paper_id), versionNumber: 1, sealed: false,
                state: last ? String(last.state) : v ? 'draft' : 'confirmed',
                questionCount: v?.body.questions.length ?? 0, totalPoints: v?.body.totalPoints ?? 0,
                ...(last ? { latestAttemptId: String(last.attempt_id) } : {}), createdAt: Number(row.created_at),
            };
        });
        return { papers, attempts: this.db.prepare("SELECT *,id AS attempt_id,status AS state FROM attempts WHERE attempt_code IS NOT NULL AND owner=? ORDER BY started_at DESC LIMIT 100").all(owner).map(row => this.toAttempt(row, versionCache)) };
    }
    /** List unconfirmed exam attempts with their owning session IDs for authorized home and parent summaries. */
    pendingSummaries(owner) {
        return this.db.prepare(`SELECT a.id AS attempt_id,a.attempt_code,a.mode,a.status AS state,a.source_session_id,a.started_at,p.title,p.subject_id AS subject
      FROM attempts a JOIN papers p ON p.id=a.paper_id
      WHERE a.owner=? AND a.attempt_code IS NOT NULL AND a.status <> 'confirmed' ORDER BY a.started_at DESC,a.id`).all(owner).map(row => ({
            attemptId: String(row.attempt_id), code: String(row.attempt_code), title: String(row.title), subject: String(row.subject),
            mode: row.mode, state: row.state,
            sourceSessionId: String(row.source_session_id), startedAt: Number(row.started_at),
        }));
    }
    getAttempt(id, owner) { return this.toAttempt(this.attemptRow(id, owner)); }
    getAttemptForPhone(locator, owner) {
        const row = this.db.prepare("SELECT *,id AS attempt_id,status AS state FROM attempts WHERE attempt_code IS NOT NULL AND (id=? OR attempt_code=?)").get(locator, locator.toUpperCase());
        if (!row || row.owner !== owner)
            throw new ExamError('missing', '本次作答不存在');
        const attempt = this.toAttempt(row);
        if (attempt.mode !== 'paper')
            throw new ExamError('invalid', '只能交回纸面作答');
        return { attemptId: attempt.id, code: attempt.code, title: attempt.title, paperId: attempt.paperId, versionId: attempt.versionId, versionNumber: attempt.versionNumber, state: attempt.state, expectedPageCount: attempt.expectedPageCount, pages: attempt.photos };
    }
    getVersion(id, owner, attemptId) {
        const row = this.version(id);
        if (owner !== undefined && row.owner !== owner)
            throw new ExamError('missing', '试卷版本不存在');
        const paperId = String(row.paper_id ?? row.id);
        const attempt = attemptId ? this.attemptRow(attemptId, owner) : undefined;
        if (attempt && attempt.paper_id !== paperId)
            throw new ExamError('missing', '作答不属于这张试卷');
        const materials = new Map();
        if (hasTable(this.db, 'workbook_question_materials')) {
            const read = materialReader(this.db, String(row.owner));
            const slots = attemptId ? this.db.prepare('SELECT slot,question_id FROM answers WHERE attempt_id=?').all(attemptId)
                : this.db.prepare('SELECT slot,question_id FROM paper_questions WHERE paper_id=?').all(paperId);
            for (const q of slots) {
                const resolved = read(String(q.question_id));
                if (resolved.length)
                    materials.set(String(q.slot), resolved);
            }
        }
        return { ...(materials.size && { materials: Object.fromEntries(materials) }),
            ...(row.source === 'school' ? { source: 'school' } : {}), paperId, version: attempt ? this.attemptVersion(attempt) : row.body, versionId: paperId, versionNumber: 1, sealed: false, revision: Number(row.row_revision) };
    }
    confirmed(owner) {
        const versionCache = new Map();
        return this.db.prepare("SELECT *,id AS attempt_id,status AS state FROM attempts WHERE attempt_code IS NOT NULL AND owner=? AND status='confirmed' ORDER BY started_at DESC").all(owner).map(row => ({
            attempt: this.toAttempt(row, versionCache), sourceSessionId: String(row.source_session_id), version: this.attemptVersion(row),
        }));
    }
    command(owner, learnerId, termId, sourceSessionId, reviewer, input) {
        const c = examCommandSchema.parse(input);
        switch (c.action) {
            case 'list': return this.list(owner);
            case 'get-attempt': return this.getAttempt(c.attemptId, owner);
            case 'get-version': return this.getVersion(c.versionId, owner, c.attemptId);
            case 'save-draft': return this.saveDraft(owner, c.requestId, c.version, c.versionId, c.revision);
            case 'seal': return this.seal(owner, c.requestId, c.paperId, c.versionId, c.revision);
            case 'new-version': return this.newVersion(owner, c.requestId, c.paperId, c.versionId);
            case 'start': return this.start(owner, learnerId, termId, sourceSessionId, c.requestId, c.paperId, c.versionId, c.mode);
            case 'answer': return this.answer(owner, c.requestId, c.attemptId, c.answer);
            case 'hint': return this.hint(owner, c.requestId, c.attemptId, c.questionId);
            case 'submit': return this.submit(owner, c.requestId, c.attemptId);
            case 'review': return this.review(owner, c.requestId, c.attemptId, c.revision, c.actualDate, c.durationMinutes, c.answers);
            case 'confirm': return this.confirm(owner, c.requestId, c.attemptId, c.revision, reviewer);
            case 'correct': return this.correct(owner, c.requestId, c.attemptId, c.question, c.revision, reviewer);
            case 'recognize': return this.prepareReview(owner, c.requestId, c.attemptId);
            case 'select-photo': return this.selectPhoto(owner, c.requestId, c.attemptId, c.pageNumber, c.photoId, c.revision);
        }
    }
    saveDraft(owner, requestId, input, versionId, revision) {
        const version = examVersionSchema.parse(input);
        requireSheetReferences(version);
        return this.run(owner, requestId, { action: 'save-draft', version, versionId, revision }, () => {
            const current = this.db.prepare('SELECT * FROM papers WHERE id=?').get(version.paperId);
            if (versionId !== undefined) {
                if (!current || String(current.id) !== versionId && !this.db.prepare('SELECT 1 FROM paper_version_aliases WHERE version_id=? AND paper_id=?').get(versionId, version.paperId) || Number(current.row_revision) !== revision || current.owner !== owner)
                    throw new ExamError('conflict', '试卷已变化，请刷新后核对');
            }
            else if (current && current.owner !== owner)
                throw new ExamError('conflict', '试卷不存在或无权访问');
            return this.persistDraft(owner, version);
        });
    }
    persistDraft(owner, version) {
        const now = Date.now();
        const paper = this.db.prepare('SELECT * FROM papers WHERE id=?').get(version.paperId);
        if (!paper)
            this.db.prepare("INSERT INTO papers(source,id,owner,title,subject_id,book_id,created_at,updated_at) VALUES('generated',?,?,?,?,?,?,?)").run(version.paperId, owner, version.title, version.subject, version.bookId, now, now);
        else {
            if (paper.owner !== owner || paper.source !== 'generated')
                throw new ExamError('missing', '试卷不存在');
        }
        const currentPaper = this.db.prepare('SELECT * FROM papers WHERE id=?').get(version.paperId) ?? { row_revision: 0, created_at: now };
        const versionId = version.paperId, revision = Number(currentPaper.row_revision ?? 0) + 1;
        writeVersion(this.db, version, { id: versionId, owner, number: 1, revision, status: 'draft', createdAt: Number(currentPaper.created_at ?? now) });
        return { paperId: version.paperId, versionId, versionNumber: 1, sealed: false, version, revision };
    }
    /** Return the set of question IDs for which the learner requested at least one hint in this attempt. */
    hintedQuestionIds(attemptId) {
        return new Set(this.db.prepare('SELECT DISTINCT question_id FROM paper_hints WHERE attempt_id=?').all(attemptId).map(row => String(row.question_id)));
    }
    beginGeneration(requestId, inputHash) {
        const saved = this.db.prepare('SELECT input_hash,state,version_id FROM paper_generations WHERE request_id=?').get(requestId);
        if (!saved)
            return undefined;
        if (saved.input_hash !== inputHash)
            throw new ExamError('conflict', '同一生成编号不能用于不同试卷要求');
        if (saved.state !== 'complete') {
            throw new ExamError('conflict', saved.state === 'failed'
                ? '上次出题请求已失败且结果未知。请刷新试卷列表，确认没有草稿后发起新的出题请求。'
                : '上次出题请求的结果未知。请刷新试卷列表，确认没有草稿后再明确重试。');
        }
        return this.getVersion(String(saved.version_id));
    }
    reserveGeneration(requestId, inputHash) {
        return this.transaction(() => {
            const prior = this.beginGeneration(requestId, inputHash);
            if (prior)
                return prior;
            this.db.prepare("INSERT INTO paper_generations(request_id,input_hash,state,version_id,created_at) VALUES(?,?,'running',NULL,?)").run(requestId, inputHash, Date.now());
            return undefined;
        });
    }
    commitGeneratedDraft(owner, requestId, inputHash, input) {
        return this.transaction(() => {
            const reservation = this.db.prepare('SELECT state,input_hash,version_id FROM paper_generations WHERE request_id=?').get(requestId);
            if (!reservation || reservation.input_hash !== inputHash)
                throw new ExamError('conflict', '出题请求没有有效预留');
            if (reservation.state === 'complete')
                return this.getVersion(String(reservation.version_id), owner);
            if (reservation.state !== 'running')
                throw new ExamError('conflict', '出题请求已失效，请发起新的出题请求');
            const result = this.persistDraft(owner, examVersionSchema.parse(input));
            this.db.prepare("UPDATE paper_generations SET state='complete',version_id=?,created_at=? WHERE request_id=? AND state='running'").run(result.versionId, Date.now(), requestId);
            return result;
        });
    }
    /** Mark a failed or canceled generation reservation so callers can distinguish aborted work from live runs. */
    failGeneration(requestId) {
        const now = Date.now();
        this.db.prepare("UPDATE paper_generations SET state='failed',created_at=? WHERE request_id=? AND state='running'").run(now, requestId);
    }
    beginTranscription(owner, requestId, attemptId, revision, allowRetry = false) {
        return this.transaction(() => {
            const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
            const photos = this.toAttempt(row).photos.filter(photo => photo.state === 'selected'), fingerprint = photoHash(photos);
            this.assertPages(version, photos);
            const prior = this.db.prepare('SELECT attempt_id,photo_hash,state FROM paper_transcriptions WHERE request_id=?').get(requestId);
            if (prior) {
                if (prior.attempt_id !== attemptId || prior.photo_hash !== fingerprint)
                    throw new ExamError('conflict', '相同转写编号不能用于不同照片');
                if (prior.state === 'complete')
                    return { cached: this.getAttempt(attemptId, owner), version, photos };
                throw new ExamError('conflict', '上次答案转写的结果未知。请对照原图手动核验，或明确发起新的转写。');
            }
            if (this.db.prepare("SELECT 1 FROM paper_transcriptions WHERE attempt_id=? AND photo_hash=? AND state='complete' LIMIT 1").get(attemptId, fingerprint))
                return { cached: this.getAttempt(attemptId, owner), version, photos };
            if (this.db.prepare("SELECT request_id FROM paper_transcriptions WHERE attempt_id=? AND photo_hash=? AND state='running' LIMIT 1").get(attemptId, fingerprint))
                throw new ExamError('conflict', '相同照片已有正在进行的转写请求，请等待结果或对照原图手动核验。');
            const unknown = this.db.prepare("SELECT request_id FROM paper_transcriptions WHERE attempt_id=? AND photo_hash=? AND state='unknown'").all(attemptId, fingerprint);
            if (unknown.length && !allowRetry)
                throw new ExamError('conflict', '上次答案转写的结果未知。刷新确认没有已保存结果后，使用“重新发起”明确重试。');
            if (unknown.length)
                this.db.prepare("UPDATE paper_transcriptions SET state='superseded',created_at=? WHERE attempt_id=? AND photo_hash=? AND state='unknown'").run(Date.now(), attemptId, fingerprint);
            if (Number(row.row_revision) !== revision || !['awaiting-pages', 'review'].includes(String(row.state)))
                throw new ExamError('conflict', '照片或核验内容已变化，请刷新后核对');
            reservePhotos(this.db, requestId, attemptId, photos, 'running', Date.now());
            return { version, photos };
        });
    }
    /** Keep a failed model result reserved until the parent explicitly starts a new request. */
    failTranscription(requestId, attemptId) {
        this.db.prepare("UPDATE paper_transcriptions SET state='unknown',created_at=? WHERE request_id=? AND attempt_id=? AND state='running'").run(Date.now(), requestId, attemptId);
    }
    seal(owner, requestId, paperId, versionId, revision) {
        return this.run(owner, requestId, { action: 'seal', paperId, versionId, revision }, () => {
            const row = this.version(versionId);
            if (row.owner !== owner || String(row.paper_id ?? row.id) !== paperId || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '试卷已变化，请刷新后核对');
            requireSheetReferences(row.body);
            const now = Date.now();
            this.db.prepare('UPDATE papers SET updated_at=?,row_revision=row_revision+1 WHERE id=? AND row_revision=?').run(now, paperId, revision);
            return { ...this.getVersion(versionId, owner), sealed: false };
        });
    }
    newVersion(owner, requestId, paperId, versionId) {
        return this.run(owner, requestId, { action: 'new-version', paperId, versionId }, () => {
            const current = this.getVersion(versionId, owner);
            if (current.source === 'school' || current.paperId !== paperId)
                throw new ExamError('missing', '试卷不存在');
            return current;
        });
    }
    start(owner, learnerId, termId, sourceSessionId, requestId, paperId, versionId, mode) {
        return this.run(owner, requestId, { action: 'start', paperId, versionId, mode }, () => {
            const paper = this.db.prepare('SELECT owner,source FROM papers WHERE id=?').get(paperId), version = this.version(versionId);
            if (!paper || paper.owner !== owner || String(version.paper_id ?? version.body.paperId) !== paperId)
                throw new ExamError('conflict', '试卷不存在或无权访问');
            const attemptId = randomUUID();
            this.db.prepare("INSERT INTO attempts(source,id,attempt_code,request_id,owner,learner_id,term_id,source_session_id,paper_id,mode,status,started_at) VALUES(?,?,?,?,?,?,?,?,?,?,'in-progress',?)").run(String(paper.source), attemptId, this.attemptCode(), requestId, owner, learnerId, termId, sourceSessionId, paperId, mode, Date.now());
            this.db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,number,judgment,max_points,seen_revision)
        SELECT lower(hex(randomblob(16))),?,p.question_id,p.slot,p.position,p.number,'pending',p.points,q.revision
        FROM paper_questions p JOIN questions q ON q.id=p.question_id WHERE p.paper_id=?`).run(attemptId, paperId);
            return this.getAttempt(attemptId);
        });
    }
    answer(owner, requestId, attemptId, input) {
        return this.run(owner, requestId, { action: 'answer', attemptId, answer: input }, () => {
            const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
            if (row.mode !== 'online' || row.state !== 'in-progress')
                throw new ExamError('conflict', '本次作答已提交或不是线上作答');
            if (version.rules.timeLimitMinutes && Date.now() > Number(row.started_at) + version.rules.timeLimitMinutes * 60_000)
                throw new ExamError('conflict', '作答时间已结束，请交卷');
            if (!version.questions.some(q => q.id === input.questionId))
                throw new ExamError('missing', '题目不属于本次试卷');
            onlineInput(this.db, attemptId, { ...input, updatedAt: Date.now() });
            this.db.prepare('UPDATE attempts SET row_revision=row_revision+1 WHERE id=?').run(attemptId);
            return this.getAttempt(attemptId);
        });
    }
    hint(owner, requestId, attemptId, questionId) {
        return this.run(owner, requestId, { action: 'hint', attemptId, questionId }, () => {
            const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
            const question = version.questions.find(q => q.id === questionId);
            if (!question || row.mode !== 'online' || row.state !== 'in-progress' || !version.rules.hintsAllowed)
                throw new ExamError('invalid', '当前作答不能使用提示');
            if (!this.hintedQuestionIds(attemptId).has(questionId)) {
                this.db.prepare('INSERT INTO paper_hints VALUES(?,?,?,?)').run(requestId, attemptId, questionId, Date.now());
                this.db.prepare('UPDATE attempts SET row_revision=row_revision+1 WHERE id=?').run(attemptId);
            }
            return { attemptId, questionId, hintCount: this.questionHintCount(attemptId, questionId), hint: question.hint };
        });
    }
    requiresReview(attemptId) {
        return !!this.db.prepare(`SELECT 1 FROM answers a JOIN questions q ON q.id=a.question_id
        JOIN attempts t ON t.id=a.attempt_id
        LEFT JOIN paper_questions p ON p.paper_id=t.paper_id AND p.slot=a.slot AND p.question_id=a.question_id
        WHERE a.attempt_id=? AND (a.seen_revision IS NULL OR a.seen_revision<>q.revision OR p.id IS NULL OR p.points IS NOT a.max_points) LIMIT 1`).get(attemptId);
    }
    submit(owner, requestId, attemptId) {
        return this.run(owner, requestId, { action: 'submit', attemptId }, () => {
            const row = this.attemptRow(attemptId, owner);
            if (row.mode !== 'online' || row.state !== 'in-progress')
                throw new ExamError('conflict', '本次作答已提交');
            const version = this.attemptVersion(row);
            this.db.prepare("UPDATE attempts SET status='submitted',submitted_at=?,row_revision=row_revision+1 WHERE id=?").run(Date.now(), attemptId);
            const answers = new Map((readInputs(this.db, attemptId)).map(item => [item.questionId, item]));
            const changed = this.requiresReview(attemptId);
            const review = changed
                ? version.questions.map(question => ({ questionId: question.id, response: answers.get(question.id)?.response ?? '', status: 'pending', score: null, reason: '题目已修改，请人工核对后判分' }))
                : version.questions.map(question => scoreExamAnswer(question, answers.get(question.id)?.response ?? ''));
            writeReview(this.db, attemptId, review, 'automatic');
            this.db.prepare("UPDATE attempts SET status='review',row_revision=row_revision+1 WHERE id=?").run(attemptId);
            return this.getAttempt(attemptId);
        });
    }
    prepareReview(owner, requestId, attemptId) {
        return this.run(owner, requestId, { action: 'recognize', attemptId }, () => {
            const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
            if (row.mode !== 'paper' || row.state !== 'awaiting-pages')
                throw new ExamError('conflict', '纸面作答页面尚未收齐');
            this.assertPages(version, this.photos(attemptId), '试卷有缺页，请补拍后再识别');
            const review = version.questions.map(q => ({ questionId: q.id, response: '', status: 'pending', score: null, reason: '等待对照原图核验' }));
            writeReview(this.db, attemptId, review, 'pending');
            this.db.prepare("UPDATE attempts SET status='review',submitted_at=?,row_revision=row_revision+1 WHERE id=?").run(Date.now(), attemptId);
            return this.getAttempt(attemptId);
        });
    }
    /** Commit one transcription only while the selected photos and answer revision still match. */
    saveTranscription(owner, requestId, attemptId, revision, answers) {
        return this.transaction(() => {
            const row = this.attemptRow(attemptId, owner);
            if (row.mode !== 'paper' || !['awaiting-pages', 'review'].includes(String(row.state)) || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '照片或核验内容已变化，请刷新后核对');
            const version = this.attemptVersion(row), photos = this.photos(attemptId).filter(p => p.state === 'selected');
            this.assertPages(version, photos);
            this.assertReview(version, answers, false);
            const current = this.db.prepare('SELECT photo_hash,state FROM paper_transcriptions WHERE request_id=?').get(requestId);
            if (!current || current.photo_hash !== photoHash(photos))
                throw new ExamError('conflict', '转写照片已变化，请刷新后核验');
            if (current.state === 'complete')
                return this.getAttempt(attemptId, owner);
            if (current.state !== 'running')
                throw new ExamError('conflict', '这次转写请求已结束，请发起新的明确请求');
            const now = Date.now();
            writeReview(this.db, attemptId, answers, 'transcribed');
            archiveGrades(this.db, attemptId, requestId, 'transcribed', answers, now);
            this.db.prepare("UPDATE paper_transcriptions SET state='complete',created_at=? WHERE request_id=? AND state='running'").run(now, requestId);
            this.db.prepare("UPDATE attempts SET status='review',submitted_at=COALESCE(submitted_at,?),row_revision=row_revision+1 WHERE id=?").run(now, attemptId);
            return this.getAttempt(attemptId);
        });
    }
    /** Selected page coverage is required for both manual review and model transcription. */
    assertPages(version, photos, message = '试卷有缺页，请补拍后再核验') {
        const present = new Set(photos.filter(photo => photo.state === 'selected').map(photo => photo.pageNumber));
        if (Array.from({ length: this.pageCount(version) }, (_, index) => index + 1).some(page => !present.has(page)))
            throw new ExamError('conflict', message);
    }
    review(owner, requestId, attemptId, revision, actualDate, duration, input) {
        return this.run(owner, requestId, { action: 'review', attemptId, revision, actualDate, duration, answers: input }, () => {
            const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
            if (row.state !== 'review' || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '作答已变化，请刷新后核验');
            this.assertReview(version, input, false);
            writeReview(this.db, attemptId, input, 'parent');
            archiveGrades(this.db, attemptId, requestId, 'reviewed', input, Date.now());
            this.db.prepare('UPDATE attempts SET actual_date=?,duration_minutes=?,row_revision=row_revision+1 WHERE id=?').run(actualDate ?? null, duration ?? null, attemptId);
            return this.getAttempt(attemptId);
        });
    }
    confirm(owner, requestId, attemptId, revision, reviewer) {
        const digest = hash(json({ owner, action: 'confirm', attemptId, revision }));
        return this.transaction(() => {
            const row = this.attemptRow(attemptId, owner);
            if (row.confirm_request_id === requestId) {
                if (row.confirm_hash !== digest)
                    throw new ExamError('conflict', '相同确认编号不能用于不同内容');
                return this.getAttempt(attemptId);
            }
            if (this.db.prepare('SELECT input_hash FROM paper_operations WHERE request_id=?').get(requestId))
                throw new ExamError('conflict', '同一请求编号不能用于不同内容');
            if (row.state !== 'review' || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '作答已变化，请刷新后核验');
            const version = this.attemptVersion(row), review = readReview(this.db, attemptId);
            this.assertReview(version, review);
            if (row.mode === 'paper') {
                const photos = this.photos(attemptId);
                this.assertPages(version, photos);
                for (const photo of photos.filter(item => item.state === 'selected'))
                    this.photo(attemptId, photo.id);
            }
            const now = Date.now(), score = review.reduce((sum, item) => sum + (item.score ?? 0), 0);
            recordResult(this.db, attemptId, score, now, reviewer);
            archiveGrades(this.db, attemptId, requestId, 'confirmed', review, now, reviewer);
            this.db.prepare('UPDATE attempts SET confirm_request_id=?,confirm_hash=?,row_revision=row_revision+1 WHERE id=?').run(requestId, digest, attemptId);
            this.writeMistakeAssociations(attemptId, version, review, now);
            const confirmed = this.getAttempt(attemptId);
            this.db.prepare('INSERT INTO paper_operations VALUES(?,?,?,?,NULL,NULL)').run(requestId, digest, now, attemptId);
            return confirmed;
        });
    }
    correct(owner, requestId, attemptId, input, revision, reviewer) {
        return this.run(owner, requestId, { action: 'correct', attemptId, question: input, revision }, () => {
            const row = this.attemptRow(attemptId, owner);
            if (row.state !== 'confirmed' || Number(row.row_revision) !== revision)
                throw new ExamError('conflict', '作答已变化，请刷新后更正');
            const version = this.attemptVersion(row), q = version.questions.find(item => item.id === input.questionId);
            if (!q || input.score === null || input.score > q.maxPoints || unresolved(input))
                throw new ExamError('invalid', '更正结果不完整或分数超出本题分值');
            const answers = readReview(this.db, attemptId), index = answers.findIndex(item => item.questionId === input.questionId);
            if (index < 0)
                throw new ExamError('missing', '题目结果不存在');
            const previous = answers[index], now = Date.now();
            answers[index] = input;
            this.assertReview(version, answers);
            const score = answers.reduce((sum, item) => sum + (item.score ?? 0), 0);
            const correction = randomUUID();
            archiveGrades(this.db, attemptId, requestId, 'before', [previous], now, reviewer, correction);
            archiveGrades(this.db, attemptId, requestId, 'after', [input], now, reviewer, correction);
            writeReview(this.db, attemptId, answers, 'parent');
            recordResult(this.db, attemptId, score, now, reviewer);
            this.db.prepare('UPDATE attempts SET row_revision=row_revision+1 WHERE id=?').run(attemptId);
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
        const attempt = this.attemptRow(attemptId), version = this.attemptVersion(attempt);
        if (pageNumber < 1 || pageNumber > this.pageCount(version))
            throw new ExamError('invalid', '页码不属于本次试卷');
        const digest = hash(bytes), old = this.db.prepare('SELECT * FROM paper_photos WHERE photo_id=?').get(photoId);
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
        const target = join(this.workspace, '.study', 'exam-sources', attemptId, 'pages', photoId);
        const dirs = [join(this.workspace, '.study'), join(this.workspace, '.study', 'exam-sources'), join(this.workspace, '.study', 'exam-sources', attemptId), join(this.workspace, '.study', 'exam-sources', attemptId, 'pages')];
        for (const dir of dirs) {
            if ((await lstat(dir).catch(() => undefined))?.isSymbolicLink())
                throw new ExamError('invalid', '试卷照片目录不能是符号链接');
            await mkdir(dir, { recursive: true, mode: 0o700 });
        }
        for (const path of [target, target + '.upload'])
            if ((await lstat(path).catch(() => undefined))?.isSymbolicLink())
                throw new ExamError('invalid', '试卷照片不能是符号链接');
        await writeFile(target + '.upload', bytes, { mode: 0o600, flush: true });
        await rename(target + '.upload', target);
        try {
            return this.transaction(() => {
                const current = this.attemptRow(attemptId);
                if (!['in-progress', 'awaiting-pages', 'review'].includes(String(current.state)))
                    throw new ExamError('conflict', '本次作答已开始核验，请刷新后核对');
                const selected = !this.db.prepare('SELECT 1 FROM paper_photos WHERE attempt_id=? AND page_number=? AND selected=1').get(attemptId, pageNumber);
                this.db.prepare('INSERT INTO paper_photos(photo_id,attempt_id,page_number,sha256,media_type,relative_path,selected,created_at) VALUES(?,?,?,?,?,?,?,?)').run(photoId, attemptId, pageNumber, digest, 'image/' + info.format, '.study/exam-sources/' + attemptId + '/pages/' + photoId, Number(selected), Date.now());
                this.db.prepare("UPDATE attempts SET status=CASE WHEN status='in-progress' THEN 'awaiting-pages' ELSE status END,row_revision=row_revision+1 WHERE id=?").run(attemptId);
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
            const row = this.attemptRow(attemptId, owner);
            if (Number(row.row_revision) !== revision || !['awaiting-pages', 'in-progress', 'review'].includes(String(row.state)))
                throw new ExamError('conflict', '作答页面已变化，请刷新');
            if (!this.db.prepare('SELECT 1 FROM paper_photos WHERE attempt_id=? AND page_number=? AND photo_id=?').get(attemptId, page, photoId))
                throw new ExamError('missing', '照片候选不存在');
            if (row.state === 'review') {
                const version = this.attemptVersion(row), range = examPageRanges(version)[page - 1];
                const affected = new Set((range ? version.questions.slice(range.start, range.end) : []).map(q => q.id));
                const review = readReview(this.db, attemptId).map(a => affected.has(a.questionId) ? { ...a, status: 'pending', score: null, reason: '照片已更换，请重新核验' } : a);
                writeReview(this.db, attemptId, review, 'pending');
            }
            this.db.prepare('UPDATE paper_photos SET selected=0 WHERE attempt_id=? AND page_number=?').run(attemptId, page);
            this.db.prepare('UPDATE paper_photos SET selected=1 WHERE photo_id=?').run(photoId);
            this.db.prepare('UPDATE attempts SET row_revision=row_revision+1 WHERE id=?').run(attemptId);
            return this.getAttempt(attemptId);
        });
    }
    photoLookup(attemptId, photoId) {
        const row = this.db.prepare('SELECT relative_path,sha256,media_type FROM paper_photos WHERE attempt_id=? AND photo_id=?').get(attemptId, photoId);
        if (!row)
            throw new ExamError('missing', '试卷照片不存在');
        const file = join(this.workspace, String(row.relative_path)), study = join(this.workspace, '.study'), root = join(study, 'exam-sources');
        return { row, file, paths: [study, root, join(root, attemptId), join(root, attemptId, 'pages'), file] };
    }
    verifyPhotoMeta(info) {
        if (!info?.isFile())
            throw new ExamError('missing', '试卷照片不存在');
        if (info.size > 20 * 1024 * 1024)
            throw new ExamError('invalid', '试卷照片超过 20 MB 上限');
    }
    finalizePhoto(row, realRoot, realFile, bytes) {
        if (realFile !== realRoot && !realFile.startsWith(realRoot + sep))
            throw new ExamError('invalid', '试卷照片超出工作区范围');
        if (hash(bytes) !== row.sha256)
            throw new ExamError('conflict', '试卷照片已改变，请重新同步');
        return { bytes, sha256: String(row.sha256), mediaType: String(row.media_type) };
    }
    photo(attemptId, photoId) {
        const { row, file, paths } = this.photoLookup(attemptId, photoId);
        for (const path of paths)
            if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink())
                throw new ExamError('invalid', '试卷照片目录不能是符号链接');
        this.verifyPhotoMeta(lstatSync(file, { throwIfNoEntry: false }));
        const realFile = realpathSync(file);
        return this.finalizePhoto(row, realpathSync(this.workspace), realFile, readFileSync(realFile));
    }
    /** Asynchronously read a retained exam photo without blocking the event loop. */
    async photoAsync(attemptId, photoId) {
        const { row, file, paths } = this.photoLookup(attemptId, photoId);
        for (const path of paths)
            if ((await lstat(path).catch(() => undefined))?.isSymbolicLink())
                throw new ExamError('invalid', '试卷照片目录不能是符号链接');
        this.verifyPhotoMeta(await lstat(file).catch(() => undefined));
        const realFile = await realpath(file);
        return this.finalizePhoto(row, await realpath(this.workspace), realFile, await readFile(realFile));
    }
    /** Validate a structured mistake source against the confirmed attempt's current paper record. */
    validateMistakeSource(owner, source) {
        const attempt = this.getAttempt(source.attemptId, owner);
        if (attempt.state !== 'confirmed' || attempt.paperId !== source.paperId || attempt.versionId !== source.versionId)
            throw new ExamError('invalid', '错题来源必须属于已确认的试卷作答');
        const version = this.version(attempt.versionId).body, index = version.questions.findIndex(q => q.id === source.questionId);
        const answer = attempt.review.find(row => row.questionId === source.questionId);
        if (index < 0 || !answer || !['incorrect', 'partial', 'blank'].includes(answer.status))
            throw new ExamError('invalid', '这道题没有已确认的错题结果');
        const expectedPhotos = attempt.mode === 'paper' ? attempt.photos.filter(p => p.state === 'selected' && p.pageNumber === examQuestionPage(version, index)).map(p => p.id) : [];
        if (json(source.photos) !== json(expectedPhotos))
            throw new ExamError('invalid', '错题来源照片与已确认试卷不匹配');
        return { attempt, question: version.questions[index], answer, number: String(index + 1) };
    }
    photos(attemptId) {
        return this.db.prepare('SELECT * FROM paper_photos WHERE attempt_id=? ORDER BY page_number,created_at,photo_id').all(attemptId).map(row => examPhotoSchema.parse({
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
        const selectedPhotos = String(attempt.mode) === 'paper' ? this.photos(attemptId).filter(p => p.state === 'selected') : [];
        const batch = captureSchema.parse({ id: attemptId, title: version.title, subject: version.subject, date: String(attempt.actual_date ?? ''), closed: true, pages: [] });
        const batchKey = 'batch/' + attemptId;
        const batchRow = this.mistakes.row(batchKey);
        if (!batchRow?.value)
            this.mistakes.writeSourceInTransaction(batchKey, `exam-${attemptId}-${(batchRow?.revision ?? 0) + 1}`, batch, batch);
        const active = new Set();
        for (const answer of answers.filter(item => ['incorrect', 'partial'].includes(item.status) || (item.status === 'blank' && item.responseEvidence?.marking === 'wrong'))) {
            const question = version.questions.find(item => item.id === answer.questionId), qIndex = version.questions.indexOf(question);
            const mistakeId = hash(attemptId + '/' + question.id).slice(0, 40), key = 'question/' + mistakeId;
            active.add(mistakeId);
            if (onlyQuestionId && question.id !== onlyQuestionId)
                continue;
            const existing = this.mistakes.row(key)?.value ?? this.mistakes.retained?.(mistakeId);
            if (existing && !('stem' in existing))
                throw new ExamError('invalid', '错题来源不匹配');
            const defaultLinks = question.concepts.flatMap(c => c.pageId && c.contentSha256 ? [{ bookId: c.bookId, pageId: c.pageId, lessonId: c.lessonId, conceptId: c.conceptId, indexSha256: c.indexSha256, contentSha256: c.contentSha256, label: c.conceptTitle }] : []);
            const mergedLinks = existing?.links.length
                ? [...existing.links, ...defaultLinks.filter(l => !existing.links.some(old => old.bookId === l.bookId && old.pageId === l.pageId && old.lessonId === l.lessonId && old.conceptId === l.conceptId))].slice(0, 20)
                : defaultLinks;
            const defaultChineseTags = version.subject === 'chinese' ? (question.kind === 'dictation' ? ['typo'] : question.kind === 'recitation' ? ['recitation'] : []) : [];
            const mistake = mistakeSchema.parse({
                id: mistakeId, batchId: attemptId, number: String(qIndex + 1), stem: question.prompt,
                answer: answer.response, ...(answer.responseEvidence ? { responseEvidence: answer.responseEvidence } : {}), reference: existing?.reference ?? question.acceptedAnswers.join(' / '), note: existing?.note ?? ((answer.status === 'blank' ? '确认未作答 · ' : '') + answer.reason),
                ...(existing?.errorTags?.length ? { errorTags: existing.errorTags } : defaultChineseTags.length ? { errorTags: defaultChineseTags } : {}),
                judgment: answer.status === 'partial' ? 'partial' : 'wrong', grading: 'parent', confirmed: true, regions: existing?.regions ?? [],
                examSource: { paperId: version.paperId, versionId: String(attempt.paper_id), attemptId, questionId: question.id, photos: selectedPhotos.filter(p => p.pageNumber === examQuestionPage(version, qIndex)).map(p => p.id) },
                links: mergedLinks,
            });
            this.mistakes.writeSourceInTransaction(key, 'exam-result-' + attemptId + '-' + hash(json([attempt.row_revision, mistake])).slice(0, 16), mistake, mistake);
        }
        for (const value of this.mistakes.questions(attemptId)) {
            if (value.examSource?.attemptId !== attemptId || active.has(value.id))
                continue;
            if (onlyQuestionId && value.examSource.questionId !== onlyQuestionId)
                continue;
            const removal = { deleted: value.id, at };
            this.mistakes.writeSourceInTransaction('question/' + value.id, 'exam-result-' + attemptId + '-' + hash(json(removal)).slice(0, 16), removal, null);
        }
    }
    attemptCode() {
        const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        let code = '';
        do {
            code = Array.from(randomBytes(8), byte => alphabet[byte % alphabet.length]).join('');
        } while (this.db.prepare('SELECT 1 FROM attempts WHERE attempt_code=?').get(code));
        return code;
    }
    recoverPhotoWrites() {
        const keep = new Set(this.db.prepare('SELECT relative_path FROM paper_photos').all().map(row => String(row.relative_path)));
        if (lstatSync(join(this.workspace, '.study'), { throwIfNoEntry: false })?.isSymbolicLink())
            throw new Error('Study exam photo directory must not be a symbolic link.');
        const root = join(this.workspace, '.study', 'exam-sources'), rootInfo = lstatSync(root, { throwIfNoEntry: false });
        if (!rootInfo?.isDirectory() || rootInfo.isSymbolicLink())
            return;
        for (const attempt of readdirSync(root, { withFileTypes: true }))
            if (attempt.isDirectory() && !attempt.isSymbolicLink()) {
                const pages = join(root, attempt.name, 'pages'), info = lstatSync(pages, { throwIfNoEntry: false });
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
//# sourceMappingURL=store.js.map