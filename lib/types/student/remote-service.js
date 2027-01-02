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
import z from '@deepseek-ai/schemastery';
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { speechConfig } from "./knowledge/speech-config.js";
import { StudentRpcContext, StudentRpcState, handleAnswerTutoring, handleCadence, handleCheckReading, handleChineseLessonPassages, handleChineseWordbook, handleCourse, handleCreateCadencePaper, handleCreateChineseDictationPaper, handleCreateEnglishDictationPaper, handleCreateMistakeExam, handleCreateWorkbookPaper, handleDiagnoseMistakes, handleExamImage, handleExamPair, handleExams, handleGenerateExam, handleKnowledge, handleKnowledgeGraph, handleLearningTranscript, handleListChineseMistakes, handleListEnglishMistakes, handleMathNotebook, handleMistakeImage, handleMistakePair, handleMistakePreview, handleMistakes, handlePractice, handleQuery, handleQuestionBank, handleReading, handleRecentLearning, handleRecognizeExam, handleRenderExplainerMp4, handleSchoolPapers, handleStartTutoring, handleSubmitIntent, handleSuggestMistakeLinks, handleSynthesizeSpeech, handleTextbookAudioRemove, handleTextbookAudioUpload, handleTextbookDevices, handleTextbookImage, handleTextbookPair, handleTextbookTaskSessions, handleTextbookUpload, handleTextbooks, handleTutoringReceipt, handleVocabulary, handleWatch, handleWorkbooks, } from "./rpc/index.js";
/** Host owner for the generated student Remote namespace. */
let StudentRemote = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _synthesizeSpeech_decorators;
    let _renderExplainerMp4_decorators;
    let _knowledge_decorators;
    let _textbooks_decorators;
    let _textbookTaskSessions_decorators;
    let _textbookPair_decorators;
    let _textbookDevices_decorators;
    let _textbookUpload_decorators;
    let _textbookAudioUpload_decorators;
    let _textbookAudioRemove_decorators;
    let _textbookImage_decorators;
    let _schoolPapers_decorators;
    let _mistakes_decorators;
    let _mistakePair_decorators;
    let _examPair_decorators;
    let _knowledgeGraph_decorators;
    let _questionBank_decorators;
    let _workbooks_decorators;
    let _exams_decorators;
    let _generateExam_decorators;
    let _chineseLessonPassages_decorators;
    let _createChineseDictationPaper_decorators;
    let _listChineseMistakes_decorators;
    let _createEnglishDictationPaper_decorators;
    let _listEnglishMistakes_decorators;
    let _createMistakeExam_decorators;
    let _cadence_decorators;
    let _reading_decorators;
    let _createCadencePaper_decorators;
    let _createWorkbookPaper_decorators;
    let _recognizeExam_decorators;
    let _examImage_decorators;
    let _mistakeImage_decorators;
    let _mistakePreview_decorators;
    let _submitIntent_decorators;
    let _startTutoring_decorators;
    let _checkReading_decorators;
    let _answerTutoring_decorators;
    let _practice_decorators;
    let _vocabulary_decorators;
    let _chineseWordbook_decorators;
    let _mathNotebook_decorators;
    let _query_decorators;
    let _watch_decorators;
    let _course_decorators;
    let _learningTranscript_decorators;
    let _tutoringReceipt_decorators;
    let _recentLearning_decorators;
    let _suggestMistakeLinks_decorators;
    let _diagnoseMistakes_decorators;
    return class StudentRemote extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _synthesizeSpeech_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _renderExplainerMp4_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _knowledge_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbooks_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookTaskSessions_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookPair_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookDevices_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookUpload_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookAudioUpload_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookAudioRemove_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookImage_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _schoolPapers_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakes_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakePair_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _examPair_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _knowledgeGraph_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _questionBank_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _workbooks_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _exams_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _generateExam_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _chineseLessonPassages_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _createChineseDictationPaper_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _listChineseMistakes_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _createEnglishDictationPaper_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _listEnglishMistakes_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _createMistakeExam_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _cadence_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _reading_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _createCadencePaper_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _createWorkbookPaper_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _recognizeExam_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _examImage_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakeImage_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakePreview_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _submitIntent_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _startTutoring_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _checkReading_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _answerTutoring_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _practice_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _vocabulary_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _chineseWordbook_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mathNotebook_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _query_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _watch_decorators = [Remote({ mode: 'stream', resources: { session: sessionId => sessionId } })];
            _course_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _learningTranscript_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _tutoringReceipt_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _recentLearning_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _suggestMistakeLinks_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _diagnoseMistakes_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            __esDecorate(this, null, _synthesizeSpeech_decorators, { kind: "method", name: "synthesizeSpeech", static: false, private: false, access: { has: obj => "synthesizeSpeech" in obj, get: obj => obj.synthesizeSpeech }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _renderExplainerMp4_decorators, { kind: "method", name: "renderExplainerMp4", static: false, private: false, access: { has: obj => "renderExplainerMp4" in obj, get: obj => obj.renderExplainerMp4 }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _knowledge_decorators, { kind: "method", name: "knowledge", static: false, private: false, access: { has: obj => "knowledge" in obj, get: obj => obj.knowledge }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbooks_decorators, { kind: "method", name: "textbooks", static: false, private: false, access: { has: obj => "textbooks" in obj, get: obj => obj.textbooks }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookTaskSessions_decorators, { kind: "method", name: "textbookTaskSessions", static: false, private: false, access: { has: obj => "textbookTaskSessions" in obj, get: obj => obj.textbookTaskSessions }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookPair_decorators, { kind: "method", name: "textbookPair", static: false, private: false, access: { has: obj => "textbookPair" in obj, get: obj => obj.textbookPair }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookDevices_decorators, { kind: "method", name: "textbookDevices", static: false, private: false, access: { has: obj => "textbookDevices" in obj, get: obj => obj.textbookDevices }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookUpload_decorators, { kind: "method", name: "textbookUpload", static: false, private: false, access: { has: obj => "textbookUpload" in obj, get: obj => obj.textbookUpload }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookAudioUpload_decorators, { kind: "method", name: "textbookAudioUpload", static: false, private: false, access: { has: obj => "textbookAudioUpload" in obj, get: obj => obj.textbookAudioUpload }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookAudioRemove_decorators, { kind: "method", name: "textbookAudioRemove", static: false, private: false, access: { has: obj => "textbookAudioRemove" in obj, get: obj => obj.textbookAudioRemove }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookImage_decorators, { kind: "method", name: "textbookImage", static: false, private: false, access: { has: obj => "textbookImage" in obj, get: obj => obj.textbookImage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _schoolPapers_decorators, { kind: "method", name: "schoolPapers", static: false, private: false, access: { has: obj => "schoolPapers" in obj, get: obj => obj.schoolPapers }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakes_decorators, { kind: "method", name: "mistakes", static: false, private: false, access: { has: obj => "mistakes" in obj, get: obj => obj.mistakes }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakePair_decorators, { kind: "method", name: "mistakePair", static: false, private: false, access: { has: obj => "mistakePair" in obj, get: obj => obj.mistakePair }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _examPair_decorators, { kind: "method", name: "examPair", static: false, private: false, access: { has: obj => "examPair" in obj, get: obj => obj.examPair }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _knowledgeGraph_decorators, { kind: "method", name: "knowledgeGraph", static: false, private: false, access: { has: obj => "knowledgeGraph" in obj, get: obj => obj.knowledgeGraph }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _questionBank_decorators, { kind: "method", name: "questionBank", static: false, private: false, access: { has: obj => "questionBank" in obj, get: obj => obj.questionBank }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _workbooks_decorators, { kind: "method", name: "workbooks", static: false, private: false, access: { has: obj => "workbooks" in obj, get: obj => obj.workbooks }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _exams_decorators, { kind: "method", name: "exams", static: false, private: false, access: { has: obj => "exams" in obj, get: obj => obj.exams }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _generateExam_decorators, { kind: "method", name: "generateExam", static: false, private: false, access: { has: obj => "generateExam" in obj, get: obj => obj.generateExam }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _chineseLessonPassages_decorators, { kind: "method", name: "chineseLessonPassages", static: false, private: false, access: { has: obj => "chineseLessonPassages" in obj, get: obj => obj.chineseLessonPassages }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createChineseDictationPaper_decorators, { kind: "method", name: "createChineseDictationPaper", static: false, private: false, access: { has: obj => "createChineseDictationPaper" in obj, get: obj => obj.createChineseDictationPaper }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _listChineseMistakes_decorators, { kind: "method", name: "listChineseMistakes", static: false, private: false, access: { has: obj => "listChineseMistakes" in obj, get: obj => obj.listChineseMistakes }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createEnglishDictationPaper_decorators, { kind: "method", name: "createEnglishDictationPaper", static: false, private: false, access: { has: obj => "createEnglishDictationPaper" in obj, get: obj => obj.createEnglishDictationPaper }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _listEnglishMistakes_decorators, { kind: "method", name: "listEnglishMistakes", static: false, private: false, access: { has: obj => "listEnglishMistakes" in obj, get: obj => obj.listEnglishMistakes }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createMistakeExam_decorators, { kind: "method", name: "createMistakeExam", static: false, private: false, access: { has: obj => "createMistakeExam" in obj, get: obj => obj.createMistakeExam }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _cadence_decorators, { kind: "method", name: "cadence", static: false, private: false, access: { has: obj => "cadence" in obj, get: obj => obj.cadence }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reading_decorators, { kind: "method", name: "reading", static: false, private: false, access: { has: obj => "reading" in obj, get: obj => obj.reading }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createCadencePaper_decorators, { kind: "method", name: "createCadencePaper", static: false, private: false, access: { has: obj => "createCadencePaper" in obj, get: obj => obj.createCadencePaper }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createWorkbookPaper_decorators, { kind: "method", name: "createWorkbookPaper", static: false, private: false, access: { has: obj => "createWorkbookPaper" in obj, get: obj => obj.createWorkbookPaper }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _recognizeExam_decorators, { kind: "method", name: "recognizeExam", static: false, private: false, access: { has: obj => "recognizeExam" in obj, get: obj => obj.recognizeExam }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _examImage_decorators, { kind: "method", name: "examImage", static: false, private: false, access: { has: obj => "examImage" in obj, get: obj => obj.examImage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakeImage_decorators, { kind: "method", name: "mistakeImage", static: false, private: false, access: { has: obj => "mistakeImage" in obj, get: obj => obj.mistakeImage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakePreview_decorators, { kind: "method", name: "mistakePreview", static: false, private: false, access: { has: obj => "mistakePreview" in obj, get: obj => obj.mistakePreview }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _submitIntent_decorators, { kind: "method", name: "submitIntent", static: false, private: false, access: { has: obj => "submitIntent" in obj, get: obj => obj.submitIntent }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _startTutoring_decorators, { kind: "method", name: "startTutoring", static: false, private: false, access: { has: obj => "startTutoring" in obj, get: obj => obj.startTutoring }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _checkReading_decorators, { kind: "method", name: "checkReading", static: false, private: false, access: { has: obj => "checkReading" in obj, get: obj => obj.checkReading }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _answerTutoring_decorators, { kind: "method", name: "answerTutoring", static: false, private: false, access: { has: obj => "answerTutoring" in obj, get: obj => obj.answerTutoring }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _practice_decorators, { kind: "method", name: "practice", static: false, private: false, access: { has: obj => "practice" in obj, get: obj => obj.practice }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _vocabulary_decorators, { kind: "method", name: "vocabulary", static: false, private: false, access: { has: obj => "vocabulary" in obj, get: obj => obj.vocabulary }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _chineseWordbook_decorators, { kind: "method", name: "chineseWordbook", static: false, private: false, access: { has: obj => "chineseWordbook" in obj, get: obj => obj.chineseWordbook }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mathNotebook_decorators, { kind: "method", name: "mathNotebook", static: false, private: false, access: { has: obj => "mathNotebook" in obj, get: obj => obj.mathNotebook }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _query_decorators, { kind: "method", name: "query", static: false, private: false, access: { has: obj => "query" in obj, get: obj => obj.query }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _watch_decorators, { kind: "method", name: "watch", static: false, private: false, access: { has: obj => "watch" in obj, get: obj => obj.watch }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _course_decorators, { kind: "method", name: "course", static: false, private: false, access: { has: obj => "course" in obj, get: obj => obj.course }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _learningTranscript_decorators, { kind: "method", name: "learningTranscript", static: false, private: false, access: { has: obj => "learningTranscript" in obj, get: obj => obj.learningTranscript }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _tutoringReceipt_decorators, { kind: "method", name: "tutoringReceipt", static: false, private: false, access: { has: obj => "tutoringReceipt" in obj, get: obj => obj.tutoringReceipt }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _recentLearning_decorators, { kind: "method", name: "recentLearning", static: false, private: false, access: { has: obj => "recentLearning" in obj, get: obj => obj.recentLearning }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _suggestMistakeLinks_decorators, { kind: "method", name: "suggestMistakeLinks", static: false, private: false, access: { has: obj => "suggestMistakeLinks" in obj, get: obj => obj.suggestMistakeLinks }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _diagnoseMistakes_decorators, { kind: "method", name: "diagnoseMistakes", static: false, private: false, access: { has: obj => "diagnoseMistakes" in obj, get: obj => obj.diagnoseMistakes }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        rpcState = __runInitializers(this, _instanceExtraInitializers);
        static inject = ['typert', 'sessionQuery', 'agents', 'remoteAccess', 'studentTextbooks', 'studentMistakes', 'sessions', 'fs', 'studentRecent', 'studentRecords', 'sessionTitle', 'credentials', 'attachments'];
        static Config = z.object({ refreshIntervalMs: z.number().step(1).min(1).max(2_147_483_647).default(3000), maxWireBytes: z.number().step(1).min(1024).default(1_048_576), speech: speechConfig.default({}), assistanceTimeoutMs: z.number().step(1).min(1000).max(7_200_000).default(1_800_000), diagnosisIdleTimeoutMs: z.number().step(1).min(1000).max(3_600_000).default(600_000) });
        /**
         * @param ctx - Host services containing authorized native Agent lookups.
         * @param config - validated refresh interval and complete wire-response limit.
         */
        constructor(ctx, config) {
            super(ctx, 'student');
            this.rpcState = new StudentRpcState(config);
            ctx.effect(() => () => this.rpcState.dispose(ctx), 'student: material assistance');
        }
        rpc() {
            return new StudentRpcContext(this.ctx, this.rpcState, (sessionId, request, signal) => this.knowledge(sessionId, request, signal));
        }
        /** Synthesize short spoken guidance for the learning companion using configured local/browser/external policy.
         * @param sessionId - Authorized main Session identity.
         * @param request - Companion text, optional language, voice and playback speed.
         * @param signal - Cancels in-flight local or external TTS synthesis.
         * @returns Either base64 audio bytes for real-time lip-sync or browser-TTS delegation.
         */
        async synthesizeSpeech(sessionId, request, signal) {
            return handleSynthesizeSpeech(this.rpc(), sessionId, request, signal);
        }
        /** Render a HyperFrames-compatible study explainer into a local MP4 video with optional Student TTS narration.
         * @param sessionId - Authorized main Session identity owning the workspace.
         * @param request - Validated explainer HTML, title, fps, and audio/save options.
         * @param signal - Cancels headless browser capture or FFmpeg muxing.
         * @returns Encoded MP4 metadata, workspace relative path when saved, and inline base64 when under the wire cap.
         */
        async renderExplainerMp4(sessionId, request, signal) {
            return handleRenderExplainerMp4(this.rpc(), sessionId, request, signal);
        }
        /** Read a library in an authorized main Session's workspace, including a cold Session.
         * @param sessionId - Native Session whose header owns the workspace.
         * @param request - Catalog or exact page/image identity.
         * @param signal - Cancels bounded filesystem reads.
         * @returns Navigation metadata or one source, without tutor activation.
         */
        async knowledge(sessionId, request, signal) {
            return handleKnowledge(this.rpc(), sessionId, request, signal);
        }
        /** Apply a textbook command within the authorized main Session's workspace.
         * @param sessionId - Authorized main Session.
         * @param request - Validated library operation and observed revisions.
         * @param signal - Cancellation while resolving the Session.
         * @returns Persisted library state after the operation.
         */
        async textbooks(sessionId, request, signal) {
            return handleTextbooks(this.rpc(), sessionId, request, signal);
        }
        /** List retained Student worker sessions for the authorized learning workspace.
         * @param sessionId - Main Session that owns the task directory.
         * @param signal - Cancels session indexing and title reads.
         * @returns Recent task records without exposing another workspace's sessions.
         */
        async textbookTaskSessions(sessionId, signal) {
            return handleTextbookTaskSessions(this.rpc(), sessionId, signal);
        }
        /** Issue a one-time phone pairing grant; this never reveals the DSH management credential.
         * @param sessionId - Authorized main Session.
         * @param signal - Cancellation while resolving the Session.
         * @returns Expiring grant with the HTTPS address and certificate pin.
         */
        async textbookPair(sessionId, signal) {
            return handleTextbookPair(this.rpc(), sessionId, signal);
        }
        /** List or revoke only the devices paired with this workspace.
         * @param sessionId - Authorized main Session.
         * @param revoke - Optional device identity whose grant should be removed.
         * @param signal - Cancellation while resolving the Session.
         * @returns Remaining devices without secret credentials.
         */
        async textbookDevices(sessionId, revoke, signal) {
            return handleTextbookDevices(this.rpc(), sessionId, revoke, signal);
        }
        /** Admit a browser-selected textbook image through the same durable phone upload owner.
         * @param sessionId - Authorized main Session.
         * @param request - Stable page identity, position and bounded base64 photo.
         * @param signal - Cancellation while resolving the Session.
         * @returns Saved page referencing the retained original.
         */
        async textbookUpload(sessionId, request, signal) {
            return handleTextbookUpload(this.rpc(), sessionId, request, signal);
        }
        /** Save a teacher recording against the reviewed lesson shown in the library.
         * @param sessionId - Authorized main Session owning the textbook.
         * @param request - Original audio and the observed lesson identity.
         * @param signal - Cancels before committing the recording.
         * @returns Retained source metadata; duplicate originals reuse their identity.
         */
        async textbookAudioUpload(sessionId, request, signal) {
            return handleTextbookAudioUpload(this.rpc(), sessionId, request, signal);
        }
        /** Remove a demonstration from the library while retaining sources of existing courses.
         * @param sessionId - Authorized main Session owning the textbook.
         * @param bookId - Owning textbook.
         * @param audioId - Recording association to remove.
         * @param signal - Cancels before the mutation.
         */
        async textbookAudioRemove(sessionId, bookId, audioId, signal) {
            return handleTextbookAudioRemove(this.rpc(), sessionId, bookId, audioId, signal);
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
            return handleTextbookImage(this.rpc(), sessionId, bookId, pageId, kind, index, candidate, revision, signal);
        }
        /** Import and review one school paper with authorized workspace access.
         * @param sessionId - Active study session.
         * @param request - Page or manifest command.
         * @param signal - Cancels transcription before commit.
         * @returns Paper metadata or one reviewed page.
         */
        async schoolPapers(sessionId, request, signal) {
            return handleSchoolPapers(this.rpc(), sessionId, request, signal);
        }
        /** Current mistake operations share the phone validation and storage owner.
         * @param sessionId - Authorized main Session.
         * @param request - Validated operation, including observed revision for mutations.
         * @param signal - Cancellation while resolving the Session.
         * @returns Current records and pagination cursors; stale mutations reject.
         */
        async mistakes(sessionId, request, signal) {
            return handleMistakes(this.rpc(), sessionId, request, signal);
        }
        /** Explicitly grants textbook and mistake access to a newly paired phone.
         * @param sessionId - Authorized main Session.
         * @param signal - Cancellation while resolving the Session.
         * @returns Expiring single-use pairing credentials for this workspace.
         */
        async mistakePair(sessionId, signal) {
            return handleMistakePair(this.rpc(), sessionId, signal);
        }
        /** Create a short-lived grant for paper-attempt uploads in this workspace.
         * @param sessionId - Authorized main Session whose workspace owns the paper attempts.
         * @param signal - Cancellation while resolving the Session.
         * @returns Pairing credentials scoped to exam uploads in this workspace.
         */
        async examPair(sessionId, signal) {
            return handleExamPair(this.rpc(), sessionId, signal);
        }
        /** Browse and maintain the authorized learner's knowledge graph.
         * @param sessionId - Authorized main Session.
         * @param request - Graph query or edit.
         * @param signal - Cancels access to the workspace.
         * @returns Points, typed relations and the selected point's evidence.
         */
        async knowledgeGraph(sessionId, request, signal) {
            return handleKnowledgeGraph(this.rpc(), sessionId, request, signal);
        }
        /** Review bank questions and run independent activities for this learner and term.
         * @param sessionId - Authorized main Session.
         * @param request - Question, assignment, practice or paper operation.
         * @param signal - Cancels access to the workspace.
         * @returns Scoped results for the question bank and its activity editor.
         */
        async questionBank(sessionId, request, signal) {
            return handleQuestionBank(this.rpc(), sessionId, request, signal);
        }
        /** Read, transcribe or review workbook pages for the active learner and term.
         * @param sessionId - Authorized main session.
         * @param request - Page operation with the revision observed by the caller.
         * @param signal - Cancels catalog reads and model work.
         * @returns A scoped directory, selected page or image.
         */
        async workbooks(sessionId, request, signal) {
            return handleWorkbooks(this.rpc(), sessionId, request, signal);
        }
        /** Read or mutate Study papers and attempts in the authorized workspace.
         * @param sessionId - Authorized main Session that owns the workspace records.
         * @param request - Validated read or mutation, including request IDs and revisions for writes.
         * @param signal - Cancellation while resolving the Session or before returning the result.
         * @returns The requested paper data, attempt state, hint receipt or updated record.
         */
        async exams(sessionId, request, signal) {
            return handleExams(this.rpc(), sessionId, request, signal);
        }
        /** Generate a reviewable draft from exact, currently confirmed textbook sources.
         * @param sessionId - Authorized main Session whose selected model generates the questions.
         * @param request - Idempotent request tied to the current textbook index and selected concepts.
         * @param signal - Cancellation for source reads and model generation.
         * @returns The persisted draft receipt, or the original receipt for a completed retry.
         */
        async generateExam(sessionId, request, signal) {
            return handleGenerateExam(this.rpc(), sessionId, request, signal);
        }
        /** Deterministically list confirmed Chinese lesson sentences for parent-selected recitation sheets.
         * @param sessionId - Authorized main Session.
         * @param bookId - Confirmed Chinese textbook ID.
         * @param lessonId - Lesson ID inside the current index.
         * @param signal - Cancellation for textbook page reads.
         * @returns Ordered deterministic segments stripped of supplementary tables.
         */
        async chineseLessonPassages(sessionId, bookId, lessonId, signal) {
            return handleChineseLessonPassages(this.rpc(), sessionId, bookId, lessonId, signal);
        }
        /** Deterministically create an editable Chinese dictation or recitation paper draft without calling a model.
         * @param sessionId - Authorized main Session.
         * @param request - Selected Chinese wordbook entries or confirmed lesson sentences and print grid style.
         * @param signal - Cancellation before saving the draft.
         * @returns The saved draft receipt, idempotent by requestId.
         */
        async createChineseDictationPaper(sessionId, request, signal) {
            return handleCreateChineseDictationPaper(this.rpc(), sessionId, request, signal);
        }
        /** List confirmed Chinese mistakes with reference answers for deterministic retest dictation sheets.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param signal - Cancels store reads.
         * @returns Confirmed Chinese mistakes suitable for re-dictation or re-recitation.
         */
        async listChineseMistakes(sessionId, signal) {
            return handleListChineseMistakes(this.rpc(), sessionId, signal);
        }
        /** Deterministically create an editable English dictation or spelling paper draft without calling a model.
         * @param sessionId - Authorized main Session.
         * @param request - Selected English vocabulary entries or confirmed English mistakes and four-line/lined print style.
         * @param signal - Cancellation before saving the draft.
         * @returns The saved draft receipt, idempotent by requestId.
         */
        async createEnglishDictationPaper(sessionId, request, signal) {
            return handleCreateEnglishDictationPaper(this.rpc(), sessionId, request, signal);
        }
        /** List confirmed English mistakes with reference answers for deterministic re-dictation sheets.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param signal - Cancels store reads.
         * @returns Confirmed English mistakes suitable for re-dictation.
         */
        async listEnglishMistakes(sessionId, signal) {
            return handleListEnglishMistakes(this.rpc(), sessionId, signal);
        }
        /** Build a math or English mistake redo draft (zero-LLM) or transfer-variant consolidation draft for parent sealing.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Selected confirmed math or English mistakes and redo/variant mode.
         * @param signal - Cancels reads or variant generation.
         * @returns Editable ExamVersionReceipt saved as an editable paper.
         */
        async createMistakeExam(sessionId, request, signal) {
            return handleCreateMistakeExam(this.rpc(), sessionId, request, signal);
        }
        /** Update cadence review completion, English daily continuity touch, or Chinese reading accumulation.
         * @param sessionId - Authorized main Student session.
         * @param command - Validated cadence mutation command.
         * @param signal - Cancellation before committing.
         * @returns Updated window check-in, English touch, or reading entry receipt.
         */
        async cadence(sessionId, command, signal) {
            return handleCadence(this.rpc(), sessionId, command, signal);
        }
        /** Manage the extracurricular reading shelf (paper books) and private imported passage library.
         * @param sessionId - Authorized main Student session.
         * @param command - Validated reading shelf or passage library command.
         * @param signal - Cancellation before committing.
         * @returns Current reading shelf books, private passages, and grade-sorted recommendations.
         */
        async reading(sessionId, command, signal) {
            return handleReading(this.rpc(), sessionId, command, signal);
        }
        /** Build a zero-LLM review paper draft for a daily, weekly or monthly window from period mistakes and workbook questions.
         * @param sessionId - Authorized main Student session.
         * @param request - Period, window key, subject and paper identity.
         * @param signal - Cancellation before saving the draft.
         * @returns Saved ExamVersion receipt ready to open in the Exams panel.
         */
        async createCadencePaper(sessionId, request, signal) {
            return handleCreateCadencePaper(this.rpc(), sessionId, request, signal);
        }
        /** Deterministically bridge workbook practice pages into the structured Exams paper engine, optionally starting an attempt.
         * @param sessionId - Authorized main Session owning the workspace records.
         * @param request - Workbook, textbook, page IDs, first mode, start-now flag and unfinished-only scope.
         * @param signal - Cancellation before building, saving or starting the paper.
         * @returns The saved version identity, optional started attempt identity and draft receipt.
         */
        async createWorkbookPaper(sessionId, request, signal) {
            return handleCreateWorkbookPaper(this.rpc(), sessionId, request, signal);
        }
        /** Transcribe selected paper photos; revision checks preserve concurrent parent edits.
         * @param sessionId - Authorized main Session that owns the paper attempt.
         * @param attemptId - Paper attempt whose selected page photos will be transcribed.
         * @param requestId - Stable identity for this transcription; changed content needs a new identity.
         * @param revision - Attempt revision observed before starting transcription.
         * @param allowRetry - Explicitly starts a new transcription after an unknown prior outcome.
         * @param signal - Cancellation for source reads and model recognition.
         * @returns The current attempt with any saved transcription; changed attempts reject.
         */
        async recognizeExam(sessionId, attemptId, requestId, revision, allowRetry, signal) {
            return handleRecognizeExam(this.rpc(), sessionId, attemptId, requestId, revision, allowRetry, signal);
        }
        /** Read one retained source photo after checking workspace and attempt ownership.
         * @param sessionId - Authorized main Session that owns the paper attempt.
         * @param attemptId - Attempt that references the requested photo.
         * @param photoId - Retained photo identity.
         * @param signal - Cancellation while resolving the Session or reading the image.
         * @returns Base64-encoded original bytes and their media type; missing or foreign photos reject.
         */
        async examImage(sessionId, attemptId, photoId, signal) {
            return handleExamImage(this.rpc(), sessionId, attemptId, photoId, signal);
        }
        /** Read only original images referenced by the chosen intake.
         * @param sessionId - Authorized main Session.
         * @param batchId - Owning intake identity.
         * @param pageId - Retained source page identity.
         * @param signal - Cancellation while resolving the Session.
         * @returns Bounded base64 original and media type; missing sources reject.
         */
        async mistakeImage(sessionId, batchId, pageId, signal) {
            return handleMistakeImage(this.rpc(), sessionId, batchId, pageId, signal);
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
            return handleMistakePreview(this.rpc(), sessionId, batchId, pageId, sha256, signal);
        }
        /**
         * Admit a compact panel intent as an ordinary native user message.
         * @param sessionId - Authorized main Session.
         * @param request - Stable request identity and bounded panel intent.
         * @param signal - Cancellation before admission.
         * @returns Admission only; the skill generates the admitted course.
         */
        async submitIntent(sessionId, request, signal) {
            return handleSubmitIntent(this.rpc(), sessionId, request, signal);
        }
        /** Start tutoring in the authorized conversation using the selected, verified material.
         * @param sessionId - Main Student session that receives the message.
         * @param selection - Confirmed source and the revision seen by the learner.
         * @param requestId - Stable identity reused after an uncertain admission.
         * @param signal - Cancels preparation before the message enters the conversation.
         * @returns Admission to the conversation. Tutoring proceeds in the normal Agent turn.
         */
        async startTutoring(sessionId, selection, requestId, signal) {
            return handleStartTutoring(this.rpc(), sessionId, selection, requestId, signal);
        }
        /** Recognize one reviewed sentence locally, without admitting an answer or generating a grade.
         * @param sessionId - Authorized original listening session.
         * @param answer - Recording and exact reviewed sentence identity.
         * @param signal - Cancels local work; shutdown and timeout also cancel.
         * @returns Reference text and an unreviewed recognition draft.
         */
        async checkReading(sessionId, answer, signal) {
            return handleCheckReading(this.rpc(), sessionId, answer, signal);
        }
        /** Admit an actual practice answer to the same authorized conversation.
         * @param sessionId - Main learning session containing the source.
         * @param answer - Learner text and optional recording.
         * @param requestId - Stable identity reused for retries of this input.
         * @param signal - Cancels preparation before admission.
         * @returns Native admission; repeated requests do not create another answer.
         */
        async answerTutoring(sessionId, answer, requestId, signal) {
            return handleAnswerTutoring(this.rpc(), sessionId, answer, requestId, signal);
        }
        /** Zero-wait local practice operations: prepare verified items, record real attempts, check local reading, or prefetch a mistake variant.
         * @param sessionId - Authorized main learning session.
         * @param request - Validated practice command.
         * @param signal - Cancels reads, local recognition, or background prefetching.
         * @returns Prepared payload, persisted attempt receipt, prefetched variant, or local recognition draft.
         */
        async practice(sessionId, request, signal) {
            return handlePractice(this.rpc(), sessionId, request, signal);
        }
        /** Read, extract or mutate protected vocabulary entries with idempotent retry receipts.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Read, extract, add, batch, update or remove command; mutations carry a request ID and revision.
         * @param signal - Cancellation while resolving the Session or validating a textbook source.
         * @returns Matching entries, the saved entry or a removal receipt; stale sources and revisions reject.
         */
        async vocabulary(sessionId, request, signal) {
            return handleVocabulary(this.rpc(), sessionId, request, signal);
        }
        /** Read or mutate protected Chinese wordbook entries separately from English vocabulary.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Validated Chinese wordbook read, extraction or idempotent mutation.
         * @param signal - Cancels reads before committing.
         * @returns Current entries, extracted candidates or one updated entry.
         */
        async chineseWordbook(sessionId, request, signal) {
            return handleChineseWordbook(this.rpc(), sessionId, request, signal);
        }
        /** Read or mutate protected math formula and method notebook entries separately from language wordbooks.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Validated math notebook read, extraction or idempotent mutation.
         * @param signal - Cancels reads before committing.
         * @returns Current entries, extracted candidates or one updated entry.
         */
        async mathNotebook(sessionId, request, signal) {
            return handleMathNotebook(this.rpc(), sessionId, request, signal);
        }
        /**
         * Read a shared validated Student projection without activating an absent Agent.
         * @param sessionId - native Session identity resolved through the registered main Agent lookup.
         * @param request - shared projection selector; it never names a learning block as a Session.
         * @param signal - complete source and filesystem read cancellation.
         * @returns current bounded projection. Read failures are reported by the watch stream.
         */
        async query(sessionId, request, signal) {
            return handleQuery(this.rpc(), sessionId, request, signal);
        }
        /**
         * Follow current files and time thresholds; unchanged version/cut/projection tokens produce no frame.
         * @param sessionId - native Session identity; every read requires a registered main Agent.
         * @param request - shared bounded projection selector.
         * @param signal - cancellation stops reads and the owned refresh timer.
         * @returns an initial snapshot and later changes or recoverable read-failure frames.
         */
        async *watch(sessionId, request, signal) {
            yield* handleWatch(this.rpc(), sessionId, request, signal);
        }
        /** Run a course operation within the authorized main Session; reads do not mutate storage.
         * @param sessionId - Authorized original main Session.
         * @param command - Validated business intent and saved identity.
         * @param signal - Cancellation before publication.
         * @returns Persisted operation result or read projection.
         */
        async course(sessionId, command, signal) {
            return handleCourse(this.rpc(), sessionId, command, signal);
        }
        /** Read or review a transcript for one demonstration recording.
         * @param sessionId - Authorized main Session.
         * @param command - Recording identity and observed transcript revision.
         * @param signal - Cancellation signal.
         * @returns The latest transcript, or null when no draft exists.
         */
        async learningTranscript(sessionId, command, signal) {
            return handleLearningTranscript(this.rpc(), sessionId, command, signal);
        }
        /** Confirm admission without resubmitting a browser draft.
         * @param sessionId - Original authorized session.
         * @param requestId - Browser-retained submission identity.
         * @param signal - Cancels the session lookup.
         * @returns Whether the bounded native receipt projection contains the request.
         */
        async tutoringReceipt(sessionId, requestId, signal) {
            return handleTutoringReceipt(this.rpc(), sessionId, requestId, signal);
        }
        /** Read recent native learning messages from authorized sessions in this workspace.
         * @param sessionId - Main session selecting the workspace.
         * @param signal - Cancels session preparation.
         * @returns Recent excerpts and readable legacy session links, without inferred outcomes.
         */
        async recentLearning(sessionId, signal) {
            return handleRecentLearning(this.rpc(), sessionId, signal);
        }
        /** Suggest evidence-backed links without saving or confirming a question.
         * @param sessionId - Authorized learning session.
         * @param question - Current editor content to match.
         * @param revision - Observed question revision, zero for a new manual question.
         * @param signal - Cancels candidate reads and model work.
         * @returns At most three suggestions, each quoting supplied textbook text.
         */
        async suggestMistakeLinks(sessionId, question, revision, signal) {
            return handleSuggestMistakeLinks(this.rpc(), sessionId, question, revision, signal);
        }
        /** Batch-diagnose confirmed mistakes against current textbook concepts without mutating storage.
         * @param sessionId - Authorized learning session.
         * @param request - Start, inspect or stop the workspace's background diagnosis.
         * @param signal - Cancels only this Remote request; started model work belongs to the Host.
         * @returns The current job snapshot, or undefined when no job exists yet.
         */
        async diagnoseMistakes(sessionId, request, signal) {
            return handleDiagnoseMistakes(this.rpc(), sessionId, request, signal);
        }
    };
})();
export { StudentRemote };
export default StudentRemote;
//# sourceMappingURL=remote-service.js.map