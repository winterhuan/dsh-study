/** Protected entity storage with document projections for the existing Student client. */
import { LearningRewardStore } from "../rewards/store.js";
import { LearningProfileStore } from "../profile/store.js";
import { DatabaseSync } from 'node:sqlite';
import { chmodSync, lstatSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { CourseStore } from "./classroom.js";
import { StudentDocuments } from "./documents.js";
import { ensureDiagnosis, readDiagnosis, saveDiagnosis } from "../mistakes/diagnosis-store.js";
import { MistakeStore } from "../mistakes/store.js";
import { mistakeLinkKey, mistakeSchema } from "../mistakes/schema.js";
import { catalogLinkMigration, publishedBook } from "../knowledge/migration.js";
import { knowledgeIndexSchema } from "../knowledge/schema.js";
import { bookSchema } from "../textbooks/schema.js";
import { LessonAudioStore } from "../knowledge/audio-store.js";
import { SchoolPaperStore } from "../exams/school-store.js";
import { ExamStore } from "../exams/store.js";
import { WorkbookStore } from "../workbooks/store.js";
import { beginWorkspace, finishWorkspace } from "./upgrade.js";
import { ensureSections } from "../workbooks/section-tables.js";
import { stageMistakes } from "../mistakes/legacy.js";
import { readDirectory } from "./directory.js";
import { scopeHistory } from "../profile/history.js";
import { recordEvidence } from "./evidence.js";
import { QuestionBank } from "../bank/store.js";
import { graphCommand } from "../knowledge/graph-remote.js";
import { KnowledgePointCatalog } from "../knowledge/catalog.js";
import { VocabularyStore } from "../vocabulary/store.js";
import { ChineseWordbookStore } from "../chinese-wordbook/store.js";
import { MathNotebookStore } from "../math-notebook/store.js";
import { PracticeStore } from "../practice/store.js";
import { CadenceStore } from "../cadence/store.js";
import { ReadingStore } from "../reading/store.js";
import { migrateTables, runImmediateTransaction } from "../shared-io.js";
const json = JSON.stringify;
const legacyRecordPath = /^\.study\/(?:settings\.json$|state\.json$|collections\.json$|(?:worksheets|plans|archives|backups)(?:\/|$))/u;
const legacyGrades = ['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级'];
function extractLegacyProfile(raw) {
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        return undefined;
    }
    const profile = parsed && typeof parsed === 'object' && 'profile' in parsed ? parsed.profile : undefined;
    if (!profile || typeof profile !== 'object')
        return undefined;
    const r = profile;
    const name = typeof r.nickname === 'string' ? r.nickname.trim().slice(0, 40) : '';
    const region = typeof r.region === 'string' ? r.region.trim() : '';
    const system = r.schoolSystem === 'five-four' ? '五四学制' : r.schoolSystem === 'six-three' ? '六三制' : '';
    const n = typeof r.grade === 'number' && Number.isInteger(r.grade) && r.grade >= 1 ? r.grade : 0;
    const gradeLabel = n >= 1 && n <= 6 ? legacyGrades[n] : n > 6 ? `${n}年级` : '';
    const termLabel = r.term === 'first' ? '上册' : r.term === 'second' ? '下册' : '';
    const grade = [region, system, `${gradeLabel}${termLabel}`].filter(Boolean).join(' · ').slice(0, 40);
    return name || grade ? { name, grade } : undefined;
}
/** Upgrade older records to relational v5 storage and prevent older clients from reopening it. */
export class StudentRecordStore {
    path;
    workspace;
    db;
    documents;
    courses;
    readCache = new Map();
    readVersion = '';
    mistakes;
    audio;
    learningProfile;
    learningRewards;
    school;
    exams;
    bank;
    workbooks;
    knowledgePoints;
    vocabulary;
    chineseWordbook;
    mathNotebook;
    practice;
    cadence;
    reading;
    constructor(path, workspace = dirname(path), priorDirectories = []) {
        this.path = path;
        this.workspace = workspace;
        mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
        if (existsSync(path) && lstatSync(path).isSymbolicLink())
            throw new Error('Student database must not be a symbolic link.');
        this.db = new DatabaseSync(path);
        chmodSync(path, 0o600);
        try {
            const { upgrading, references, initialized } = beginWorkspace(this.db);
            const pending = upgrading ? stageMistakes(this.db) : undefined;
            this.knowledgePoints = new KnowledgePointCatalog(this.db);
            ensureSections(this.db);
            this.courses = new CourseStore(this.db, workspace);
            this.documents = new StudentDocuments(this.db, workspace);
            this.mistakes = new MistakeStore(this.db, workspace, () => json(this.courseOwner()));
            const ownerKey = json(this.courseOwner());
            const missing = this.db.prepare(`SELECT DISTINCT b.book_id, b.subject_id AS subject FROM textbooks b
        JOIN textbook_concepts c ON c.book_id=b.book_id AND c.retired_at IS NULL
        LEFT JOIN textbook_knowledge_points s ON s.book_id=c.book_id AND s.concept_id=c.concept_id AND s.owner=?
        WHERE s.knowledge_point_id IS NULL AND b.subject_id!='other'`).all(ownerKey);
            for (const row of missing) {
                const index = knowledgeIndexSchema.parse(this.documents.read(`.study/textbooks/${row.book_id}/knowledge.json`));
                const subject = bookSchema.shape.subject.parse(row.subject);
                if (subject !== 'other')
                    this.knowledgePoints.registerTextbookIndex(ownerKey, subject, index);
            }
            if (upgrading) {
                for (const row of this.db.prepare('SELECT DISTINCT owner,book_id FROM textbook_knowledge_points').all()) {
                    this.knowledgePoints.refreshSources(String(row.owner), String(row.book_id));
                }
            }
            const rows = WorkbookStore.openRows(this.db, this.knowledgePoints);
            this.workbooks = new WorkbookStore(this.db, this.mistakes, this.knowledgePoints, rows);
            pending?.prepare(this.mistakes.data, ownerKey, this.workbooks);
            this.school = new SchoolPaperStore(this.db, this.mistakes);
            this.exams = new ExamStore(this.db, workspace, this.mistakes);
            this.bank = new QuestionBank(this.db, this.knowledgePoints, this.mistakes, this.exams);
            if (upgrading) {
                for (const before of [...references, ...priorDirectories]) {
                    const after = readDirectory(this.db, before.bookId);
                    if (!after || before.review.candidateSha256 === after.review.candidateSha256)
                        continue;
                    const { bookId, pages, lessons, concepts } = before;
                    if (recordHash(json({ bookId, pages, lessons, concepts })) !== before.review.candidateSha256)
                        throw new Error('Invalid legacy review digest');
                    pending?.translate(this.migrateLinks(before, after, false));
                }
                const current = new Map();
                for (const w of this.workbooks.snapshot(ownerKey).books) {
                    if (w.archived)
                        continue;
                    const index = readDirectory(this.db, w.bookId);
                    if (!index)
                        continue;
                    const book = bookSchema.parse(this.documents.read(`.study/textbooks/${w.bookId}/book.json`));
                    const printed = new Map(this.db.prepare('SELECT page_id,printed_page FROM pages WHERE book_id=?').all(w.bookId).map(p => [String(p.page_id), String(p.printed_page)]));
                    const catalog = publishedBook(book, index, printed);
                    current.set(book.id, catalog);
                    this.workbooks.reconcile(w, catalog);
                }
                pending?.finish(this.mistakes.data, ownerKey);
                this.bank.review.importWorkbook(ownerKey, this.workbooks, current);
            }
            ensureDiagnosis(this.db, ownerKey);
            this.audio = new LessonAudioStore(this.db, workspace);
            this.learningProfile = new LearningProfileStore(this.db);
            this.learningRewards = new LearningRewardStore(this.db);
            this.vocabulary = new VocabularyStore(this.db);
            this.chineseWordbook = new ChineseWordbookStore(this.db);
            this.mathNotebook = new MathNotebookStore(this.db);
            this.practice = new PracticeStore(this.db, this.mistakes);
            this.cadence = new CadenceStore(this.db);
            this.reading = new ReadingStore(this.db);
            this.unifyProfile();
            if (initialized && this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='review_receipts'").get()
                && !this.db.prepare('SELECT 1 FROM review_receipts LIMIT 1').get())
                this.db.exec('DROP TABLE review_receipts');
            finishWorkspace(this.db, initialized);
        }
        catch (error) {
            if (this.db.isTransaction)
                this.db.exec('ROLLBACK');
            this.db.close();
            throw error;
        }
    }
    transaction(fn) { return runImmediateTransaction(this.db, fn); }
    scopedEvidence(rows, books, filter) {
        return scopeHistory(this.db, json(this.courseOwner()), rows, books, filter);
    }
    answerEvidence(session, contexts) {
        return recordEvidence(this.db, json(this.courseOwner()), session, contexts);
    }
    graph(command) {
        return graphCommand(this.db, json(this.courseOwner()), command);
    }
    migrateLinks(before, after, publication) {
        if (before.bookId !== after.bookId)
            throw new Error('Historical catalog belongs to another book.');
        const book = bookSchema.parse(this.documents.read(`.study/textbooks/${after.bookId}/book.json`));
        const printed = new Map(this.db.prepare('SELECT page_id, printed_page FROM pages WHERE book_id=?').all(book.id).map(p => [String(p.page_id), String(p.printed_page ?? '')]));
        const migrate = catalogLinkMigration(book, before, after, printed, publication);
        this.workbooks.migrateCatalog(publishedBook(book, after, printed), publishedBook(book, before, printed), migrate, publication);
        for (const { question, revision } of this.mistakes.questionsWithRevision()) {
            if (!question.confirmed || !question.links.some(l => l.bookId === book.id))
                continue;
            const mapped = question.links.map(migrate);
            if (mapped.every((link, i) => link === question.links[i]))
                continue;
            const links = [...new Map(mapped.map(link => [mistakeLinkKey(link), link])).values()];
            this.mistakes.writeSourceInTransaction('question/' + question.id, `catalog-${revision}-${after.review.candidateSha256.slice(0, 24)}`, { revision, links }, mistakeSchema.parse({ ...question, links }));
        }
        return migrate;
    }
    runMigrationOnce(key, fn) {
        const done = () => !!this.db.prepare('SELECT 1 FROM storage_metadata WHERE key=?').get(key);
        if (done())
            return;
        migrateTables(this.db, () => {
            if (done())
                return;
            fn();
            this.db.prepare("INSERT INTO storage_metadata VALUES (?,'1')").run(key);
        });
    }
    /** Merge legacy term-settings profile fields into learning_profiles once and drop the duplicate copy. */
    unifyProfile() {
        if (!this.db.prepare("SELECT 1 FROM pragma_table_info('terms') WHERE name='settings_json'").get())
            return;
        this.runMigrationOnce('profile-unified-v1', () => {
            for (const row of this.db.prepare("SELECT learner_id, term_id, settings_json FROM terms WHERE settings_json <> '{}'").all()) {
                const legacy = extractLegacyProfile(String(row.settings_json));
                if (!legacy)
                    throw new Error('无法迁移学期设置，已保留原库');
                const owner = json({ learnerId: String(row.learner_id), termId: String(row.term_id) });
                const current = this.learningProfile.read(owner);
                const name = current.fields.name || legacy.name, grade = current.fields.grade || legacy.grade;
                if (name !== current.fields.name || grade !== current.fields.grade) {
                    this.learningProfile.command(owner, { action: 'save', revision: current.revision, fields: { ...current.fields, name, grade } });
                }
            }
            this.db.exec("UPDATE terms SET settings_json='{}' WHERE settings_json <> '{}'; DELETE FROM record_revisions WHERE path='.study/settings.json'");
        });
        if (!this.db.prepare("SELECT 1 FROM terms WHERE settings_json <> '{}'").get())
            this.db.exec('ALTER TABLE terms DROP COLUMN settings_json');
    }
    /** Remove only the superseded learning data on first use by the new Host. */
    cutover() {
        this.runMigrationOnce('interactive-course-cutover', () => {
            this.db.exec("DELETE FROM record_revisions WHERE path NOT LIKE '.study/textbooks/%'; DELETE FROM storage_metadata WHERE key LIKE '.study/activity-context/%'");
            this.verifyIntegrity();
            rmSync(join(dirname(this.path), 'backups'), { recursive: true, force: true });
            const study = join(this.workspace, '.study');
            if (lstatSync(study, { throwIfNoEntry: false })?.isDirectory()) {
                const retired = new Set(['backups', 'blocks', 'plans', 'worksheets', 'archives', 'requests', 'course-sources', 'activity-context', 'cleanup', 'settings.json', 'state.json', 'v1-original.json', 'collections.json', 'openmaic-lessons.json', 'openmaic-cookies.txt', 'openmaic-headers.txt', 'openmaic-generate-resp.json', 'openmaic-poll.json']);
                for (const name of readdirSync(study)) {
                    if (retired.has(name) || /^state\.json\.bak-\d+$/u.test(name))
                        rmSync(join(study, name), { recursive: true, force: true });
                }
            }
        });
    }
    /** Save the selected material with its course before contacting the provider. */
    admitInteractive(id, admission, source, lesson, images = []) {
        this.courses.admit(id, admission, source, lesson, images);
    }
    /** The current profile is optional. Unprofiled courses use a workspace-specific identity. */
    courseOwner() {
        const row = this.db.prepare('SELECT learner_id,active_term_id FROM workspace_settings WHERE singleton=1').get();
        return { learnerId: row ? String(row.learner_id) : recordHash(this.workspace).slice(0, 40), termId: row ? String(row.active_term_id) : 'default' };
    }
    interactive(id) {
        return this.courses.interactive(id);
    }
    interactiveCards() { return this.courses.cards(this.courseOwner()); }
    /** All cached classroom evidence for the active learner; sidebar card limits do not discard history. */
    interactiveEvidence() { return this.courses.evidence(this.courseOwner()); }
    saveInteractive(id, column, value, observations) {
        this.courses.save(id, column, value, observations);
    }
    /** Drop cached upload image payloads once a course has reached ready state. */
    clearInteractiveImages(id) {
        this.courses.clearImages(id);
    }
    /** Read or save bounded provider job metadata for the admitted course. */
    job(id, payload) {
        return this.courses.job(id, payload);
    }
    /** Claim the original question capture once for its course. */
    questionCapture(key, payload) {
        return this.courses.questionCapture(key, payload);
    }
    diagnosisJob() {
        return readDiagnosis(this.db, json(this.courseOwner()));
    }
    saveDiagnosis(owner, job) {
        saveDiagnosis(this.db, owner, job);
    }
    close() { this.db.close(); }
    verifyIntegrity() {
        if (this.db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' || this.db.prepare('PRAGMA foreign_key_check').all().length)
            throw new Error('Student database integrity check failed.');
    }
    get initialized() { return true; }
    /** Lightweight change token reflecting both local and cross-connection SQLite commits. */
    changeToken() {
        return `${this.db.prepare('PRAGMA data_version').get()?.data_version}:${this.db.prepare('SELECT total_changes() AS changes').get()?.changes}`;
    }
    /** Toggle SQLite query_only mode so read-only verification and guardrails fail immediately on any write. */
    setQueryOnly(enabled) {
        this.db.exec(enabled ? 'PRAGMA query_only = ON' : 'PRAGMA query_only = OFF');
    }
    read(path) {
        // Both this connection's writes and commits from other connections invalidate projections.
        const version = this.changeToken();
        if (version !== this.readVersion) {
            this.readVersion = version;
            this.readCache.clear();
            this.documents.textbooks.clearReadCache();
        }
        const cached = this.readCache.get(path);
        if (cached)
            return { ...cached };
        const value = this.documents.read(path);
        if (value === undefined)
            return undefined;
        const row = { path, body: json(value), revision: Number(this.db.prepare('SELECT revision FROM record_revisions WHERE path=?').get(path)?.revision ?? 1) };
        this.readCache.set(path, row);
        return { ...row };
    }
    listRevisionPaths(prefix) {
        if (!prefix)
            return this.db.prepare('SELECT path FROM record_revisions ORDER BY path').all().map(row => String(row.path));
        const upper = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
        return this.db.prepare('SELECT path FROM record_revisions WHERE path >= ? AND path < ? ORDER BY path').all(prefix, upper).map(row => String(row.path));
    }
    rows(prefix = '.study/') {
        return this.listRevisionPaths(prefix).flatMap(path => { const value = this.read(path); return value ? [value] : []; });
    }
    commit(changes, snapshot) {
        runImmediateTransaction(this.db, () => {
            if (snapshot && json(this.rows().map(({ path, revision }) => ({ path, revision }))) !== json(snapshot))
                throw new Error('Student records changed during validation. Retry the original operation.');
            const paths = new Set();
            for (const change of changes) {
                if (!formalRecordPath(change.path) || change.path.split('/').some(part => part === '..' || part === '.'))
                    throw new Error('Invalid Student record path.');
                if (Buffer.byteLength(change.body) > 8_388_608 || paths.has(change.path))
                    throw new Error('Duplicate or oversized Student record.');
                paths.add(change.path);
                const current = this.db.prepare('SELECT revision FROM record_revisions WHERE path=?').get(change.path);
                if ((current ? String(current.revision) : null) !== change.expected)
                    throw new Error('Student records changed. Read the current entity before continuing.');
            }
            for (const change of changes) {
                const indexPath = /^\.study\/textbooks\/([^/]+)\/knowledge\.json$/u.exec(change.path);
                const prior = indexPath && this.documents.read(change.path);
                const value = JSON.parse(change.body);
                this.documents.write(change.path, value);
                if (indexPath) {
                    const index = knowledgeIndexSchema.parse(value);
                    const book = bookSchema.parse(this.documents.read(`.study/textbooks/${index.bookId}/book.json`));
                    if (book.subject !== 'other')
                        this.knowledgePoints.registerTextbookIndex(json(this.courseOwner()), book.subject, index);
                }
                if (indexPath && prior) {
                    const before = knowledgeIndexSchema.parse(prior), after = knowledgeIndexSchema.parse(value);
                    if (before.review.candidateSha256 !== after.review.candidateSha256) {
                        this.migrateLinks(before, after, true);
                    }
                }
                this.db.prepare('INSERT INTO record_revisions VALUES(?,1) ON CONFLICT(path) DO UPDATE SET revision=revision+1').run(change.path);
            }
        });
    }
    chapterCoursesByBook() {
        const byBook = new Map();
        for (const row of this.interactiveCards()) {
            const { id, title, selection } = JSON.parse(String(row.admission));
            if (!selection?.bookId || !selection?.target?.lessonId)
                continue;
            const entry = { id, title, chapterId: selection.target.lessonId, state: JSON.parse(String(row.lesson)).status };
            const list = byBook.get(selection.bookId);
            if (list)
                list.push(entry);
            else
                byBook.set(selection.bookId, [entry]);
        }
        return byBook;
    }
    chapterCourses(bookId) {
        return this.chapterCoursesByBook().get(bookId) ?? [];
    }
    files(source) {
        const { remove: _remove, ...uncached } = source;
        return {
            ...uncached,
            writeBatch: async (changes, signal) => { signal.throwIfAborted(); this.commit(changes); },
            stat: async (path, signal) => {
                signal.throwIfAborted();
                if (legacyRecordPath.test(path))
                    return undefined;
                if (!formalRecordPath(path) && !path.startsWith('.study/course-sources/'))
                    return source.stat(path, signal);
                const row = this.read(path);
                return row ? { type: 'file', size: Buffer.byteLength(row.body), targetKey: `${this.path}:${path}`, version: String(row.revision) } : undefined;
            },
            list: async (path, signal) => {
                signal.throwIfAborted();
                if (legacyRecordPath.test(path))
                    return [];
                const entries = new Map();
                if (!formalRecordPath(`${path}/`))
                    for (const entry of await source.list(path, signal)) {
                        if (!legacyRecordPath.test(`${path}/${entry.name}`))
                            entries.set(entry.name, entry.type === 'directory' ? 'directory' : 'file');
                    }
                // Directory enumeration needs names, not every descendant's validated JSON projection.
                const prefix = `${path}/`;
                for (const fullPath of this.listRevisionPaths(prefix)) {
                    const tail = fullPath.slice(prefix.length);
                    entries.set(tail.split('/')[0], tail.includes('/') ? 'directory' : 'file');
                }
                return [...entries].map(([name, type]) => ({ name, type }));
            },
            read: async (path, signal, limit) => {
                signal.throwIfAborted();
                if (legacyRecordPath.test(path))
                    throw new Error('Legacy Student learning records have been retired.');
                if (!formalRecordPath(path) && !path.startsWith('.study/course-sources/'))
                    return source.read(path, signal, limit);
                const row = this.read(path);
                if (!row || Buffer.byteLength(row.body) > limit)
                    throw new Error('Missing or oversized Student record.');
                return Buffer.from(row.body);
            },
            write: async (path, body, intent, signal) => {
                signal.throwIfAborted();
                if (legacyRecordPath.test(path))
                    throw new Error('Use Student Host operations to save records.');
                if (!formalRecordPath(path)) {
                    if (!source.write)
                        throw new Error('Workspace writes are unavailable.');
                    return source.write(path, body, intent, signal);
                }
                this.commit([{ path, body, expected: 'version' in intent ? String(intent.version) : null }]);
                return String(this.read(path).revision);
            },
        };
    }
}
/** Content fingerprints and stable workspace keys share SHA-256. */
export function recordHash(body) { return createHash('sha256').update(body).digest('hex'); }
/** Only entity metadata enters SQLite; textbook bytes remain workspace files. */
export function formalRecordPath(path) {
    return /^\.study\/(?:openmaic-lessons\.json|(?:blocks|requests|activity-context)\/.*|textbooks\/(?:\.review\/ledger\.json|[^/]+\/(?:(?:book|knowledge|processing)\.json|pages\/[^/]+\/page\.json|(?:processing|reviews)\/[a-zA-Z0-9_./-]+\.json)))$/u.test(path);
}
//# sourceMappingURL=store.js.map