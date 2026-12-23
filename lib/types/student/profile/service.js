var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
/** Authorized, read-only evidence aggregation and explicit personal-profile edits. */
import { lessonSource } from "../notebooks/sources.js";
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { SessionId } from '@deepseek-ai/dsh-session';
import { z } from 'zod';
import { profileCommandSchema } from "./schema.js";
import { rewardCommandSchema } from "../rewards/schema.js";
import { courseEvidence } from "../records/courses.js";
import { learningSessions } from "../learning-sessions.js";
import { isStudentTaskSession } from "../task-session.js";
import { practiceContext, weeklyReview } from "./review.js";
import { ACTIVITY_KINDS, learningTopics, evidenceForTopic, mistakeConsolidationStates } from "./derive.js";
import { vocabularyReviewStates } from "../vocabulary/review-state.js";
import { chineseWordReviewStates } from "../chinese-wordbook/review-state.js";
import { deriveWritingPortfolio } from "../tutoring/writing-archive.js";
import { mathNotebookReviewStates } from "../math-notebook/review-state.js";
import { calendarWindows, deriveCadenceView } from "../cadence/derive.js";
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, MATH_ERROR_TAGS } from "../mistakes/schema.js";
import { examEvidence } from "../exams/evidence.js";
import { setTimeout } from 'node:timers/promises';
const querySchema = z.object({
    source: z.enum(['conversation', 'classroom', 'exam', 'workbook', 'practice']).optional(),
    outcome: z.enum(['correct', 'incorrect', 'unknown']).optional(), unassessedOnly: z.boolean().optional(),
    weekly: z.boolean().optional(), offset: z.number().int().nonnegative().max(1000000).optional(), topicId: z.string().max(1000).optional(), courseId: z.string().max(160).optional(), evidenceId: z.string().max(500).optional(), rewardOffset: z.number().int().nonnegative().max(1000000).optional(),
}).strict();
function needsAssessment(row) {
    return row.source === 'conversation' && !!row.selection && row.assessed === false;
}
/** Profile Remote owns evidence aggregation and explicit user edits independently of material actions. */
let StudentProfile = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _read_decorators;
    let _update_decorators;
    let _reward_decorators;
    let _watch_decorators;
    return class StudentProfile extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _read_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _update_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _reward_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _watch_decorators = [Remote({ mode: 'stream', resources: { session: sessionId => sessionId } })];
            __esDecorate(this, null, _read_decorators, { kind: "method", name: "read", static: false, private: false, access: { has: obj => "read" in obj, get: obj => obj.read }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _update_decorators, { kind: "method", name: "update", static: false, private: false, access: { has: obj => "update" in obj, get: obj => obj.update }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reward_decorators, { kind: "method", name: "reward", static: false, private: false, access: { has: obj => "reward" in obj, get: obj => obj.reward }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _watch_decorators, { kind: "method", name: "watch", static: false, private: false, access: { has: obj => "watch" in obj, get: obj => obj.watch }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        config = __runInitializers(this, _instanceExtraInitializers);
        static inject = ['typert', 'agents', 'sessions', 'sessionQuery', 'remoteAccess', 'studentRecords', 'studentRecent', 'student'];
        sessionEventTicks = new Map();
        constructor(ctx, config) {
            super(ctx, 'studentProfile');
            this.config = config;
            ctx.on('session/event', (session, event) => {
                const cwd = session?.header?.cwd;
                if (!cwd || session.header.parentSession || session.header.origin === 'subagent' || isStudentTaskSession(session.header.id))
                    return;
                const kind = typeof event?.type === 'string' ? event.type : '';
                if (kind.includes('delta'))
                    return;
                this.sessionEventTicks.set(cwd, (this.sessionEventTicks.get(cwd) ?? 0) + 1);
            });
        }
        async agent(sessionId, signal) {
            signal.throwIfAborted();
            if (isStudentTaskSession(sessionId))
                throw new Error('请选择学习主会话');
            if (!this.ctx.agents.get(sessionId)) {
                const header = this.ctx.sessions.get(sessionId)?.header ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header;
                if (!header?.cwd || header.parentSession || header.origin === 'subagent')
                    throw new Error('请选择学习主会话');
                await this.ctx.typert.lookups.get('agent')?.resolve(sessionId);
            }
            const agent = this.ctx.agents.get(sessionId);
            if (!agent?.session.header.cwd || agent.session.header.parentSession || agent.session.header.origin === 'subagent' || isStudentTaskSession(sessionId))
                throw new Error('请选择学习主会话');
            return agent;
        }
        async evidence(sessionId, signal) {
            const agent = await this.agent(sessionId, signal);
            const store = this.ctx.studentRecords.current(agent.session.header.cwd), owner = store.courseOwner(), ownerKey = JSON.stringify(owner);
            const rows = [];
            const activities = [];
            let partial = false;
            const sessions = await learningSessions(this.ctx, agent.session.header.cwd, signal);
            for (const { header } of sessions) {
                signal.throwIfAborted();
                let observation;
                try {
                    observation = await this.ctx.sessionQuery.observeSession(header.id, { signal });
                    const { attempts, recent } = this.ctx.studentRecent.evidenceFromEvents(observation.events);
                    const assessments = attempts.length ? store.learningProfile.assessmentsForSession(ownerKey, header.id) : undefined;
                    for (const row of recent) {
                        if (!row.title.trim())
                            continue;
                        if (row.material && JSON.stringify(row.material.owner) !== ownerKey)
                            continue;
                        activities.push({
                            id: header.id + '/' + row.id,
                            sessionId: header.id,
                            at: row.at,
                            title: row.title,
                            hasAttempt: !!row.attempt,
                            ...(row.attempt && row.material ? { assessed: !!assessments?.has(row.id) } : {}),
                            ...(row.material ? { selection: row.material.selection } : {}),
                        });
                    }
                    for (const row of attempts) {
                        if (row.material && JSON.stringify(row.material.owner) !== ownerKey)
                            continue;
                        const assessment = assessments?.get(row.id);
                        const targetId = assessment?.targetId ?? row.targetId;
                        rows.push({ at: row.at, title: row.title, question: row.question, answer: row.answer, recording: row.recording, id: header.id + '/' + row.id, sessionId: header.id, source: 'conversation',
                            outcome: assessment?.outcome ?? 'unknown', hint: assessment?.hint ?? 'unknown', feedback: assessment?.reason ?? row.feedback,
                            ...(row.material ? { assessed: !!assessment } : {}),
                            ...(targetId ? { targetId } : {}),
                            ...(row.material ? { selection: row.material.selection } : {}), ...(assessment?.conceptId ? { conceptId: assessment.conceptId } : {}) });
                    }
                }
                catch (error) {
                    signal.throwIfAborted();
                    partial = true;
                    this.ctx.logger.warn('Learning profile session read failed: %s', error);
                }
                finally {
                    observation?.[Symbol.dispose]();
                }
            }
            for (const { request, answers } of courseEvidence(store)) {
                const id = request.sessionId;
                if (!this.ctx.remoteAccess.allows({ kind: 'session', id }))
                    continue;
                for (const answer of answers) {
                    rows.push({ id: 'course/' + request.id + '/' + answer.id, at: answer.at ?? null, sessionId: id,
                        title: request.title, question: answer.question, answer: Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer,
                        feedback: answer.feedback, recording: false, source: 'classroom', courseId: request.id, grade: answer.grade, assessed: true,
                        outcome: answer.correct === true ? 'correct' : answer.correct === false ? 'incorrect' : 'unknown', hint: 'unknown',
                        ...('lessonId' in request.selection.target ? { selection: { kind: 'passage', bookId: request.selection.bookId, lessonId: request.selection.target.lessonId, indexSha256: request.selection.indexSha256 } } : { courseMaterial: { bookId: request.selection.bookId, unit: request.selection.target.unit } }) });
                }
            }
            rows.push(...examEvidence(store.exams, ownerKey).map(item => ({ ...item, assessed: true })));
            rows.push(...store.workbooks.evidence(ownerKey));
            rows.push(...store.practice.evidence(ownerKey));
            activities.push(...store.practice.recentActivities(ownerKey));
            const visible = rows.filter(row => this.ctx.remoteAccess.allows({ kind: 'session', id: row.sessionId })).sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || a.id.localeCompare(b.id));
            const seenActivity = new Set();
            const recentActivities = activities
                .filter(item => this.ctx.remoteAccess.allows({ kind: 'session', id: item.sessionId }))
                .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
                .filter(item => {
                const key = `${item.sessionId}|${item.title}`;
                if (seenActivity.has(key))
                    return false;
                seenActivity.add(key);
                return true;
            })
                .slice(0, 6);
            return { store, ownerKey, visible, recentActivities, partial, agent };
        }
        /** Read evidence from individually authorized sessions, without running a model or fetching external grades.
         * @param sessionId - Main session owning the workspace.
         * @param query - Evidence page and optional topic.
         * @param signal - Cancels all session and catalog reads.
         * @returns Profile, recomputed topic states and one page of original evidence.
         */
        async read(sessionId, query, signal) {
            const input = querySchema.parse(query), { store, ownerKey, visible, recentActivities, partial } = await this.evidence(sessionId, signal);
            const catalog = await this.ctx.student.knowledge(sessionId, { kind: 'catalog' }, signal);
            signal.throwIfAborted();
            const authorized = visible.filter(row => this.ctx.remoteAccess.allows({ kind: 'session', id: row.sessionId }));
            if (catalog.kind === 'catalog')
                for (const row of authorized.filter(item => item.exam)) {
                    const source = row.exam;
                    const bookId = source.bookId;
                    const currentBook = catalog.books.find(item => item.book.id === bookId);
                    const concept = currentBook?.index?.concepts.find(item => item.id === source.conceptId && item.name === source.conceptTitle);
                    const lesson = currentBook?.index?.lessons.find(item => item.id === source.lessonId && !item.supplemental);
                    const conceptSource = concept?.sources.find(ref => ref.lessonId === source.lessonId && (!source.pageId || ref.pageId === source.pageId));
                    const page = currentBook?.pages.find(item => item.id === conceptSource?.pageId);
                    const current = !!currentBook?.index && currentBook.indexState === 'current' && currentBook.index.review.candidateSha256 === source.indexSha256 && !!concept && !!lesson && !!conceptSource && !!page?.hasContent && page.status === 'confirmed' && (!source.contentSha256 || page.contentSha256 === source.contentSha256);
                    row.conceptId = source.conceptId;
                    row.title = source.conceptTitle;
                    if (!current)
                        delete row.selection;
                    else
                        row.selection = { kind: 'passage', bookId: bookId, lessonId: source.lessonId, indexSha256: source.indexSha256, practice: { conceptId: source.conceptId } };
                }
            const books = catalog.kind === 'catalog' ? catalog.books : [];
            const topics = learningTopics(books, authorized, Date.now());
            const batches = store.mistakes.batches();
            const questions = store.mistakes.questionsWithRevision();
            const revisions = new Map(questions.map(({ question, revision }) => [question.id, revision]));
            // Changed or removed questions, recordings and notebook entries cannot remain actionable recommendations.
            for (const topic of topics) {
                const sel = topic.selection;
                if (!sel)
                    continue;
                if (sel.kind === 'mistake') {
                    if (revisions.get(sel.mistakeId) !== sel.revision)
                        topic.selection = null;
                }
                else if (sel.kind === 'mistakes') {
                    if (sel.questions.some(item => revisions.get(item.mistakeId) !== item.revision))
                        topic.selection = null;
                }
                else if (sel.kind === 'audio') {
                    const audio = store.audio.list(sel.bookId).find(item => item.id === sel.audioId && item.sha256 === sel.sha256);
                    if (!audio)
                        topic.selection = null;
                }
                else if ('entryIds' in sel) {
                    const notebook = sel.kind === 'vocabulary' ? store.vocabulary : sel.kind === 'chinese-wordbook' ? store.chineseWordbook : store.mathNotebook;
                    const current = notebook.byIds(ownerKey, sel.entryIds);
                    const subject = sel.kind === 'vocabulary' ? 'english' : sel.kind === 'chinese-wordbook' ? 'chinese' : 'math';
                    const entryIds = sel.entryIds.filter(id => current.some(entry => entry.id === id && lessonSource(books, subject, entry.sources, sel)));
                    topic.selection = entryIds.length ? { ...sel, entryIds } : null;
                }
            }
            const selected = input.topicId ? topics.find(topic => topic.id === input.topicId) : undefined;
            const scoped = input.evidenceId ? authorized.filter(row => row.id === input.evidenceId) : input.courseId ? authorized.filter(row => row.courseId === input.courseId) : input.topicId ? selected ? evidenceForTopic(selected, authorized) : [] : authorized;
            const evidence = scoped.filter(row => (!input.source || input.source === row.source) && (!input.unassessedOnly || needsAssessment(row)) && (!input.outcome || row.outcome === input.outcome && !needsAssessment(row)));
            const offset = input.offset ?? 0;
            const englishBooks = new Set(catalog.kind === 'catalog' ? catalog.books.filter(book => book.book.subject === 'english').map(book => book.book.id) : []);
            const chineseBooks = new Set(catalog.kind === 'catalog' ? catalog.books.filter(book => book.book.subject === 'chinese').map(book => book.book.id) : []);
            const mathBooks = new Set(catalog.kind === 'catalog' ? catalog.books.filter(book => book.book.subject === 'math').map(book => book.book.id) : []);
            const listening = authorized.filter(row => (row.selection?.kind === 'audio' || row.selection?.kind === 'recitation') && englishBooks.has(row.selection.bookId));
            const englishPractice = authorized.filter(row => (row.exam && englishBooks.has(row.exam.bookId))
                || (row.selection && 'bookId' in row.selection && englishBooks.has(row.selection.bookId))
                || (row.courseMaterial && englishBooks.has(row.courseMaterial.bookId)));
            const englishRoleplay = authorized.filter(row => row.selection?.kind === 'roleplay' && englishBooks.has(row.selection.bookId));
            const englishVocabPractice = authorized.filter(row => row.selection?.kind === 'vocabulary' && englishBooks.has(row.selection.bookId));
            const englishBatches = new Set(batches.filter(batch => batch.subject === 'english').map(batch => batch.id));
            const englishTagSet = new Set(ENGLISH_ERROR_TAGS);
            const englishMistakeTags = {};
            for (const { question } of questions) {
                if (!question.confirmed || !englishBatches.has(question.batchId))
                    continue;
                for (const tag of question.errorTags) {
                    if (!englishTagSet.has(tag))
                        continue;
                    const key = tag;
                    englishMistakeTags[key] = (englishMistakeTags[key] ?? 0) + 1;
                }
            }
            const englishWritingPortfolio = deriveWritingPortfolio(authorized, englishBooks);
            const vocabularyEntries = store.vocabulary.list(ownerKey);
            const vocabularyStates = Object.fromEntries(Object.entries(vocabularyReviewStates(vocabularyEntries, authorized, Date.now())).filter(([, state]) => state !== 'unknown'));
            const english = {
                vocabularyStates,
                listeningAttempts: listening.length,
                listeningLessons: new Set(listening.flatMap(row => row.selection && 'lessonId' in row.selection ? [row.selection.lessonId] : [])).size,
                vocabulary: vocabularyEntries.length,
                practiceAttempts: englishPractice.length,
                practiceLessons: new Set(englishPractice.flatMap(row => row.exam ? [row.exam.lessonId] : row.selection && 'lessonId' in row.selection ? [row.selection.lessonId] : [])).size,
                roleplayAttempts: englishRoleplay.length,
                vocabularyAttempts: englishVocabPractice.length,
                mistakeTags: englishMistakeTags,
                ...(englishWritingPortfolio.length ? { writingPortfolio: englishWritingPortfolio } : {}),
            };
            const chineseReading = authorized.filter(row => (row.selection?.kind === 'recitation' || row.selection?.kind === 'audio') && chineseBooks.has(row.selection.bookId));
            const chineseEntries = store.chineseWordbook.list(ownerKey);
            const wordbookByCategory = { 'char-read': 0, 'char-write': 0, word: 0, polyphone: 0, sentence: 0 };
            for (const entry of chineseEntries)
                wordbookByCategory[entry.category] += 1;
            const wordbookStates = Object.fromEntries(Object.entries(chineseWordReviewStates(chineseEntries, authorized, Date.now())).filter(([, state]) => state !== 'unknown'));
            const chineseBatches = new Set(batches.filter(batch => batch.subject === 'chinese').map(batch => batch.id));
            const chineseTagSet = new Set(CHINESE_ERROR_TAGS);
            const mistakeTags = {};
            for (const { question } of questions) {
                if (!question.confirmed || !chineseBatches.has(question.batchId))
                    continue;
                for (const tag of question.errorTags) {
                    if (!chineseTagSet.has(tag))
                        continue;
                    const key = tag;
                    mistakeTags[key] = (mistakeTags[key] ?? 0) + 1;
                }
            }
            const writingPortfolio = deriveWritingPortfolio(authorized, chineseBooks);
            const chinese = {
                readingAttempts: chineseReading.length,
                readingLessons: new Set(chineseReading.flatMap(row => row.selection && 'lessonId' in row.selection ? [row.selection.lessonId] : [])).size,
                wordbook: chineseEntries.length,
                wordbookByCategory,
                wordbookStates,
                mistakeTags,
                ...(writingPortfolio.length ? { writingPortfolio } : {}),
            };
            const mathPractice = authorized.filter(row => (row.exam && mathBooks.has(row.exam.bookId))
                || (row.selection && 'bookId' in row.selection && mathBooks.has(row.selection.bookId))
                || (row.courseMaterial && mathBooks.has(row.courseMaterial.bookId)));
            const mathEntries = store.mathNotebook.list(ownerKey);
            const notebookByCategory = { formula: 0, unit: 0, method: 0, pitfall: 0 };
            for (const entry of mathEntries)
                notebookByCategory[entry.category] += 1;
            const notebookStates = Object.fromEntries(Object.entries(mathNotebookReviewStates(mathEntries, authorized, Date.now())).filter(([, state]) => state !== 'unknown'));
            const mathBatches = new Set(batches.filter(batch => batch.subject === 'math').map(batch => batch.id));
            const mathTagSet = new Set(MATH_ERROR_TAGS);
            const mathMistakeTags = {};
            for (const { question } of questions) {
                if (!question.confirmed || !mathBatches.has(question.batchId))
                    continue;
                for (const tag of question.errorTags) {
                    if (!mathTagSet.has(tag))
                        continue;
                    const key = tag;
                    mathMistakeTags[key] = (mathMistakeTags[key] ?? 0) + 1;
                }
            }
            const math = {
                practiceAttempts: mathPractice.length,
                practiceLessons: new Set(mathPractice.flatMap(row => row.exam ? [row.exam.lessonId] : row.selection && 'lessonId' in row.selection ? [row.selection.lessonId] : [])).size,
                notebook: mathEntries.length,
                notebookByCategory,
                notebookStates,
                mistakeTags: mathMistakeTags,
            };
            const now = Date.now();
            const pendingExams = store.exams.pendingSummaries(ownerKey)
                .map(item => ({ ...item, sourceSessionId: SessionId(item.sourceSessionId) }))
                .filter(item => this.ctx.remoteAccess.allows({ kind: 'session', id: item.sourceSessionId }));
            const examSummary = {
                inProgress: pendingExams.filter(item => item.state === 'in-progress').slice(0, 5),
                awaitingReview: pendingExams.filter(item => item.state !== 'in-progress').slice(0, 5),
            };
            const mistakeStates = Object.fromEntries(Object.entries(mistakeConsolidationStates(questions.filter(item => item.question.confirmed), authorized, now)).filter(([, state]) => state !== 'unknown'));
            const pendingAudio = [];
            let pendingTextbookPages = 0;
            for (const book of books) {
                if (book.book.enabled === false)
                    continue;
                pendingTextbookPages += book.pages.filter(page => page.status !== 'confirmed').length;
                if (book.indexState !== 'current' || !book.index)
                    continue;
                for (const recording of book.audio ?? []) {
                    const transcriptState = book.transcripts?.[recording.id]?.state ?? 'none';
                    if (transcriptState === 'reviewed')
                        continue;
                    const lesson = book.index.lessons.find(item => item.id === recording.lessonId);
                    if (!lesson)
                        continue;
                    pendingAudio.push({
                        bookId: book.book.id,
                        bookTitle: book.book.title,
                        lessonId: lesson.id,
                        lessonTitle: lesson.title,
                        audioId: recording.id,
                        title: recording.title,
                        state: transcriptState,
                    });
                }
            }
            const unassessedCount = authorized.filter(needsAssessment).length;
            const sessionSummary = { total: 0, independent: 0, assisted: 0, incorrect: 0, pending: 0 };
            for (const row of authorized) {
                if (row.sessionId !== sessionId)
                    continue;
                sessionSummary.total++;
                if (row.outcome === 'incorrect')
                    sessionSummary.incorrect++;
                else if (row.outcome === 'unknown' || row.hint === 'unknown')
                    sessionSummary.pending++;
                else
                    sessionSummary[row.hint]++;
            }
            const parentOverview = {
                awaitingExams: pendingExams.filter(item => item.state !== 'in-progress').length,
                openMistakeBatches: batches.filter(batch => !batch.closed).length,
                unconfirmedMistakes: questions.filter(({ question }) => !question.confirmed).length,
                pendingTextbookPages,
                pendingAudioTranscripts: pendingAudio.length,
                unassessedAttempts: unassessedCount,
                pendingAudio: pendingAudio.slice(0, 20),
            };
            const cadenceWindows = calendarWindows(now);
            const wbSnap = store.workbooks.snapshot(ownerKey);
            const countDueEntries = (entries, states) => {
                let due = 0;
                for (const entry of entries) {
                    const st = states[entry.id] ?? 'unknown';
                    if (st === 'weak' || st === 'assisted' || st === 'review' || st === 'uncertain' || st === 'unknown')
                        due += 1;
                }
                return due;
            };
            const notebookDue = {
                english: countDueEntries(vocabularyEntries, vocabularyStates),
                chinese: countDueEntries(chineseEntries, wordbookStates),
                math: countDueEntries(mathEntries, notebookStates),
            };
            const cadence = deriveCadenceView({
                now,
                books,
                topics,
                evidence: authorized,
                checkIns: {
                    daily: store.cadence.readCheckIn(ownerKey, 'daily', cadenceWindows.daily.windowKey, now),
                    weekly: store.cadence.readCheckIn(ownerKey, 'weekly', cadenceWindows.weekly.windowKey, now),
                    monthly: store.cadence.readCheckIn(ownerKey, 'monthly', cadenceWindows.monthly.windowKey, now),
                },
                mistakes: questions,
                batches,
                mistakeStates,
                workbooks: wbSnap.books,
                workbookPages: wbSnap.pages,
                notebookDue,
                englishTouches: store.cadence.listEnglishTouches(ownerKey),
                readings: store.cadence.listReadings(ownerKey),
                shelfBooks: store.reading.listBooks(ownerKey),
                libraryPassages: store.reading.listPassageMeta(ownerKey),
            });
            const value = {
                ...(input.weekly ? { weekly: weeklyReview(topics, authorized, now) } : {}),
                profile: store.learningProfile.read(ownerKey),
                topics,
                evidence: evidence.slice(offset, offset + 30),
                total: evidence.length,
                offset,
                partial,
                rewards: store.learningRewards.view(ownerKey, authorized, id => this.ctx.remoteAccess.allows({ kind: 'session', id }), now, input.rewardOffset),
                english,
                chinese,
                math,
                recentActivities: recentActivities.filter(item => this.ctx.remoteAccess.allows({ kind: 'session', id: item.sessionId })),
                examSummary,
                mistakeStates,
                parentOverview,
                unassessedCount,
                allEvidenceTotal: authorized.length,
                sessionSummary,
                cadence,
            };
            if (Buffer.byteLength(JSON.stringify(value)) > this.config.maxWireBytes)
                throw new Error('档案内容较多，请缩小学习材料范围');
            return value;
        }
        /** Read bounded context for an exact practice source, checking each historical session.
         * @param sessionId - Authorized learning session.
         * @param selection - Verified source revision and optional concept.
         * @param signal - Cancels historical reads.
         * @returns Historical data and diagnostic guidance; never writes a judgment.
         */
        async practiceContext(sessionId, selection, signal) {
            const { visible, partial } = await this.evidence(sessionId, signal);
            const concept = selection.kind === 'passage' ? selection.practice?.conceptId : undefined;
            const matches = visible.filter(row => {
                if (!this.ctx.remoteAccess.allows({ kind: 'session', id: row.sessionId }) || row.conceptId !== concept)
                    return false;
                const source = row.selection;
                if (!source)
                    return false;
                if (selection.kind === 'mistake') {
                    if (source.kind === 'mistake')
                        return source.mistakeId === selection.mistakeId && source.revision === selection.revision;
                    if (source.kind === 'mistakes')
                        return row.targetId === selection.mistakeId && source.questions.some(item => item.mistakeId === selection.mistakeId && item.revision === selection.revision);
                    return false;
                }
                if (selection.kind === 'mistakes') {
                    if (source.kind === 'mistake')
                        return selection.questions.some(item => item.mistakeId === source.mistakeId && item.revision === source.revision);
                    if (source.kind === 'mistakes')
                        return source.group.bookId === selection.group.bookId && source.group.lessonId === selection.group.lessonId && source.group.conceptId === selection.group.conceptId && source.questions.some(old => (!row.targetId || row.targetId === old.mistakeId) && selection.questions.some(item => item.mistakeId === old.mistakeId && item.revision === old.revision));
                    return false;
                }
                if (selection.kind === 'passage') {
                    return 'bookId' in source && (!!concept || !ACTIVITY_KINDS[source.kind]) && source.bookId === selection.bookId && source.lessonId === selection.lessonId && source.indexSha256 === selection.indexSha256;
                }
                return false;
            });
            signal.throwIfAborted();
            return practiceContext(matches, partial, Date.now());
        }
        /** Save explicit user edits; stale versions leave the existing profile unchanged.
         * @param sessionId - Authorized workspace session.
         * @param command - Profile fields or an idempotent observation.
         * @param signal - Cancels before committing.
         * @returns The committed profile revision.
         */
        async update(sessionId, command, signal) {
            const input = profileCommandSchema.parse(command), agent = await this.agent(sessionId, signal);
            return this.ctx.studentRecords.run(agent.session.header.cwd, async () => {
                signal.throwIfAborted();
                const store = this.ctx.studentRecords.ensure({ agent, signal });
                return store.learningProfile.command(JSON.stringify(store.courseOwner()), input);
            });
        }
        /** Update the adventure using host-read evidence; retries cannot award the same question twice.
         * @param sessionId - Authorized learning workspace.
         * @param command - Theme, evidence receipt or revision-checked family agreement.
         * @param signal - Cancels reads and prevents a commit after cancellation.
         * @returns Current rewards and the original receipt for an idempotent retry.
         */
        async reward(sessionId, command, signal) {
            const input = rewardCommandSchema.parse(command), agent = await this.agent(sessionId, signal);
            const { store, ownerKey, visible } = await this.evidence(sessionId, signal);
            return this.ctx.studentRecords.run(agent.session.header.cwd, async () => {
                signal.throwIfAborted();
                this.ctx.studentRecords.ensure({ agent, signal });
                const allows = (id) => this.ctx.remoteAccess.allows({ kind: 'session', id });
                const result = store.learningRewards.command(ownerKey, input, visible.filter(row => allows(row.sessionId)), allows, Date.now());
                return { ...result, rewards: store.learningRewards.view(ownerKey, visible, allows, Date.now()) };
            });
        }
        async watchFingerprint(sessionId, signal) {
            const agent = await this.agent(sessionId, signal);
            const cwd = agent.session.header.cwd;
            const store = this.ctx.studentRecords.current(cwd);
            const sessions = (await learningSessions(this.ctx, cwd, signal))
                .map(item => `${item.header.id}:${item.live ? 1 : 0}:${item.persisted ? 1 : 0}`)
                .sort()
                .join(',');
            return `${this.sessionEventTicks.get(cwd) ?? 0}|${store.changeToken()}|${sessions}`;
        }
        /** Follow profile evidence while the resource is visible; no external learning actions occur.
         * @param sessionId - Authorized workspace session.
         * @param query - Evidence selection.
         * @param signal - Ends the owned read loop.
         * @returns Changed snapshots and recoverable failures.
         */
        async *watch(sessionId, query, signal) {
            let prior = '';
            let lastFingerprint = '';
            let idleTicks = 0;
            while (!signal.aborted) {
                try {
                    const fingerprint = await this.watchFingerprint(sessionId, signal);
                    // Skip full session-event replay when neither SQLite nor session headers changed, with a periodic 10-tick safety refresh.
                    if (prior && fingerprint === lastFingerprint && idleTicks < 10) {
                        idleTicks += 1;
                    }
                    else {
                        idleTicks = 0;
                        const value = await this.read(sessionId, query, signal), current = JSON.stringify(value);
                        lastFingerprint = fingerprint;
                        if (current !== prior) {
                            yield { value };
                            prior = current;
                        }
                    }
                }
                catch (error) {
                    if (signal.aborted)
                        return;
                    prior = '';
                    lastFingerprint = '';
                    idleTicks = 0;
                    yield { error: error instanceof Error ? error.message : '学习档案暂时无法读取' };
                }
                try {
                    await setTimeout(this.config.refreshIntervalMs, undefined, { signal });
                }
                catch (error) {
                    if (signal.aborted)
                        return;
                    throw error;
                }
            }
        }
    };
})();
export { StudentProfile };
//# sourceMappingURL=service.js.map