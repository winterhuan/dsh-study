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
import { speechConfig } from "./knowledge/speech-config.js";
import { readingText } from "./tutoring/reading.js";
import { transcribe } from "./knowledge/transcribe.js";
import { assist } from "./tutoring/assist.js";
import { linkCandidates, parseSuggestions } from "./mistakes/suggestions.js";
import { knowledgeLinks } from "./knowledge/links.js";
import { mistakeSchema, mistakeLinkKey } from "./mistakes/schema.js";
import { tutoringAnswerSchema, tutoringAnswerContent, listeningSource } from "./tutoring/answer.js";
import { tutoringSelectionSchema } from "./tutoring/schema.js";
import { tutoringMaterial } from "./tutoring/material.js";
import { isStudentTaskSession } from "./task-session.js";
import { transcriptCommandSchema } from "./knowledge/transcript.js";
import { lessonSchema, interactiveLessonsView } from "./openmaic.js";
import { admitCourse, courseOperation } from "./records/courses.js";
import { canonical } from "./learning/shared.js";
import { panelIntentSchema, panelDisplay } from "./panel-intent.js";
import { readKnowledge, selectedGenerationScope } from "./knowledge/read.js";
import { audioUploadSchema } from "./knowledge/audio-schema.js";
import { selectedKnowledgeLesson } from "./knowledge/read.js";
/** Student Remote methods retain native Session authorization and shared official-file ownership. */
import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import z from '@deepseek-ai/schemastery';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { z as jsonSchema } from 'zod';
import { Remote, RemoteError, TypertRemoteService, principalOf } from '@deepseek-ai/dsh-typert-protocol';
import { termSettingsSchema } from "./files/schema.js";
import { applicationStudyFiles } from "./files/application.js";
/** Host owner for the generated student Remote namespace. */
let StudentRemote = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _knowledge_decorators;
    let _textbooks_decorators;
    let _textbookPair_decorators;
    let _textbookDevices_decorators;
    let _textbookUpload_decorators;
    let _textbookAudioUpload_decorators;
    let _textbookAudioRemove_decorators;
    let _textbookImage_decorators;
    let _mistakes_decorators;
    let _mistakePair_decorators;
    let _mistakeImage_decorators;
    let _mistakePreview_decorators;
    let _submitIntent_decorators;
    let _startTutoring_decorators;
    let _checkReading_decorators;
    let _answerTutoring_decorators;
    let _query_decorators;
    let _watch_decorators;
    let _course_decorators;
    let _learningTranscript_decorators;
    let _tutoringReceipt_decorators;
    let _recentLearning_decorators;
    let _suggestMistakeLinks_decorators;
    return class StudentRemote extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _knowledge_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbooks_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookPair_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookDevices_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookUpload_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookAudioUpload_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookAudioRemove_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookImage_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakes_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakePair_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakeImage_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakePreview_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _submitIntent_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _startTutoring_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _checkReading_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _answerTutoring_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _query_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _watch_decorators = [Remote({ mode: 'stream', resources: { session: sessionId => sessionId } })];
            _course_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _learningTranscript_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _tutoringReceipt_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _recentLearning_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _suggestMistakeLinks_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            __esDecorate(this, null, _knowledge_decorators, { kind: "method", name: "knowledge", static: false, private: false, access: { has: obj => "knowledge" in obj, get: obj => obj.knowledge }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbooks_decorators, { kind: "method", name: "textbooks", static: false, private: false, access: { has: obj => "textbooks" in obj, get: obj => obj.textbooks }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookPair_decorators, { kind: "method", name: "textbookPair", static: false, private: false, access: { has: obj => "textbookPair" in obj, get: obj => obj.textbookPair }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookDevices_decorators, { kind: "method", name: "textbookDevices", static: false, private: false, access: { has: obj => "textbookDevices" in obj, get: obj => obj.textbookDevices }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookUpload_decorators, { kind: "method", name: "textbookUpload", static: false, private: false, access: { has: obj => "textbookUpload" in obj, get: obj => obj.textbookUpload }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookAudioUpload_decorators, { kind: "method", name: "textbookAudioUpload", static: false, private: false, access: { has: obj => "textbookAudioUpload" in obj, get: obj => obj.textbookAudioUpload }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookAudioRemove_decorators, { kind: "method", name: "textbookAudioRemove", static: false, private: false, access: { has: obj => "textbookAudioRemove" in obj, get: obj => obj.textbookAudioRemove }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookImage_decorators, { kind: "method", name: "textbookImage", static: false, private: false, access: { has: obj => "textbookImage" in obj, get: obj => obj.textbookImage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakes_decorators, { kind: "method", name: "mistakes", static: false, private: false, access: { has: obj => "mistakes" in obj, get: obj => obj.mistakes }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakePair_decorators, { kind: "method", name: "mistakePair", static: false, private: false, access: { has: obj => "mistakePair" in obj, get: obj => obj.mistakePair }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakeImage_decorators, { kind: "method", name: "mistakeImage", static: false, private: false, access: { has: obj => "mistakeImage" in obj, get: obj => obj.mistakeImage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakePreview_decorators, { kind: "method", name: "mistakePreview", static: false, private: false, access: { has: obj => "mistakePreview" in obj, get: obj => obj.mistakePreview }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _submitIntent_decorators, { kind: "method", name: "submitIntent", static: false, private: false, access: { has: obj => "submitIntent" in obj, get: obj => obj.submitIntent }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _startTutoring_decorators, { kind: "method", name: "startTutoring", static: false, private: false, access: { has: obj => "startTutoring" in obj, get: obj => obj.startTutoring }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _checkReading_decorators, { kind: "method", name: "checkReading", static: false, private: false, access: { has: obj => "checkReading" in obj, get: obj => obj.checkReading }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _answerTutoring_decorators, { kind: "method", name: "answerTutoring", static: false, private: false, access: { has: obj => "answerTutoring" in obj, get: obj => obj.answerTutoring }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _query_decorators, { kind: "method", name: "query", static: false, private: false, access: { has: obj => "query" in obj, get: obj => obj.query }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _watch_decorators, { kind: "method", name: "watch", static: false, private: false, access: { has: obj => "watch" in obj, get: obj => obj.watch }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _course_decorators, { kind: "method", name: "course", static: false, private: false, access: { has: obj => "course" in obj, get: obj => obj.course }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _learningTranscript_decorators, { kind: "method", name: "learningTranscript", static: false, private: false, access: { has: obj => "learningTranscript" in obj, get: obj => obj.learningTranscript }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _tutoringReceipt_decorators, { kind: "method", name: "tutoringReceipt", static: false, private: false, access: { has: obj => "tutoringReceipt" in obj, get: obj => obj.tutoringReceipt }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _recentLearning_decorators, { kind: "method", name: "recentLearning", static: false, private: false, access: { has: obj => "recentLearning" in obj, get: obj => obj.recentLearning }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _suggestMistakeLinks_decorators, { kind: "method", name: "suggestMistakeLinks", static: false, private: false, access: { has: obj => "suggestMistakeLinks" in obj, get: obj => obj.suggestMistakeLinks }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        config = __runInitializers(this, _instanceExtraInitializers);
        panelIntents = new WeakMap();
        assistance = new Map();
        shutdown = new AbortController();
        jobs = new Set();
        static inject = ['typert', 'sessionQuery', 'agents', 'remoteAccess', 'studentTextbooks', 'studentMistakes', 'sessions', 'fs', 'studentRecent', 'studentRecords', 'sessionTitle', 'credentials', 'attachments'];
        static Config = z.object({ refreshIntervalMs: z.number().step(1).min(1).max(2_147_483_647).default(3000), maxWireBytes: z.number().step(1).min(1024).default(1_048_576), speech: speechConfig.default({}), assistanceTimeoutMs: z.number().step(1).min(1000).max(600000).default(120000) });
        /**
         * @param ctx - Host services containing authorized native Agent lookups.
         * @param config - validated refresh interval and complete wire-response limit.
         */
        constructor(ctx, config) {
            super(ctx, 'student');
            this.config = config;
            ctx.effect(() => async () => { this.shutdown.abort(); await Promise.allSettled([...this.jobs]); }, 'student: material assistance');
        }
        /** Read a library in an authorized main Session's workspace, including a cold Session.
         * @param sessionId - Native Session whose header owns the workspace.
         * @param request - Catalog or exact page/image identity.
         * @param signal - Cancels bounded filesystem reads.
         * @returns Navigation metadata or one source, without tutor activation.
         */
        async knowledge(sessionId, request, signal) {
            signal.throwIfAborted();
            const live = this.ctx.sessions.get(sessionId)?.header;
            const header = live ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header;
            if (!header?.cwd || header.parentSession || header.origin === 'subagent')
                throw new RemoteError('student/main-session-required', '请选择一个学习工作区', {});
            const fs = this.ctx.fs, cwd = header.cwd;
            const root = await fs.resolve(cwd, { signal });
            const target = async (path, signal) => {
                const resolved = await fs.resolve(path, { cwd, signal });
                if (!fs.contains(root, resolved))
                    throw new RemoteError('gateway/bad-request', '课本文件必须位于所选工作区', {});
                return resolved;
            };
            const files = {
                async stat(path, signal) { const resolved = await target(path, signal); const info = await fs.stat(resolved, signal); return info ? { ...info, targetKey: resolved.targetKey } : undefined; },
                async list(path, signal) { const resolved = await target(path, signal); return await fs.stat(resolved, signal) ? (await fs.listDir(resolved, signal)).map(({ name, type }) => ({ name, type })) : []; },
                async read(path, signal, limit) { return fs.readBytes(await target(path, signal), signal, limit); },
            };
            const records = this.ctx.get('studentRecords')?.current(cwd);
            if (request.kind === 'audio') {
                const recording = records?.audio.list(request.bookId).find(item => item.id === request.audioId && item.sha256 === request.sha256);
                if (!records || !recording)
                    throw new RemoteError('gateway/bad-request', '音频已移除，请刷新知识库', {});
                return { kind: 'audio', data: records.audio.bytes(recording).toString('base64'), mediaType: recording.mediaType };
            }
            const value = await readKnowledge(cwd, records?.files(files) ?? files, request, signal);
            if (value.kind === 'catalog')
                for (const book of value.books) {
                    book.courses = records?.chapterCourses(book.book.id) ?? [];
                    book.audio = records?.audio.list(book.book.id) ?? [];
                }
            return value.kind === 'image' ? value : this.wire(value);
        }
        /** Apply a textbook command within the authorized main Session's workspace.
         * @param sessionId - Authorized main Session.
         * @param request - Validated library operation and observed revisions.
         * @param signal - Cancellation while resolving the Session.
         * @returns Persisted library state after the operation.
         */
        async textbooks(sessionId, request, signal) {
            return this.ctx.studentTextbooks.command(await this.textbookAgent(sessionId, signal), request);
        }
        /** Issue a one-time phone pairing grant; this never reveals the DSH management credential.
         * @param sessionId - Authorized main Session.
         * @param signal - Cancellation while resolving the Session.
         * @returns Expiring grant with the HTTPS address and certificate pin.
         */
        async textbookPair(sessionId, signal) {
            return this.ctx.studentTextbooks.pair(await this.textbookAgent(sessionId, signal));
        }
        /** List or revoke only the devices paired with this workspace.
         * @param sessionId - Authorized main Session.
         * @param revoke - Optional device identity whose grant should be removed.
         * @param signal - Cancellation while resolving the Session.
         * @returns Remaining devices without secret credentials.
         */
        async textbookDevices(sessionId, revoke, signal) {
            return this.ctx.studentTextbooks.devices(await this.textbookAgent(sessionId, signal), revoke);
        }
        /** Admit a browser-selected textbook image through the same durable phone upload owner.
         * @param sessionId - Authorized main Session.
         * @param request - Stable page identity, position and bounded base64 photo.
         * @param signal - Cancellation while resolving the Session.
         * @returns Saved page referencing the retained original.
         */
        async textbookUpload(sessionId, request, signal) {
            const { data, ...metadata } = jsonSchema.object({ bookId: jsonSchema.string(), pageId: jsonSchema.string(), position: jsonSchema.number(), printedPage: jsonSchema.string(), requestId: jsonSchema.string().optional(), data: jsonSchema.string().min(1).max(27962028).regex(/^[A-Za-z0-9+/]*={0,2}$/u) }).strict().parse(request);
            return { page: await this.ctx.studentTextbooks.upload(await this.textbookAgent(sessionId, signal), metadata, Buffer.from(data, 'base64')) };
        }
        /** Save a teacher recording against the reviewed lesson shown in the library.
         * @param sessionId - Authorized main Session owning the textbook.
         * @param request - Original audio and the observed lesson identity.
         * @param signal - Cancels before committing the recording.
         * @returns Retained source metadata; duplicate originals reuse their identity.
         */
        async textbookAudioUpload(sessionId, request, signal) {
            const input = audioUploadSchema.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.get('studentRecords'), workspace = agent.session.header.cwd;
            return records.run(workspace, async () => {
                const store = records.ensure({ agent, signal }), catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                if (catalog.kind !== 'catalog')
                    throw new Error('Read the textbook catalog before importing audio.');
                const { lesson } = selectedKnowledgeLesson(catalog.books, input);
                signal.throwIfAborted();
                return store.audio.upload(input, lesson, signal);
            });
        }
        /** Remove a demonstration from the library while retaining sources of existing courses.
         * @param sessionId - Authorized main Session owning the textbook.
         * @param bookId - Owning textbook.
         * @param audioId - Recording association to remove.
         * @param signal - Cancels before the mutation.
         */
        async textbookAudioRemove(sessionId, bookId, audioId, signal) {
            const agent = await this.textbookAgent(sessionId, signal), records = this.ctx.get('studentRecords');
            await records.run(agent.session.header.cwd, async () => { signal.throwIfAborted(); records.ensure({ agent, signal }).audio.remove(bookId, audioId); });
        }
        /** Read a page-owned image for desktop proofreading without exposing arbitrary workspace paths.
         * @param sessionId - Authorized main Session.
         * @param bookId - Owning book identity.
         * @param pageId - Owning page identity.
         * @param kind - Original photo or cropped illustration.
         * @param index - Illustration index, ignored for originals.
         * @param candidate - Select the candidate's illustrations when true.
         * @param revision - Observed page revision, checked for illustrations.
         * @param signal - Cancellation while resolving the Session.
         * @returns Bounded base64 image and media type.
         */
        async textbookImage(sessionId, bookId, pageId, kind, index, candidate, revision, signal) {
            const result = await this.ctx.studentTextbooks.file(await this.textbookAgent(sessionId, signal), bookId, pageId, kind, index, candidate, revision);
            return { data: result.bytes.toString('base64'), mediaType: result.mediaType };
        }
        /** Current mistake operations share the phone validation and storage owner.
         * @param sessionId - Authorized main Session.
         * @param request - Validated operation, including observed revision for mutations.
         * @param signal - Cancellation while resolving the Session.
         * @returns Current records and pagination cursors; stale mutations reject.
         */
        async mistakes(sessionId, request, signal) {
            return this.wire(await this.ctx.studentMistakes.command(await this.textbookAgent(sessionId, signal), request));
        }
        /** Explicitly grants textbook and mistake access to a newly paired phone.
         * @param sessionId - Authorized main Session.
         * @param signal - Cancellation while resolving the Session.
         * @returns Expiring single-use pairing credentials for this workspace.
         */
        async mistakePair(sessionId, signal) {
            return this.ctx.studentTextbooks.pair(await this.textbookAgent(sessionId, signal), true);
        }
        /** Read only original images referenced by the chosen intake.
         * @param sessionId - Authorized main Session.
         * @param batchId - Owning intake identity.
         * @param pageId - Retained source page identity.
         * @param signal - Cancellation while resolving the Session.
         * @returns Bounded base64 original and media type; missing sources reject.
         */
        async mistakeImage(sessionId, batchId, pageId, signal) {
            const result = this.ctx.studentMistakes.image(await this.textbookAgent(sessionId, signal), batchId, pageId);
            return { data: result.bytes.toString('base64'), mediaType: result.mediaType };
        }
        /** Read a bounded preview without transferring the full original.
         * @param sessionId - Authorized main Session.
         * @param batchId - Owning intake identity.
         * @param pageId - Retained source identity.
         * @param sha256 - Observed source digest; changes require a fresh record read.
         * @param signal - Cancellation while resolving the Session.
         * @returns Base64 WebP preview with normalized image orientation.
         */
        async mistakePreview(sessionId, batchId, pageId, sha256, signal) {
            const bytes = await this.ctx.studentMistakes.preview(await this.textbookAgent(sessionId, signal), batchId, pageId, sha256);
            signal.throwIfAborted();
            return { data: bytes.toString('base64'), mediaType: 'image/webp' };
        }
        /**
         * Admit a compact panel intent as an ordinary native user message.
         * @param sessionId - Authorized main Session.
         * @param request - Stable request identity and bounded panel intent.
         * @param signal - Cancellation before admission.
         * @returns Admission only; the skill generates the admitted course.
         */
        async submitIntent(sessionId, request, signal) {
            signal.throwIfAborted();
            const intent = panelIntentSchema.parse(request.intent);
            if (intent.nativeSessionId !== sessionId || !/^[a-zA-Z0-9_-]{1,160}$/u.test(request.requestId) || Buffer.byteLength(JSON.stringify(intent)) > 16_384)
                throw new Error('Invalid Student panel request.');
            if (!this.ctx.agents.get(sessionId))
                await this.ctx.typert.lookups.get('agent')?.resolve(sessionId);
            const agent = await this.mainAgent(sessionId, signal);
            const hash = createHash('sha256').update(canonical(intent)).digest('hex');
            return this.submitPanel(agent, request.requestId, hash, signal, async () => {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                if (catalog.kind !== 'catalog')
                    throw new Error('Read the current textbook catalog before starting a lesson.');
                const { book, lessons } = selectedGenerationScope(catalog.books, intent.generation);
                const accepted = await admitCourse({ agent, signal }, request.requestId, hash, intent.generation, catalog.books);
                const { target } = intent.generation;
                const display = `${'unit' in target ? target.unit : lessons[0].title} · ${panelDisplay(intent)} · ${book.book.title} · openmaic_generate blockId=${accepted.id}`;
                return [{ type: 'text', text: `${display}\n${intent.request}${intent.generation.requirement ? `\n用户要求：${intent.generation.requirement}` : ''}` }];
            }, { studentIntent: intent });
        }
        /** Start tutoring in the authorized conversation using the selected, verified material.
         * @param sessionId - Main Student session that receives the message.
         * @param selection - Confirmed source and the revision seen by the learner.
         * @param requestId - Stable identity reused after an uncertain admission.
         * @param signal - Cancels preparation before the message enters the conversation.
         * @returns Admission to the conversation. Tutoring proceeds in the normal Agent turn.
         */
        async startTutoring(sessionId, selection, requestId, signal) {
            if (isStudentTaskSession(sessionId))
                throw new RemoteError('student/main-session-required', '请选择主学习会话', {});
            const material = tutoringSelectionSchema.parse(selection);
            if (!/^[a-zA-Z0-9_-]{1,160}$/u.test(requestId))
                throw new Error('Invalid Student tutoring request.');
            const agent = await this.textbookAgent(sessionId, signal);
            const hash = createHash('sha256').update(canonical(['tutoring', material])).digest('hex');
            const title = material.kind === 'mistake' ? mistakeSchema.parse(agent.ctx.get('studentRecords').current(agent.session.header.cwd).mistakes.row('question/' + material.mistakeId)?.value).stem.slice(0, 160)
                : material.kind === 'mistakes' ? '错题专项 · ' + material.questions.length
                    : await this.knowledge(sessionId, { kind: 'catalog' }, signal).then(catalog => catalog.kind === 'catalog' ? selectedKnowledgeLesson(catalog.books, material).lesson.title : '');
            return this.submitPanel(agent, requestId, hash, signal, async () => {
                const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
                const catalog = material.kind === 'mistake' ? undefined : await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const parts = await tutoringMaterial({ agent, signal }, store, this.ctx.attachments, material, catalog?.kind === 'catalog' ? catalog.books : []);
                if (material.kind === 'mistake' || material.kind === 'passage' && material.practice) {
                    const profile = this.ctx.get('studentProfile');
                    if (!profile)
                        throw new Error('学习档案尚未就绪，请稍后重试');
                    parts.push({ type: 'text', text: await profile.practiceContext(sessionId, material, signal) });
                }
                signal.throwIfAborted();
                return this.ctx.attachments.admitPromptContent(parts);
            }, { studentLearning: { title, selection: material, material: { title: title.slice(0, 160), owner: this.ctx.studentRecords.current(agent.session.header.cwd).courseOwner(), selection: material } }, ...(material.kind === 'audio' ? { studentAudio: material } : {}) });
        }
        /** Recognize one reviewed sentence locally, without admitting an answer or generating a grade.
         * @param sessionId - Authorized original listening session.
         * @param answer - Recording and exact reviewed sentence identity.
         * @param signal - Cancels local work; shutdown and timeout also cancel.
         * @returns Reference text and an unreviewed recognition draft.
         */
        async checkReading(sessionId, answer, signal) {
            const input = tutoringAnswerSchema.parse(answer), agent = await this.textbookAgent(sessionId, signal);
            if (input.source.kind !== 'listening' || !input.recording)
                throw new Error('请先选择已核对的句子并录制跟读');
            const source = input.source, recording = input.recording;
            const store = this.ctx.studentRecords.current(agent.session.header.cwd);
            const { segment } = listeningSource(agent, store, source);
            if (!segment)
                throw new Error('请先核对逐句文本并选择一句');
            const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.config.assistanceTimeoutMs ?? 120000)]);
            const task = readingText(this.ctx, agent, recording, this.config.speech ?? speechConfig({}), lifetime);
            this.jobs.add(task);
            try {
                const text = await task;
                lifetime.throwIfAborted();
                const current = listeningSource(agent, store, source).segment;
                if (!current || current.text !== segment.text)
                    throw new Error('分句已更新，请重新加载听读材料');
                return { reference: segment.text, text };
            }
            finally {
                this.jobs.delete(task);
            }
        }
        /** Admit an actual practice answer to the same authorized conversation.
         * @param sessionId - Main learning session containing the source.
         * @param answer - Learner text and optional recording.
         * @param requestId - Stable identity reused for retries of this input.
         * @param signal - Cancels preparation before admission.
         * @returns Native admission; repeated requests do not create another answer.
         */
        async answerTutoring(sessionId, answer, requestId, signal) {
            const input = tutoringAnswerSchema.parse(answer);
            if (!/^[a-zA-Z0-9_-]{1,160}$/u.test(requestId))
                throw new Error('Invalid Student tutoring request.');
            const agent = await this.textbookAgent(sessionId, signal);
            const hash = createHash('sha256').update(canonical(['answer', input])).digest('hex');
            const material = this.ctx.studentRecent.materialFor(agent.session, input.source);
            const studentAttempt = { question: '', answer: input.answer, recording: !!input.recording, ...(material ? { material } : {}) };
            return this.submitPanel(agent, requestId, hash, signal, async () => {
                const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
                const { question, parts } = await tutoringAnswerContent(agent, store, this.ctx.attachments, input);
                studentAttempt.question = question;
                parts.push({ type: 'text', text: '\n\n本次作答身份：' + requestId + '。反馈后使用 study_learning_feedback 记录辅导判断；不能把提示后的作答记为独立完成。' });
                signal.throwIfAborted();
                return this.ctx.attachments.admitPromptContent(parts);
            }, { studentAttempt });
        }
        async submitPanel(agent, requestId, hash, signal, prepare, details) {
            const admitted = () => {
                const prior = agent.session.snapshotEvents().flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : []).find(message => message.source.kind === 'user' && 'rpcId' in message.source && message.source.rpcId === requestId);
                if (!prior)
                    return false;
                if (!('studentRequestHash' in prior.source) || prior.source.studentRequestHash !== hash)
                    throw new Error('Student request identity already belongs to a different input.');
                return true;
            };
            if (admitted())
                return { accepted: true };
            let requests = this.panelIntents.get(agent);
            if (!requests) {
                requests = new Map();
                this.panelIntents.set(agent, requests);
            }
            const existing = requests.get(requestId);
            if (existing) {
                if (existing.hash !== hash)
                    throw new Error('Student request identity already belongs to a different input.');
                return existing.pending;
            }
            const principal = principalOf(this.ctx.invocation);
            const pending = (async () => {
                const content = await prepare();
                signal.throwIfAborted();
                if (this.ctx.agents.get(agent.session.id) !== agent)
                    throw new Error('The original session was closed during admission.');
                if (!admitted())
                    agent.followup(createUserMessage({ source: { kind: 'user', rpcId: requestId, studentRequestHash: hash, ...details, ...(principal ? { principal } : {}) }, content }));
                return { accepted: true };
            })();
            requests.set(requestId, { hash, pending });
            try {
                return await pending;
            }
            finally {
                requests.delete(requestId);
            }
        }
        /**
         * Read a shared validated Student projection without activating an absent Agent.
         * @param sessionId - native Session identity resolved through the registered main Agent lookup.
         * @param request - shared projection selector; it never names a learning block as a Session.
         * @param signal - complete source and filesystem read cancellation.
         * @returns current projection, actual file versions, cut and explicit partial or unavailable status.
         */
        async query(sessionId, request, signal) {
            const agent = await this.mainAgent(sessionId, signal);
            this.wire(request);
            const { kind } = jsonSchema.object({ kind: jsonSchema.enum(['settings', 'learning-content']) }).strict().parse(request);
            const now = Date.now();
            let status = 'valid';
            let data = null;
            const versions = [];
            const issues = [];
            if (kind === 'learning-content') {
                const store = agent.ctx.get('studentRecords')?.current(agent.session.header.cwd);
                const lessons = (store?.interactiveCards() ?? []).map(row => lessonSchema.parse(JSON.parse(String(row.lesson))));
                const content = { learnerId: store?.courseOwner().learnerId ?? null, termId: store?.courseOwner().termId ?? 'default', catalog: interactiveLessonsView(undefined, lessons) };
                data = jsonSchema.json().parse(content);
            }
            else {
                const files = applicationStudyFiles({ agent, signal }), path = '.study/settings.json';
                const before = await files.stat(path, signal);
                if (!before)
                    status = 'missing';
                else {
                    try {
                        if (before.type !== 'file')
                            throw new Error('Student profile must be a file.');
                        const bytes = await files.read(path, signal, 1_048_576);
                        const after = await files.stat(path, signal);
                        if (after?.version !== before.version || after.targetKey !== before.targetKey)
                            throw new Error('Student profile changed. Refresh and retry.');
                        data = jsonSchema.json().parse(termSettingsSchema.parse(JSON.parse(Buffer.from(bytes).toString('utf8'))));
                        versions.push({ path, targetKey: before.targetKey, version: before.version });
                    }
                    catch (error) {
                        if (signal.aborted)
                            throw error;
                        status = 'invalid';
                        issues.push({ path, field: '', rule: 'profile-read', correction: error instanceof Error ? error.message : 'Student profile could not be read.' });
                    }
                }
            }
            const value = { status, data, versions, issues };
            const result = { ...value, readAt: now, refreshAfter: now + this.config.refreshIntervalMs, token: createHash('sha256').update(JSON.stringify(value)).digest('hex') };
            signal.throwIfAborted();
            return this.wire(result);
        }
        /**
         * Follow current files and time thresholds; unchanged version/cut/projection tokens produce no frame.
         * @param sessionId - native Session identity; every read requires a registered main Agent.
         * @param request - shared bounded projection selector.
         * @param signal - cancellation stops reads and the owned refresh timer.
         * @returns an initial snapshot and later changes or recoverable read-failure frames.
         */
        async *watch(sessionId, request, signal) {
            let token;
            while (!signal.aborted) {
                let delay = this.config.refreshIntervalMs;
                try {
                    const value = await this.query(sessionId, request, signal);
                    if (value.token !== token) {
                        yield this.wire({ kind: 'snapshot', value });
                        token = value.token;
                    }
                    delay = Math.max(1, Math.min(delay, value.refreshAfter - Date.now()));
                }
                catch (error) {
                    if (signal.aborted)
                        return;
                    token = undefined;
                    yield this.wire({ kind: 'failure', ...(error instanceof RemoteError && error.code === 'student/main-session-required' ? { reason: 'main-session-required' } : {}), message: (error instanceof Error ? error.message : 'Student data could not be read.').slice(0, 200) });
                }
                try {
                    await setTimeout(delay, undefined, { signal });
                }
                catch (error) {
                    if (signal.aborted)
                        return;
                    throw error;
                }
            }
        }
        /** Run a course operation within the authorized main Session; reads do not mutate storage.
         * @param sessionId - Authorized original main Session.
         * @param command - Validated business intent and saved identity.
         * @param signal - Cancellation before publication.
         * @returns Persisted operation result or read projection.
         */
        async course(sessionId, command, signal) {
            return this.wire(await courseOperation({ agent: await this.mainAgent(sessionId, signal), signal }, command));
        }
        /** Read or review a transcript for one demonstration recording.
         * @param sessionId - Authorized main Session.
         * @param command - Recording identity and observed transcript revision.
         * @param signal - Cancellation signal.
         * @returns The latest transcript, or null when no draft exists.
         */
        async learningTranscript(sessionId, command, signal) {
            const request = transcriptCommandSchema.parse(command);
            const agent = await this.textbookAgent(sessionId, signal);
            const records = agent.ctx.get('studentRecords');
            if (request.action === 'generate') {
                const key = canonical([agent.session.header.cwd, request.requestId]), hash = canonical(request);
                const existing = this.assistance.get(key);
                if (existing) {
                    if (existing.hash !== hash)
                        throw new Error('请求身份已用于其他分句参数');
                    return existing.task;
                }
                const task = this.generateTranscript(agent, sessionId, request, AbortSignal.any([signal, this.shutdown.signal]));
                this.assistance.set(key, { hash, task });
                this.jobs.add(task);
                try {
                    return await task;
                }
                finally {
                    this.assistance.delete(key);
                    this.jobs.delete(task);
                }
            }
            return records.run(agent.session.header.cwd, async () => {
                signal.throwIfAborted();
                const store = request.action === 'read' ? records.current(agent.session.header.cwd) : records.ensure({ agent, signal });
                const audio = store.audio.list(request.bookId).find(item => item.id === request.audioId && item.sha256 === request.sha256);
                if (!audio)
                    throw new Error('音频已变更，请重新打开音频详情');
                store.audio.bytes(audio);
                return this.wire(request.action === 'read'
                    ? store.audio.transcript(audio.id, audio.sha256) ?? null
                    : store.audio.saveTranscript(request, audio.duration));
            });
        }
        async generateTranscript(agent, sessionId, request, signal) {
            const records = agent.ctx.get('studentRecords'), workspace = agent.session.header.cwd, store = records.ensure({ agent, signal });
            const audio = store.audio.list(request.bookId).find(item => item.id === request.audioId && item.sha256 === request.sha256);
            if (!audio)
                throw new Error('音频已变化，请重新打开');
            const bytes = store.audio.bytes(audio), prior = store.audio.transcriptReceipt(request);
            if (prior)
                return prior;
            if ((store.audio.transcript(audio.id, audio.sha256)?.revision ?? 0) !== request.revision)
                throw new Error('分句已更新，请重新打开');
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            const book = catalog.kind === 'catalog' ? catalog.books.find(item => item.book.id === audio.bookId) : undefined;
            const reference = [];
            for (const pageId of audio.pageIds.slice(0, 20)) {
                const page = book?.pages.find(item => item.id === pageId && item.status === 'confirmed');
                if (!page)
                    continue;
                const result = await this.knowledge(sessionId, { kind: 'page', bookId: audio.bookId, pageId, revision: page.revision }, signal);
                if (result.kind === 'page')
                    reference.push(result.markdown.slice(0, 4000));
            }
            const segments = await transcribe(this.ctx, agent, audio, bytes, reference.join('\n').slice(0, 16000), this.config.speech ?? speechConfig({}), AbortSignal.any([signal, AbortSignal.timeout(this.config.assistanceTimeoutMs ?? 120000)]));
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                if (!store.audio.list(request.bookId).some(item => item.id === audio.id && item.sha256 === audio.sha256))
                    throw new Error('音频已移除，请重新打开');
                store.audio.bytes(audio);
                return store.audio.saveTranscript(request, audio.duration, segments);
            });
        }
        /** Confirm admission without resubmitting a browser draft.
         * @param sessionId - Original authorized session.
         * @param requestId - Browser-retained submission identity.
         * @param signal - Cancels the session lookup.
         * @returns Whether the bounded native receipt projection contains the request.
         */
        async tutoringReceipt(sessionId, requestId, signal) {
            const agent = await this.textbookAgent(sessionId, signal);
            return this.ctx.studentRecent.accepted(agent.session, jsonSchema.string().min(1).max(160).parse(requestId));
        }
        /** Read recent native learning messages from authorized sessions in this workspace.
         * @param sessionId - Main session selecting the workspace.
         * @param signal - Cancels session preparation.
         * @returns Recent excerpts and readable legacy session links, without inferred outcomes.
         */
        async recentLearning(sessionId, signal) {
            const agent = await this.textbookAgent(sessionId, signal), rows = [];
            let partial = false;
            const sessions = (await this.ctx.sessionQuery.listSessions(signal)).filter(({ header }) => header.cwd === agent.session.header.cwd && !header.parentSession && header.origin !== 'subagent' && !isStudentTaskSession(header.id) && this.ctx.remoteAccess.allows({ kind: 'session', id: header.id }));
            for (const { header } of sessions.slice(0, 40)) {
                signal.throwIfAborted();
                try {
                    const entries = await this.ctx.sessionQuery.inspectSession(header.id, session => this.ctx.studentRecent.entries(session), signal);
                    if (entries.length)
                        rows.push(...entries.map(row => ({ ...row, sessionId: header.id })));
                    else
                        rows.push({ id: '', seq: 0, at: header.createdAt, title: (await this.ctx.sessionQuery.readTitle(header.id, signal))?.title ?? '', question: '', answer: '', feedback: '', recording: false, sessionId: header.id });
                }
                catch (error) {
                    signal.throwIfAborted();
                    partial = true;
                    this.ctx.logger.warn('Student recent session could not be read: %s', error);
                }
            }
            return this.wire({ rows: rows.filter(row => this.ctx.remoteAccess.allows({ kind: 'session', id: row.sessionId })).sort((a, b) => b.at - a.at).slice(0, 20), partial: partial || sessions.length > 40 });
        }
        /** Suggest evidence-backed links without saving or confirming a question.
         * @param sessionId - Authorized learning session.
         * @param question - Current editor content to match.
         * @param revision - Observed question revision, zero for a new manual question.
         * @param signal - Cancels candidate reads and model work.
         * @returns At most three suggestions, each quoting supplied textbook text.
         */
        async suggestMistakeLinks(sessionId, question, revision, signal) {
            const agent = await this.textbookAgent(sessionId, signal);
            const input = mistakeSchema.parse(question);
            jsonSchema.number().int().nonnegative().parse(revision);
            signal = AbortSignal.any([signal, this.shutdown.signal]);
            const work = this.suggestLinks(agent, sessionId, input, revision, signal);
            this.jobs.add(work);
            try {
                return await work;
            }
            finally {
                this.jobs.delete(work);
            }
        }
        async suggestLinks(agent, sessionId, question, revision, signal) {
            const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
            const unchanged = () => { if ((store.mistakes.row('question/' + question.id)?.revision ?? 0) !== revision)
                throw new Error('错题已更新，请重新核对'); };
            unchanged();
            const subject = store.mistakes.batch(question.batchId).subject;
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new Error('请重新加载课本目录');
            const candidates = [];
            for (const link of linkCandidates(catalog.books, subject, question.stem)) {
                const page = catalog.books.find(book => book.book.id === link.bookId).pages.find(page => page.id === link.pageId);
                const result = await this.knowledge(sessionId, { kind: 'page', bookId: link.bookId, pageId: link.pageId, revision: page.revision }, signal);
                if (result.kind === 'page')
                    candidates.push({ link, text: result.markdown.slice(0, 8000) });
            }
            if (!candidates.length)
                return [];
            const result = await assist(this.ctx, agent, { title: '错题关联 · ' + question.number, timeoutMs: this.config.assistanceTimeoutMs ?? 120000,
                instructions: 'Suggest up to three textbook links for the question. Return JSON {suggestions:[{candidate,quote,reason}]}. candidate is the zero-based source number; quote must be a verbatim excerpt from its supplied text, reason explains the connection. Prefer the specific concept over a broad lesson. Return an empty list when evidence is insufficient. Do not solve or grade the question.',
                content: [{ type: 'text', text: JSON.stringify({ question: question.stem, candidates }) }], parse: value => parseSuggestions(value, candidates),
            }, signal);
            unchanged();
            const current = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            const keys = new Set(current.kind === 'catalog' ? knowledgeLinks(current.books.filter(book => book.book.enabled !== false)).map(mistakeLinkKey) : []);
            if (result.some(row => !keys.has(mistakeLinkKey(row.link))))
                throw new Error('教材来源已变化，请重新获取建议');
            return this.wire(result);
        }
        wire(value) {
            if (Buffer.byteLength(JSON.stringify(value)) > this.config.maxWireBytes)
                throw new RemoteError('gateway/bad-request', 'Student JSON exceeds the configured limit; request fewer fields or a smaller projection.', {});
            return value;
        }
        async textbookAgent(sessionId, signal) {
            signal.throwIfAborted();
            if (!this.ctx.agents.get(sessionId)) {
                const header = this.ctx.sessions.get(sessionId)?.header ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header;
                if (!header?.cwd || header.parentSession || header.origin === 'subagent')
                    throw new RemoteError('student/main-session-required', '请选择一个学习工作区', {});
                await this.ctx.typert.lookups.get('agent')?.resolve(sessionId);
            }
            return this.mainAgent(sessionId, signal);
        }
        async mainAgent(sessionId, signal) {
            signal.throwIfAborted();
            const agent = this.ctx.agents.get(sessionId);
            if (!agent || agent.session.id !== sessionId || agent.session.header.parentSession || agent.session.header.origin === 'subagent')
                throw new RemoteError('student/main-session-required', 'Open the Student workspace in a registered main Session.', {});
            return agent;
        }
    };
})();
export { StudentRemote };
export default StudentRemote;
//# sourceMappingURL=remote-service.js.map