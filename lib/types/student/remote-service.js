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
import { conceptOptions, entryConcepts, sameConcept } from "./exams/dictation-sources.js";
import { currentSource } from "./notebooks/sources.js";
import { speechConfig, speechLanguage } from "./knowledge/speech-config.js";
import { synthesizeCompanionSpeech } from "./tts/service.js";
import { renderExplainerMp4 } from "./video/service.js";
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { readingText } from "./tutoring/reading.js";
import { transcribe } from "./knowledge/transcribe.js";
import { assist } from "./tutoring/assist.js";
import { resolveStudyModel } from "./fast-model/service.js";
import { linkCandidates, parseSuggestions } from "./mistakes/suggestions.js";
import { buildSubjectConceptCatalog, parseBatchDiagnosis, subjectErrorTags } from "./mistakes/diagnosis.js";
import { knowledgeLinks } from "./knowledge/links.js";
import { mistakeSchema, mistakeLinkKey } from "./mistakes/schema.js";
import { tutoringAnswerSchema, tutoringAnswerContent, listeningSource, recitationSource } from "./tutoring/answer.js";
import { splitChinesePassages, splitEnglishPassages } from "./tutoring/recitation.js";
import { tutoringSelectionSchema } from "./tutoring/schema.js";
import { tutoringMaterial } from "./tutoring/material.js";
import { learningSessions } from "./learning-sessions.js";
import { isStudentTaskSession } from "./task-session.js";
import { transcriptCommandSchema } from "./knowledge/transcript.js";
import { lessonSchema, interactiveLessonsView } from "./openmaic.js";
import { admitCourse, courseOperation } from "./records/courses.js";
import { canonical } from "./learning/shared.js";
import { panelIntentSchema, panelDisplay } from "./panel-intent.js";
import { chineseDictationPaperRequestSchema, englishDictationPaperRequestSchema, examCommandSchema, examGenerationSchema, mistakeExamRequestSchema } from "./exams/schema.js";
import { buildChineseDictationDraft } from "./exams/chinese-dictation.js";
import { buildEnglishDictationDraft } from "./exams/english-dictation.js";
import { buildMistakeRedoDraft, generateMistakeVariantDraft } from "./exams/mistake-paper.js";
import { recognizeExam } from "./exams/recognize.js";
import { commandSchema as workbookCommand } from "./workbooks/schema.js";
import { cadenceCommandSchema, cadencePaperRequestSchema } from "./cadence/schema.js";
import { calendarWindows } from "./cadence/derive.js";
import { buildCadenceReviewPaper } from "./cadence/paper.js";
import { readingCommandSchema } from "./reading/schema.js";
import { recommendBooksForGrade } from "./reading/catalog.js";
import { parseImportedReadingFile } from "./reading/parse.js";
import { resolveFeedbackScope } from "./profile/tool.js";
import { practiceCommandSchema } from "./practice/schema.js";
import { prepareLocalPractice } from "./practice/prepare.js";
import { resolvePracticeRecord } from "./practice/resolve.js";
import { PracticeVariantPrefetcher } from "./practice/prefetch.js";
import { generateExamQuestions } from "./exams/generate.js";
import { readKnowledge, selectedGenerationScope } from "./knowledge/read.js";
import { audioUploadSchema } from "./knowledge/audio-schema.js";
import { extractVocabularyFromMarkdown } from "./vocabulary/extract.js";
import { normalizeVocabularyTerm, vocabularyCommandSchema } from "./vocabulary/schema.js";
import { extractChineseWordsFromMarkdown } from "./chinese-wordbook/extract.js";
import { chineseWordCommandSchema, normalizeChineseTerm } from "./chinese-wordbook/schema.js";
import { extractMathNotebookFromConcepts, extractMathNotebookFromMarkdown } from "./math-notebook/extract.js";
import { mathNotebookCommandSchema, normalizeMathNotebookTitle } from "./math-notebook/schema.js";
import { selectedKnowledgeLesson } from "./knowledge/read.js";
/** Student Remote methods retain native Session authorization and shared official-file ownership. */
import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import z from '@deepseek-ai/schemastery';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { z as jsonSchema } from 'zod';
import { Remote, RemoteError, TypertRemoteService, principalOf } from '@deepseek-ai/dsh-typert-protocol';
import { workspaceStudyFiles } from "./files/application.js";
import { TextbookStore } from "./textbooks/store.js";
/** Host owner for the generated student Remote namespace. */
let StudentRemote = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _synthesizeSpeech_decorators;
    let _renderExplainerMp4_decorators;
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
    let _examPair_decorators;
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
            _textbookPair_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookDevices_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookUpload_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookAudioUpload_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookAudioRemove_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _textbookImage_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakes_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _mistakePair_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            _examPair_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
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
            __esDecorate(this, null, _textbookPair_decorators, { kind: "method", name: "textbookPair", static: false, private: false, access: { has: obj => "textbookPair" in obj, get: obj => obj.textbookPair }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookDevices_decorators, { kind: "method", name: "textbookDevices", static: false, private: false, access: { has: obj => "textbookDevices" in obj, get: obj => obj.textbookDevices }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookUpload_decorators, { kind: "method", name: "textbookUpload", static: false, private: false, access: { has: obj => "textbookUpload" in obj, get: obj => obj.textbookUpload }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookAudioUpload_decorators, { kind: "method", name: "textbookAudioUpload", static: false, private: false, access: { has: obj => "textbookAudioUpload" in obj, get: obj => obj.textbookAudioUpload }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookAudioRemove_decorators, { kind: "method", name: "textbookAudioRemove", static: false, private: false, access: { has: obj => "textbookAudioRemove" in obj, get: obj => obj.textbookAudioRemove }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _textbookImage_decorators, { kind: "method", name: "textbookImage", static: false, private: false, access: { has: obj => "textbookImage" in obj, get: obj => obj.textbookImage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakes_decorators, { kind: "method", name: "mistakes", static: false, private: false, access: { has: obj => "mistakes" in obj, get: obj => obj.mistakes }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mistakePair_decorators, { kind: "method", name: "mistakePair", static: false, private: false, access: { has: obj => "mistakePair" in obj, get: obj => obj.mistakePair }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _examPair_decorators, { kind: "method", name: "examPair", static: false, private: false, access: { has: obj => "examPair" in obj, get: obj => obj.examPair }, metadata: _metadata }, null, _instanceExtraInitializers);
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
        config = __runInitializers(this, _instanceExtraInitializers);
        panelIntents = new WeakMap();
        assistance = new Map();
        shutdown = new AbortController();
        jobs = new Set();
        variantPrefetcher = new PracticeVariantPrefetcher();
        static inject = ['typert', 'sessionQuery', 'agents', 'remoteAccess', 'studentTextbooks', 'studentMistakes', 'sessions', 'fs', 'studentRecent', 'studentRecords', 'sessionTitle', 'credentials', 'attachments'];
        static Config = z.object({ refreshIntervalMs: z.number().step(1).min(1).max(2_147_483_647).default(3000), maxWireBytes: z.number().step(1).min(1024).default(1_048_576), speech: speechConfig.default({}), assistanceTimeoutMs: z.number().step(1).min(1000).max(600000).default(120000) });
        /**
         * @param ctx - Host services containing authorized native Agent lookups.
         * @param config - validated refresh interval and complete wire-response limit.
         */
        constructor(ctx, config) {
            super(ctx, 'student');
            this.config = config;
            ctx.effect(() => async () => { this.shutdown.abort(); await this.variantPrefetcher.dispose(); await Promise.allSettled([...this.jobs]); }, 'student: material assistance');
        }
        /** Synthesize short spoken guidance for the learning companion using configured local/browser/external policy.
         * @param sessionId - Authorized main Session identity.
         * @param request - Companion text, optional language, voice and playback speed.
         * @param signal - Cancels in-flight local or external TTS synthesis.
         * @returns Either base64 audio bytes for real-time lip-sync or browser-TTS delegation.
         */
        async synthesizeSpeech(sessionId, request, signal) {
            signal.throwIfAborted();
            const live = this.ctx.sessions.get(sessionId)?.header;
            const header = live ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header;
            if (!header || header.parentSession || header.origin === 'subagent')
                throw new RemoteError('student/main-session-required', '请选择一个学习会话', {});
            const lifetime = AbortSignal.any([signal, this.shutdown.signal]);
            const liveConfig = this.ctx.get('studentTts')?.config;
            return synthesizeCompanionSpeech({
                ...(liveConfig ? { config: liveConfig } : {}),
                request,
                signal: lifetime,
                ffmpegPath: this.config.speech?.ffmpegPath ?? 'ffmpeg',
                resolveApiKey: async (ref) => {
                    const resolved = await this.ctx.credentials.resolve(credentialRef(ref));
                    if (typeof resolved === 'string')
                        return resolved;
                    return resolved && typeof resolved === 'object' && 'value' in resolved && typeof resolved.value === 'string' ? resolved.value : '';
                },
            });
        }
        /** Render a HyperFrames-compatible study explainer into a local MP4 video with optional Student TTS narration.
         * @param sessionId - Authorized main Session identity owning the workspace.
         * @param request - Validated explainer HTML, title, fps, and audio/save options.
         * @param signal - Cancels headless browser capture or FFmpeg muxing.
         * @returns Encoded MP4 metadata, workspace relative path when saved, and inline base64 when under the wire cap.
         */
        async renderExplainerMp4(sessionId, request, signal) {
            signal.throwIfAborted();
            const live = this.ctx.sessions.get(sessionId)?.header;
            const header = live ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header;
            if (!header?.cwd || header.parentSession || header.origin === 'subagent') {
                throw new RemoteError('student/main-session-required', '请选择一个学习工作区后再导出视频', {});
            }
            const lifetime = AbortSignal.any([signal, this.shutdown.signal]);
            const liveConfig = this.ctx.get('studentTts')?.config;
            const ffmpegPath = this.config.speech?.ffmpegPath ?? 'ffmpeg';
            const work = renderExplainerMp4({
                request,
                workspaceDir: header.cwd,
                ffmpegPath,
                signal: lifetime,
                synthesizeSpeech: (ttsReq, ttsSignal) => synthesizeCompanionSpeech({
                    ...(liveConfig ? { config: liveConfig } : {}),
                    request: ttsReq,
                    signal: ttsSignal,
                    ffmpegPath,
                    resolveApiKey: async (ref) => {
                        const resolved = await this.ctx.credentials.resolve(credentialRef(ref));
                        if (typeof resolved === 'string')
                            return resolved;
                        return resolved && typeof resolved === 'object' && 'value' in resolved && typeof resolved.value === 'string' ? resolved.value : '';
                    },
                }),
            });
            this.jobs.add(work);
            try {
                return await work;
            }
            catch (error) {
                if (error instanceof RemoteError)
                    throw error;
                throw new RemoteError('gateway/bad-request', error instanceof Error ? error.message : '本地导出 MP4 失败', {});
            }
            finally {
                this.jobs.delete(work);
            }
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
                const bytes = await records.audio.bytesAsync(recording);
                return { kind: 'audio', data: bytes.toString('base64'), mediaType: recording.mediaType };
            }
            const value = await readKnowledge(cwd, records?.files(files) ?? files, request, signal);
            if (value.kind === 'catalog') {
                const coursesByBook = records?.chapterCoursesByBook();
                for (const book of value.books) {
                    book.courses = coursesByBook?.get(book.book.id) ?? [];
                    book.audio = records?.audio.list(book.book.id) ?? [];
                    book.transcripts = Object.fromEntries((book.audio ?? []).map(item => [item.id, records.audio.transcriptSummary(item.id, item.sha256)]));
                }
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
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new Error('Read the textbook catalog before importing audio.');
            const { lesson } = selectedKnowledgeLesson(catalog.books, input);
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                const store = records.ensure({ agent, signal });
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
            return this.ctx.studentTextbooks.pair(await this.textbookAgent(sessionId, signal), { mistakes: true });
        }
        /** Create a short-lived grant for paper-attempt uploads in this workspace.
         * @param sessionId - Authorized main Session whose workspace owns the paper attempts.
         * @param signal - Cancellation while resolving the Session.
         * @returns Pairing credentials scoped to exam uploads in this workspace.
         */
        async examPair(sessionId, signal) {
            return this.ctx.studentTextbooks.pair(await this.textbookAgent(sessionId, signal), { exams: true });
        }
        /** Read, transcribe or review workbook pages for the active learner and term.
         * @param sessionId - Authorized main session.
         * @param request - Page operation with the revision observed by the caller.
         * @param signal - Cancels catalog reads and model work.
         * @returns A scoped directory, selected page or image.
         */
        async workbooks(sessionId, request, signal) {
            const c = workbookCommand.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            const store = records.ensure({ agent, signal }), owner = JSON.stringify(store.courseOwner());
            const check = () => {
                signal.throwIfAborted();
                if (JSON.stringify(store.courseOwner()) !== owner)
                    throw new Error('学习档案已变化，请刷新');
            };
            if (c.action === 'plan' || c.action === 'queue') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                if (catalog.kind !== 'catalog')
                    throw new Error('请先读取教材目录');
                const listed = await records.run(workspace, async () => store.workbooks.command(owner, sessionId, { action: 'list' }, catalog.books));
                const workbook = listed.books?.find(value => value.id === c.workbookId && !value.archived);
                const candidates = listed.pages?.filter(page => page.workbookId === c.workbookId) ?? [];
                if (!workbook || new Set(c.pageIds).size !== c.pageIds.length || c.pageIds.some(id => !candidates.some(page => page.id === id)))
                    throw new Error('所选照片不属于当前练习册');
                const index = catalog.books.find(value => value.book.id === workbook.bookId && value.book.enabled !== false && value.book.subject === workbook.subject && value.indexState === 'current');
                if (!index?.index)
                    throw new Error('请先确认当前教材目录');
                if (c.action === 'plan')
                    return { plan: this.ctx.studentTextbooks.workbookPlan(agent, c.pageIds, c.kind) };
                if (c.indexHash !== index.index.review.candidateSha256)
                    throw new Error('教材目录已变化，请刷新后重新选择');
                const plan = this.ctx.studentTextbooks.workbookPlan(agent, c.pageIds, c.kind);
                if (!plan.configured)
                    throw new Error('需先选择视觉模型，并配置 Jev API Key 和可用审核预算');
                const pages = candidates.filter(page => c.pageIds.includes(page.id));
                if (pages.some(page => page.state !== 'photo' || page.total || page.done))
                    throw new Error('所选页已有识别或作答内容，请只选择未处理照片');
                await records.run(workspace, async () => {
                    const selected = pages.map(summary => store.workbooks.page(owner, summary.id));
                    const items = selected.map(page => {
                        const intake = store.workbooks.intake.get(page), org = intake.organization;
                        if (intake.pageRevision !== page.revision)
                            throw new Error('所选页已更新，请刷新');
                        if (c.kind === 'organize' && !intake.preflight)
                            throw new Error('请先运行免费本地预检');
                        const unresolved = [...(org?.issues ?? []), ...(intake.preflight?.warnings.length ? ['quality'] : []), ...(intake.preflight?.duplicateOf ? ['duplicate'] : [])];
                        if (c.kind === 'transcribe' && (intake.approval === 'pending' || intake.pageRevision !== page.revision || !org || !['practice', 'test'].includes(org.role) || !!org.duplicateOf || !org.lessons.length || !org.printedPage || unresolved.some(issue => !intake.acceptedIssues.includes(issue)) || intake.indexHash !== c.indexHash))
                            throw new Error('精转写前，请先完成页码、重复、异常和课文关联核对');
                        return { pageId: page.id, revision: page.revision, phase: 'queued', message: '' };
                    });
                    const job = { id: c.requestId, workbookId: c.workbookId, owner, sessionId, kind: c.kind, state: 'queued', model: resolveStudyModel(this.ctx, agent, 'vision') ?? { provider: '', model: '' }, indexHash: c.indexHash, retryUncertain: c.retryUncertain, createdAt: Date.now(), message: '', items };
                    const prior = store.workbooks.intake.jobs(owner).find(value => value.id === job.id);
                    if (prior) {
                        const identity = (value) => JSON.stringify({ workbookId: value.workbookId, owner: value.owner, sessionId: value.sessionId, kind: value.kind, model: value.model, indexHash: value.indexHash, items: value.items.map(item => [item.pageId, item.revision]) });
                        if (identity(prior) !== identity(job))
                            throw new Error('处理请求编号已被使用');
                        return;
                    }
                    store.workbooks.intake.saveJob(job);
                });
                this.ctx.studentTextbooks.wakeWorkbooks(agent);
                return records.run(workspace, async () => store.workbooks.command(owner, sessionId, { action: 'list' }, catalog.books));
            }
            if (c.action === 'pause' || c.action === 'resume') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                if (catalog.kind !== 'catalog')
                    throw new Error('无法读取教材目录');
                const job = await records.run(workspace, async () => {
                    const current = store.workbooks.intake.jobs(owner).find(value => value.id === c.jobId && value.workbookId === c.workbookId);
                    if (!current)
                        throw new Error('找不到处理任务');
                    if (c.action === 'pause')
                        return store.workbooks.intake.saveJob({ ...current, state: 'paused', message: '已暂停' });
                    if (!['paused', 'failed'].includes(current.state))
                        throw new Error('当前任务不能恢复');
                    if (current.items.some(item => ['blocked', 'running'].includes(item.phase)) && !c.retryUncertain)
                        throw new Error('有未返回的模型调用；确认可能再次计费后再重试');
                    return store.workbooks.intake.saveJob({ ...current, state: 'queued', retryUncertain: c.retryUncertain, message: '', items: current.items.map(item => ['blocked', 'failed', 'running'].includes(item.phase) ? { ...item, phase: 'queued', message: '' } : item) });
                });
                if (c.action === 'pause')
                    this.ctx.studentTextbooks.pauseWorkbook(job.id);
                else
                    this.ctx.studentTextbooks.wakeWorkbooks(agent);
                return records.run(workspace, async () => store.workbooks.command(owner, sessionId, { action: 'list' }, catalog.books));
            }
            if (c.action === 'recognize')
                throw new Error('逐页转写已并入可暂停的批量任务，请先核对页面整理，再查看费用计划并启动');
            const catalog = ['image', 'page', 'archive'].includes(c.action) ? undefined : await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            return records.run(workspace, async () => {
                check();
                return store.workbooks.command(owner, sessionId, c, catalog?.kind === 'catalog' ? catalog.books : []);
            });
        }
        /** Read or mutate Study papers and attempts in the authorized workspace.
         * @param sessionId - Authorized main Session that owns the workspace records.
         * @param request - Validated read or mutation, including request IDs and revisions for writes.
         * @param signal - Cancellation while resolving the Session or before returning the result.
         * @returns The requested paper data, attempt state, hint receipt or updated record.
         */
        async exams(sessionId, request, signal) {
            const command = examCommandSchema.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            return records.run(workspace, async () => {
                const store = records.ensure({ agent, signal }), owner = store.courseOwner();
                if (command.action === 'save-draft' || command.action === 'seal') {
                    const version = command.action === 'save-draft' ? command.version : store.exams.getVersion(command.versionId, JSON.stringify(owner)).version;
                    const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                    if (catalog.kind !== 'catalog')
                        throw new RemoteError('gateway/bad-request', '请先读取教材目录', {});
                    const book = catalog.books.find(item => item.book.id === version.bookId);
                    if (!book?.index || book.indexState !== 'current')
                        throw new RemoteError('gateway/bad-request', '教材目录已变化或尚未确认，请刷新后选择知识点', {});
                    for (const question of version.questions) {
                        const bindings = [question.audio, question.audioPrompt?.kind === 'recording' ? question.audioPrompt : undefined];
                        for (const binding of bindings)
                            if (binding && !book.audio?.some(audio => audio.id === binding.audioId && audio.sha256 === binding.sha256)) {
                                throw new RemoteError('gateway/bad-request', '听力音频已变化或不属于当前教材，请重新绑定', {});
                            }
                    }
                    const options = conceptOptions(book, version.subject);
                    for (const question of version.questions)
                        for (const reference of question.concepts) {
                            if (question.chineseSheet || question.englishSheet) {
                                const subject = question.chineseSheet ? 'chinese' : 'english';
                                const entryId = question.chineseSheet?.wordbookEntryId ?? question.englishSheet?.wordbookEntryId;
                                const notebook = subject === 'chinese' ? store.chineseWordbook : store.vocabulary;
                                const entry = entryId && notebook.byIds(JSON.stringify(owner), [entryId])[0];
                                const allowed = entryId ? entry ? entryConcepts(book, subject, entry, reference.lessonId) : [] : options;
                                if (subject !== version.subject || !allowed.some(option => sameConcept(option, reference))) {
                                    throw new RemoteError('gateway/bad-request', '听写题来源已变化，请逐题重新关联当前课页的知识点', {});
                                }
                                continue;
                            }
                            const concept = reference.bookId === book.book.id && reference.indexSha256 === book.index.review.candidateSha256
                                ? book.index.concepts.find(item => item.id === reference.conceptId && item.name === reference.conceptTitle)
                                : undefined;
                            const source = concept?.sources.find(item => item.lessonId === reference.lessonId && (!reference.pageId || item.pageId === reference.pageId));
                            const page = source && book.pages.find(item => item.id === source.pageId);
                            if (!concept || !source || reference.pageId && source.pageId !== reference.pageId || reference.contentSha256 && page?.contentSha256 !== reference.contentSha256) {
                                throw new RemoteError('gateway/bad-request', '题目知识点或教材版本已变化，请重新关联后保存', {});
                            }
                            reference.pageId = source.pageId;
                            reference.contentSha256 = page?.contentSha256;
                        }
                }
                const result = store.exams.command(JSON.stringify(owner), owner.learnerId, owner.termId, sessionId, sessionId, command);
                signal.throwIfAborted();
                return this.wire(command.action === 'list' || 'id' in result ? { ...result, workspaceId: createHash('sha256').update(workspace).digest('hex') } : result);
            });
        }
        /** Generate a reviewable draft from exact, currently confirmed textbook sources.
         * @param sessionId - Authorized main Session whose selected model generates the questions.
         * @param request - Idempotent request tied to the current textbook index and selected concepts.
         * @param signal - Cancellation for source reads and model generation.
         * @returns The persisted draft receipt, or the original receipt for a completed retry.
         */
        async generateExam(sessionId, request, signal) {
            const input = examGenerationSchema.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd, owner = records.current(workspace).courseOwner(), ownerKey = JSON.stringify(owner);
            const inputHash = createHash('sha256').update(canonical({ owner, input })).digest('hex');
            const store = records.ensure({ agent, signal });
            const prior = await records.run(workspace, async () => store.exams.beginGeneration(input.requestId, inputHash));
            if (prior)
                return prior;
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先读取教材目录', {});
            const book = catalog.books.find(item => item.book.id === input.bookId);
            if (!book?.index || book.indexState !== 'current' || book.book.enabled === false || book.book.subject !== input.subject || book.index.review.candidateSha256 !== input.indexSha256)
                throw new RemoteError('gateway/bad-request', '教材目录已变化或尚未确认，请刷新后重新选择', {});
            const lessons = input.lessonIds.map(id => book.index.lessons.find(lesson => lesson.id === id && !lesson.supplemental)).filter((value) => !!value);
            if (lessons.length !== input.lessonIds.length)
                throw new RemoteError('gateway/bad-request', '所选课文不属于当前教材目录', {});
            const sources = input.conceptIds.map(id => {
                const concept = book.index.concepts.find(row => row.id === id);
                const source = concept?.sources.find(row => input.lessonIds.includes(row.lessonId));
                const page = source && book.pages.find(row => row.id === source.pageId && row.status === 'confirmed' && row.hasContent);
                if (!concept || !source || !page?.contentSha256)
                    throw new RemoteError('gateway/bad-request', '知识点或来源页面已变化，请重新选择', {});
                return { concept, source, page };
            });
            const pageIds = [...new Set(sources.map(row => row.page.id))];
            if (pageIds.length > 20)
                throw new RemoteError('gateway/bad-request', '一次出卷最多选择 20 页课文', {});
            const pageText = new Map();
            let byteCount = 0;
            for (const pageId of pageIds) {
                const page = book.pages.find(row => row.id === pageId);
                const reply = await this.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal);
                if (reply.kind !== 'page' || !reply.page.content)
                    throw new RemoteError('gateway/bad-request', '课文内容无法读取，请刷新知识库', {});
                byteCount += Buffer.byteLength(reply.markdown);
                if (byteCount > 120_000)
                    throw new RemoteError('gateway/bad-request', '所选课文内容较多，请缩小出卷范围', {});
                pageText.set(pageId, reply.markdown);
            }
            const materials = sources.map(({ concept, source, page }) => ({
                reference: { bookId: input.bookId, indexSha256: input.indexSha256, conceptId: concept.id, conceptTitle: concept.name, lessonId: source.lessonId, pageId: page.id, contentSha256: page.contentSha256 },
                definition: concept.definition, example: concept.example, text: pageText.get(page.id),
            }));
            const model = resolveStudyModel(this.ctx, agent, 'exam');
            if (!model)
                throw new RemoteError('gateway/bad-request', '请先为 Student 选择出卷模型', {});
            signal.throwIfAborted();
            const reserved = await records.run(workspace, async () => store.exams.reserveGeneration(input.requestId, inputHash));
            if (reserved)
                return reserved;
            const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.config.assistanceTimeoutMs ?? 120_000)]);
            const learnerGrade = store.learningProfile.read(ownerKey).fields.grade;
            const task = generateExamQuestions(this.ctx, agent, input, materials, this.config.assistanceTimeoutMs ?? 120_000, lifetime, learnerGrade);
            this.jobs.add(task);
            try {
                const { questions, passages } = await task;
                const version = { paperId: input.paperId, title: input.title, subject: input.subject, bookId: input.bookId, firstMode: input.firstMode, scopeTitle: input.scopeTitle, rules: input.rules, ...(passages?.length ? { passages } : {}), questions, totalPoints: input.totalPoints };
                return await records.run(workspace, async () => store.exams.commitGeneratedDraft(ownerKey, input.requestId, inputHash, version));
            }
            catch (error) {
                await records.run(workspace, async () => store.exams.failGeneration(input.requestId)).catch(() => undefined);
                throw error;
            }
            finally {
                this.jobs.delete(task);
            }
        }
        /** Deterministically list confirmed Chinese lesson sentences for parent-selected recitation sheets.
         * @param sessionId - Authorized main Session.
         * @param bookId - Confirmed Chinese textbook ID.
         * @param lessonId - Lesson ID inside the current index.
         * @param signal - Cancellation for textbook page reads.
         * @returns Ordered deterministic segments stripped of supplementary tables.
         */
        async chineseLessonPassages(sessionId, bookId, lessonId, signal) {
            await this.textbookAgent(sessionId, signal);
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先读取教材目录', {});
            const book = catalog.books.find(item => item.book.id === bookId);
            if (!book?.index || book.indexState !== 'current' || book.book.enabled === false || book.book.subject !== 'chinese')
                throw new RemoteError('gateway/bad-request', '请选择已启用的语文课本', {});
            const lesson = book.index.lessons.find(item => item.id === lessonId && !item.supplemental);
            if (!lesson)
                throw new RemoteError('gateway/bad-request', '课文不存在', {});
            const texts = [];
            for (const pageId of lesson.pageIds) {
                const page = book.pages.find(item => item.id === pageId && item.status === 'confirmed' && item.hasContent);
                if (!page)
                    throw new RemoteError('gateway/bad-request', '请先完成本课全部课页校对', {});
                const reply = await this.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal);
                if (reply.kind !== 'page' || !reply.markdown)
                    throw new RemoteError('gateway/bad-request', '课文内容无法读取，请刷新知识库', {});
                texts.push(reply.markdown);
            }
            return splitChinesePassages(texts);
        }
        /** Deterministically create an editable Chinese dictation or recitation paper draft without calling a model.
         * @param sessionId - Authorized main Session.
         * @param request - Selected Chinese wordbook entries or confirmed lesson sentences and print grid style.
         * @param signal - Cancellation before saving the draft.
         * @returns The saved draft receipt, idempotent by requestId.
         */
        async createChineseDictationPaper(sessionId, request, signal) {
            const input = chineseDictationPaperRequestSchema.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd, owner = records.current(workspace).courseOwner(), ownerKey = JSON.stringify(owner);
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先读取教材目录', {});
            const book = catalog.books.find(item => item.book.id === input.bookId);
            if (!book?.index || book.indexState !== 'current' || book.book.enabled === false || book.book.subject !== 'chinese' || book.index.review.candidateSha256 !== input.indexSha256)
                throw new RemoteError('gateway/bad-request', '语文教材目录已变化或尚未确认，请刷新后重新选择', {});
            const lesson = book.index.lessons.find(item => item.id === input.lessonId && !item.supplemental);
            if (!lesson)
                throw new RemoteError('gateway/bad-request', '所选课文不属于当前教材目录', {});
            const examConcept = conceptOptions(book, 'chinese').find(item => item.lessonId === lesson.id);
            if (!examConcept)
                throw new RemoteError('gateway/bad-request', '所选课文暂无已审核知识点或已确认课页', {});
            let version;
            if (input.source === 'wordbook') {
                const entries = await records.run(workspace, async () => records.current(workspace).chineseWordbook.byIds(ownerKey, input.entryIds));
                if (entries.length !== input.entryIds.length)
                    throw new RemoteError('gateway/bad-request', '部分语文字词已移除，请刷新后重新选择', {});
                const bindings = new Map(entries.map(entry => {
                    const concept = entryConcepts(book, 'chinese', entry, lesson.id)[0];
                    if (!concept)
                        throw new RemoteError('gateway/bad-request', '条目「' + entry.term + '」缺少当前来源课页的知识点，请重新选择', {});
                    return [entry.id, concept];
                }));
                version = buildChineseDictationDraft(input, { scopeTitle: lesson.title, concept: examConcept, entryConcepts: bindings }, { entries });
            }
            else if (input.source === 'mistakes') {
                const mistakes = await records.run(workspace, async () => {
                    const current = records.current(workspace);
                    const chineseBatches = new Set(current.mistakes.batches().filter(b => b.subject === 'chinese').map(b => b.id));
                    const all = current.mistakes.questions().filter(q => q.confirmed && chineseBatches.has(q.batchId));
                    return input.mistakeIds.map(id => all.find(q => q.id === id)).filter((item) => !!item);
                });
                if (mistakes.length !== input.mistakeIds.length)
                    throw new RemoteError('gateway/bad-request', '部分语文错题已变化或未确认，请刷新后重新选择', {});
                version = buildChineseDictationDraft(input, { scopeTitle: lesson.title, concept: examConcept }, { mistakes });
            }
            else {
                const allSegments = await this.chineseLessonPassages(sessionId, book.book.id, lesson.id, signal);
                const segments = input.segmentIndexes.map(index => allSegments[index]).filter((item) => !!item);
                if (segments.length !== input.segmentIndexes.length)
                    throw new RemoteError('gateway/bad-request', '部分课文句子已变化，请刷新后重新选择', {});
                version = buildChineseDictationDraft(input, { scopeTitle: lesson.title, concept: examConcept }, { segments });
            }
            const result = await records.run(workspace, async () => {
                signal.throwIfAborted();
                const store = records.ensure({ agent, signal });
                return store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId: input.requestId, version });
            });
            if (!('version' in result))
                throw new RemoteError('gateway/bad-request', '无法保存听写试卷草稿', {});
            return result;
        }
        /** List confirmed Chinese mistakes with reference answers for deterministic retest dictation sheets.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param signal - Cancels store reads.
         * @returns Confirmed Chinese mistakes suitable for re-dictation or re-recitation.
         */
        async listChineseMistakes(sessionId, signal) {
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                const current = records.current(workspace);
                const chineseBatches = new Set(current.mistakes.batches().filter(b => b.subject === 'chinese').map(b => b.id));
                return current.mistakes.questions().filter(q => q.confirmed && chineseBatches.has(q.batchId) && q.reference.trim().length > 0);
            });
        }
        /** Deterministically create an editable English dictation or spelling paper draft without calling a model.
         * @param sessionId - Authorized main Session.
         * @param request - Selected English vocabulary entries or confirmed English mistakes and four-line/lined print style.
         * @param signal - Cancellation before saving the draft.
         * @returns The saved draft receipt, idempotent by requestId.
         */
        async createEnglishDictationPaper(sessionId, request, signal) {
            const input = englishDictationPaperRequestSchema.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd, owner = records.current(workspace).courseOwner(), ownerKey = JSON.stringify(owner);
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先读取教材目录', {});
            const book = catalog.books.find(item => item.book.id === input.bookId);
            if (!book?.index || book.indexState !== 'current' || book.book.enabled === false || book.book.subject !== 'english' || book.index.review.candidateSha256 !== input.indexSha256)
                throw new RemoteError('gateway/bad-request', '英语教材目录已变化或尚未确认，请刷新后重新选择', {});
            const lesson = book.index.lessons.find(item => item.id === input.lessonId && !item.supplemental);
            if (!lesson)
                throw new RemoteError('gateway/bad-request', '所选课文不属于当前教材目录', {});
            const examConcept = conceptOptions(book, 'english').find(item => item.lessonId === lesson.id);
            if (!examConcept)
                throw new RemoteError('gateway/bad-request', '所选课文暂无已审核知识点或已确认课页', {});
            let version;
            if (input.source === 'wordbook') {
                const entries = await records.run(workspace, async () => records.current(workspace).vocabulary.byIds(ownerKey, input.entryIds));
                if (entries.length !== input.entryIds.length)
                    throw new RemoteError('gateway/bad-request', '部分英语生词已移除，请刷新后重新选择', {});
                const bindings = new Map(entries.map(entry => {
                    const concept = entryConcepts(book, 'english', entry, lesson.id)[0];
                    if (!concept)
                        throw new RemoteError('gateway/bad-request', '条目「' + entry.term + '」缺少当前来源课页的知识点，请重新选择', {});
                    return [entry.id, concept];
                }));
                version = buildEnglishDictationDraft(input, { scopeTitle: lesson.title, concept: examConcept, entryConcepts: bindings }, { entries });
            }
            else {
                const mistakes = await records.run(workspace, async () => {
                    const current = records.current(workspace);
                    const englishBatches = new Set(current.mistakes.batches().filter(b => b.subject === 'english').map(b => b.id));
                    const all = current.mistakes.questions().filter(q => q.confirmed && englishBatches.has(q.batchId));
                    return input.mistakeIds.map(id => all.find(q => q.id === id)).filter((item) => !!item);
                });
                if (mistakes.length !== input.mistakeIds.length)
                    throw new RemoteError('gateway/bad-request', '部分英语错题已变化或未确认，请刷新后重新选择', {});
                version = buildEnglishDictationDraft(input, { scopeTitle: lesson.title, concept: examConcept }, { mistakes });
            }
            const result = await records.run(workspace, async () => {
                signal.throwIfAborted();
                const store = records.ensure({ agent, signal });
                return store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId: input.requestId, version });
            });
            if (!('version' in result))
                throw new RemoteError('gateway/bad-request', '无法保存英语听写试卷草稿', {});
            return result;
        }
        /** List confirmed English mistakes with reference answers for deterministic re-dictation sheets.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param signal - Cancels store reads.
         * @returns Confirmed English mistakes suitable for re-dictation.
         */
        async listEnglishMistakes(sessionId, signal) {
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                const current = records.current(workspace);
                const englishBatches = new Set(current.mistakes.batches().filter(b => b.subject === 'english').map(b => b.id));
                return current.mistakes.questions().filter(q => q.confirmed && englishBatches.has(q.batchId) && q.reference.trim().length > 0);
            });
        }
        /** Build a math or English mistake redo draft (zero-LLM) or transfer-variant consolidation draft for parent sealing.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Selected confirmed math or English mistakes and redo/variant mode.
         * @param signal - Cancels reads or variant generation.
         * @returns Editable ExamVersionReceipt saved as an unsealed draft.
         */
        async createMistakeExam(sessionId, request, signal) {
            const input = mistakeExamRequestSchema.parse(request);
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先刷新教材目录', {});
            const { owner, ownerKey, items, subject } = await records.run(workspace, async () => {
                const store = records.current(workspace), owner = store.courseOwner(), ownerKey = JSON.stringify(owner);
                const batches = new Map(store.mistakes.batches().map(batch => [batch.id, batch]));
                const firstRow = store.mistakes.row('question/' + input.mistakeIds[0]);
                if (!firstRow?.value)
                    throw new RemoteError('gateway/bad-request', '部分错题已移除，请刷新后重试', {});
                const firstBatch = batches.get(mistakeSchema.parse(firstRow.value).batchId);
                const targetSubject = firstBatch?.subject === 'english' ? 'english' : firstBatch?.subject === 'math' ? 'math' : undefined;
                if (!targetSubject)
                    throw new RemoteError('gateway/bad-request', '错题组卷仅支持数学或英语错题本中的题目', {});
                const subjectBooks = catalog.books.filter(book => book.book.subject === targetSubject && book.book.enabled !== false && book.indexState === 'current' && book.index);
                if (!subjectBooks.length)
                    throw new RemoteError('gateway/bad-request', targetSubject === 'english' ? '请先启用已确认的英语课本后再生成错题试卷' : '请先启用已确认的数学课本后再生成错题试卷', {});
                const fallbackBook = subjectBooks[0];
                const fallbackConcept = fallbackBook.index.concepts[0];
                const fallbackSource = fallbackConcept?.sources[0];
                const fallbackPage = fallbackBook.pages.find(p => p.id === fallbackSource?.pageId);
                if (!fallbackConcept || !fallbackSource)
                    throw new RemoteError('gateway/bad-request', targetSubject === 'english' ? '英语课本暂无已审核知识点' : '数学课本暂无已审核知识点', {});
                const resolved = [];
                let targetBookId;
                for (const mistakeId of input.mistakeIds) {
                    const row = store.mistakes.row('question/' + mistakeId);
                    if (!row?.value)
                        throw new RemoteError('gateway/bad-request', '部分错题已移除，请刷新后重试', {});
                    const question = mistakeSchema.parse(row.value);
                    if (!question.confirmed)
                        throw new RemoteError('gateway/bad-request', '只能从已确认的错题生成试卷', {});
                    const batch = batches.get(question.batchId);
                    if (batch?.subject !== targetSubject)
                        throw new RemoteError('gateway/bad-request', '同一份错题试卷须选择同一学科的错题', {});
                    let matchedConcept;
                    for (const link of question.links) {
                        const book = subjectBooks.find(b => b.book.id === link.bookId && (!targetBookId || b.book.id === targetBookId));
                        if (!book?.index)
                            continue;
                        const concept = book.index.concepts.find(c => c.id === link.conceptId) ?? book.index.concepts.find(c => c.sources.some(s => s.lessonId === link.lessonId || s.pageId === link.pageId)) ?? book.index.concepts[0];
                        const src = concept?.sources.find(s => s.pageId === link.pageId) ?? concept?.sources[0];
                        const page = book.pages.find(p => p.id === (src?.pageId ?? link.pageId));
                        if (concept && src) {
                            targetBookId ??= book.book.id;
                            matchedConcept = {
                                bookId: book.book.id, indexSha256: book.index.review.candidateSha256, lessonId: src.lessonId,
                                conceptId: concept.id, conceptTitle: concept.name,
                                ...(page?.id ? { pageId: page.id } : {}), ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
                            };
                            break;
                        }
                    }
                    if (!matchedConcept) {
                        const book = subjectBooks.find(b => b.book.id === targetBookId) ?? fallbackBook;
                        const concept = book.index.concepts[0], src = concept.sources[0], page = book.pages.find(p => p.id === src.pageId) ?? fallbackPage;
                        targetBookId ??= book.book.id;
                        matchedConcept = {
                            bookId: book.book.id, indexSha256: book.index.review.candidateSha256, lessonId: src.lessonId,
                            conceptId: concept.id, conceptTitle: concept.name,
                            ...(page?.id ? { pageId: page.id } : {}), ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
                        };
                    }
                    resolved.push({ mistake: question, concept: matchedConcept, sourceTitle: batch.title });
                }
                return { owner, ownerKey, items: resolved, subject: targetSubject };
            });
            let version;
            if (input.mode === 'redo') {
                version = buildMistakeRedoDraft(input, items, subject);
            }
            else {
                const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.config.assistanceTimeoutMs ?? 120_000)]);
                const task = generateMistakeVariantDraft(this.ctx, agent, input, items, this.config.assistanceTimeoutMs ?? 120_000, lifetime, subject);
                this.jobs.add(task);
                try {
                    version = await task;
                }
                finally {
                    this.jobs.delete(task);
                }
            }
            const result = await records.run(workspace, async () => {
                signal.throwIfAborted();
                const store = records.ensure({ agent, signal });
                return store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId: input.requestId, version });
            });
            if (!('version' in result))
                throw new RemoteError('gateway/bad-request', '无法保存错题试卷草稿', {});
            return result;
        }
        /** Update cadence review completion, English daily continuity touch, or Chinese reading accumulation.
         * @param sessionId - Authorized main Student session.
         * @param command - Validated cadence mutation command.
         * @param signal - Cancellation before committing.
         * @returns Updated window check-in, English touch, or reading entry receipt.
         */
        async cadence(sessionId, command, signal) {
            const input = cadenceCommandSchema.parse(command);
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                const store = records.ensure({ agent, signal }), ownerKey = JSON.stringify(store.courseOwner());
                if (input.action === 'complete-item') {
                    const checkIn = store.cadence.setItemDone(ownerKey, input.period, input.windowKey, input.itemKind, input.itemKey, input.done);
                    return { checkIn };
                }
                if (input.action === 'english-touch') {
                    const englishTouch = store.cadence.recordEnglishTouch(ownerKey, {
                        date: input.date,
                        kind: input.kind,
                        ...(input.note ? { note: input.note } : {}),
                    });
                    return { englishTouch };
                }
                if (input.action === 'log-reading') {
                    const contentChars = input.content ? (input.content.match(/[\p{Script=Han}]/gu)?.length ?? input.content.replace(/\s+/gu, '').length) : 0;
                    const estimatedChars = input.chars ?? (contentChars > 0 ? contentChars : (input.pages ?? 0) * 250);
                    const reading = store.cadence.logReading(ownerKey, {
                        date: input.date,
                        title: input.title,
                        category: input.category,
                        chars: estimatedChars,
                        pages: input.pages ?? 0,
                        ...(input.sourceKey ? { sourceKey: input.sourceKey } : {}),
                        ...(input.content ? { content: input.content } : {}),
                        note: input.note ?? '',
                    });
                    return { reading };
                }
                return { removed: store.cadence.removeReading(ownerKey, input.id) };
            });
        }
        /** Manage the extracurricular reading shelf (paper books) and private imported passage library.
         * @param sessionId - Authorized main Student session.
         * @param command - Validated reading shelf or passage library command.
         * @param signal - Cancellation before committing.
         * @returns Current reading shelf books, private passages, and grade-sorted recommendations.
         */
        async reading(sessionId, command, signal) {
            const input = readingCommandSchema.parse(command);
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            const genreToCategory = (genre) => genre === 'science' ? 'science' : genre === 'poem' ? 'poem' : genre === 'story' || genre === 'fable' ? 'story' : 'book';
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                const store = records.ensure({ agent, signal }), ownerKey = JSON.stringify(store.courseOwner());
                const grade = store.learningProfile.read(ownerKey).fields.grade;
                const recommendations = recommendBooksForGrade(grade);
                const now = Date.now();
                if (input.action === 'list') {
                    return {
                        books: store.reading.listBooks(ownerKey),
                        passages: store.reading.listPassages(ownerKey),
                        recommendations,
                    };
                }
                if (input.action === 'add-book') {
                    const updatedBook = store.reading.addBook(ownerKey, {
                        title: input.title,
                        ...(input.author ? { author: input.author } : {}),
                        genre: input.genre,
                        totalPages: input.totalPages,
                        ...(input.currentPage !== undefined ? { currentPage: input.currentPage } : {}),
                        ...(input.catalogId ? { catalogId: input.catalogId } : {}),
                        ...(input.note ? { note: input.note } : {}),
                        now,
                    });
                    return {
                        books: store.reading.listBooks(ownerKey),
                        passages: store.reading.listPassages(ownerKey),
                        recommendations,
                        updatedBook,
                    };
                }
                if (input.action === 'update-book-progress') {
                    const { book, deltaPages } = store.reading.updateBookProgress(ownerKey, input.id, input.currentPage, input.note, now);
                    if (deltaPages > 0) {
                        store.cadence.logReading(ownerKey, {
                            date: input.date,
                            title: `${book.title}（P.${book.currentPage}/${book.totalPages}）`,
                            category: genreToCategory(book.genre),
                            chars: deltaPages * book.charsPerPage,
                            pages: deltaPages,
                            sourceKey: `rbook:${book.id}:${input.date}:${book.currentPage}`,
                            note: input.note ?? '',
                            at: now,
                        });
                    }
                    return {
                        books: store.reading.listBooks(ownerKey),
                        passages: store.reading.listPassages(ownerKey),
                        recommendations,
                        updatedBook: book,
                    };
                }
                if (input.action === 'remove-book') {
                    store.reading.removeBook(ownerKey, input.id);
                    return {
                        books: store.reading.listBooks(ownerKey),
                        passages: store.reading.listPassages(ownerKey),
                        recommendations,
                    };
                }
                if (input.action === 'import-passages') {
                    const parsed = input.files.flatMap(file => parseImportedReadingFile(file.filename, file.content));
                    if (!parsed.length)
                        throw new RemoteError('gateway/bad-request', '没有识别到可导入的正文内容', {});
                    const added = store.reading.importPassages(ownerKey, input.genre, parsed, now);
                    return {
                        books: store.reading.listBooks(ownerKey),
                        passages: store.reading.listPassages(ownerKey),
                        recommendations,
                        importedCount: added.length,
                    };
                }
                if (input.action === 'mark-passage-read') {
                    const passage = store.reading.markPassageRead(ownerKey, input.id, now);
                    store.cadence.logReading(ownerKey, {
                        date: input.date,
                        title: passage.title,
                        category: genreToCategory(passage.genre),
                        chars: passage.chars,
                        pages: Math.max(1, Math.round(passage.chars / 250)),
                        sourceKey: `rpas:${passage.id}`,
                        note: passage.sourceLabel,
                        at: now,
                    });
                    return {
                        books: store.reading.listBooks(ownerKey),
                        passages: store.reading.listPassages(ownerKey),
                        recommendations,
                        updatedPassage: passage,
                    };
                }
                if (input.action === 'capture-word') {
                    const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                    const zhBook = catalog.kind === 'catalog'
                        ? catalog.books.find(b => b.book.subject === 'chinese' && b.book.enabled !== false && b.indexState === 'current' && b.index)
                        : undefined;
                    const firstLesson = zhBook?.index?.lessons.find(l => !l.supplemental && l.pageIds.length > 0);
                    const firstPage = firstLesson && zhBook?.pages.find(p => firstLesson.pageIds.includes(p.id) && p.status === 'confirmed' && p.contentSha256);
                    if (!zhBook?.index || !firstLesson || !firstPage?.contentSha256) {
                        throw new RemoteError('gateway/bad-request', '请先启用至少一本已校对的语文课本，才能把好词收进语文字词本', {});
                    }
                    store.chineseWordbook.command(ownerKey, {
                        action: 'add',
                        requestId: `rcap_${now}`,
                        term: input.term,
                        category: input.category,
                        note: input.passageTitle ? `课外阅读 · 《${input.passageTitle}》` : '课外阅读积累',
                        source: {
                            bookId: zhBook.book.id,
                            lessonId: firstLesson.id,
                            pageId: firstPage.id,
                            indexSha256: zhBook.index.review.candidateSha256,
                            contentSha256: firstPage.contentSha256,
                        },
                    }, now);
                    return {
                        books: store.reading.listBooks(ownerKey),
                        passages: store.reading.listPassages(ownerKey),
                        recommendations,
                    };
                }
                store.reading.removePassage(ownerKey, input.id);
                return {
                    books: store.reading.listBooks(ownerKey),
                    passages: store.reading.listPassages(ownerKey),
                    recommendations,
                };
            });
        }
        /** Build a zero-LLM review paper draft for a daily, weekly or monthly window from period mistakes and workbook questions.
         * @param sessionId - Authorized main Student session.
         * @param request - Period, window key, subject and paper identity.
         * @param signal - Cancellation before saving the draft.
         * @returns Saved ExamVersion receipt ready to open in the Exams panel.
         */
        async createCadencePaper(sessionId, request, signal) {
            const input = cadencePaperRequestSchema.parse(request);
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先刷新教材目录', {});
            const book = catalog.books.find(b => b.book.subject === input.subject && b.book.enabled !== false && b.indexState === 'current' && b.index);
            if (!book?.index)
                throw new RemoteError('gateway/bad-request', '请先启用对应学科的已审核课本后再生成复习卷', {});
            const now = Date.now();
            const win = calendarWindows(now)[input.period];
            const profileView = await this.ctx.get('studentProfile')?.read(sessionId, {}, signal);
            const periodSummary = profileView?.cadence?.periods[input.period];
            const periodLessonIds = new Set((periodSummary?.lessons ?? [])
                .filter(item => item.bookId === book.book.id)
                .map(item => item.lessonId));
            const periodMistakeIds = new Set((periodSummary?.mistakes ?? [])
                .filter(item => item.subject === input.subject)
                .map(item => item.mistakeId));
            const result = await records.run(workspace, async () => {
                signal.throwIfAborted();
                const store = records.ensure({ agent, signal }), owner = store.courseOwner(), ownerKey = JSON.stringify(owner);
                const batches = new Map(store.mistakes.batches().map(b => [b.id, b]));
                const mistakeSources = [];
                for (const question of store.mistakes.questions()) {
                    if (!question.confirmed)
                        continue;
                    const batch = batches.get(question.batchId);
                    if (batch?.subject !== input.subject)
                        continue;
                    const inPeriod = periodMistakeIds.has(question.id)
                        || (!!batch.date && batch.date >= win.fromDate && batch.date <= win.toDate)
                        || question.links.some(l => l.bookId === book.book.id && !!l.lessonId && periodLessonIds.has(l.lessonId));
                    if (inPeriod)
                        mistakeSources.push({ mistake: question, sourceTitle: batch.title });
                }
                const wbSnap = store.workbooks.snapshot(ownerKey);
                const wbById = new Map(wbSnap.books.filter(w => !w.archived && w.bookId === book.book.id).map(w => [w.id, w]));
                const workbookSources = [];
                const readyFirst = [...wbSnap.pages].sort((a, b) => {
                    const rank = (s) => s === 'ready' ? 0 : s === 'draft' ? 1 : 2;
                    return rank(a.state) - rank(b.state) || a.number - b.number;
                });
                for (const page of readyFirst) {
                    if (page.archived || !page.questions.length)
                        continue;
                    const wb = wbById.get(page.workbookId);
                    if (!wb)
                        continue;
                    if (!page.lessons.some(id => periodLessonIds.has(id)))
                        continue;
                    for (const q of page.questions) {
                        if (!q.prompt.trim())
                            continue;
                        workbookSources.push({ page, workbookTitle: wb.title, question: q });
                    }
                }
                const version = buildCadenceReviewPaper(input, book, mistakeSources, workbookSources);
                const saved = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, {
                    action: 'save-draft',
                    requestId: input.requestId,
                    version,
                });
                if (!('version' in saved))
                    throw new RemoteError('gateway/bad-request', '无法保存复习卷草稿', {});
                store.cadence.recordExamVersion(ownerKey, input.period, input.windowKey, saved.versionId, now);
                return saved;
            });
            return result;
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
            const agent = await this.textbookAgent(sessionId, signal), records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            jsonSchema.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u).parse(requestId);
            const store = records.current(workspace), owner = JSON.stringify(store.courseOwner()), attempt = store.exams.getAttempt(attemptId, owner);
            if (attempt.mode !== 'paper')
                throw new Error('只能转写纸面作答');
            const prepared = await records.run(workspace, async () => store.exams.beginTranscription(owner, requestId, attemptId, revision, allowRetry));
            if (prepared.cached)
                return prepared.cached;
            const photos = await Promise.all(prepared.photos.map(async (photo) => ({ metadata: photo, bytes: (await store.exams.photoAsync(attemptId, photo.id)).bytes })));
            const lifetime = AbortSignal.any([signal, this.shutdown.signal]);
            const task = recognizeExam(this.ctx, agent, prepared.version, photos, this.config.assistanceTimeoutMs ?? 120000, lifetime);
            this.jobs.add(task);
            try {
                const answers = await task;
                return await records.run(workspace, async () => { lifetime.throwIfAborted(); return store.exams.saveTranscription(owner, requestId, attemptId, revision, answers); });
            }
            catch (error) {
                await records.run(workspace, async () => store.exams.failTranscription(requestId, attemptId)).catch(() => undefined);
                throw error;
            }
            finally {
                this.jobs.delete(task);
            }
        }
        /** Read one retained source photo after checking workspace and attempt ownership.
         * @param sessionId - Authorized main Session that owns the paper attempt.
         * @param attemptId - Attempt that references the requested photo.
         * @param photoId - Retained photo identity.
         * @param signal - Cancellation while resolving the Session or reading the image.
         * @returns Base64-encoded original bytes and their media type; missing or foreign photos reject.
         */
        async examImage(sessionId, attemptId, photoId, signal) {
            const agent = await this.textbookAgent(sessionId, signal), store = this.ctx.studentRecords.current(agent.session.header.cwd).exams;
            const owner = JSON.stringify(this.ctx.studentRecords.current(agent.session.header.cwd).courseOwner());
            store.getAttempt(attemptId, owner);
            const image = await store.photoAsync(attemptId, photoId);
            signal.throwIfAborted();
            return { data: image.bytes.toString('base64'), mediaType: image.mediaType };
        }
        /** Read only original images referenced by the chosen intake.
         * @param sessionId - Authorized main Session.
         * @param batchId - Owning intake identity.
         * @param pageId - Retained source page identity.
         * @param signal - Cancellation while resolving the Session.
         * @returns Bounded base64 original and media type; missing sources reject.
         */
        async mistakeImage(sessionId, batchId, pageId, signal) {
            const result = await this.ctx.studentMistakes.imageAsync(await this.textbookAgent(sessionId, signal), batchId, pageId);
            signal.throwIfAborted();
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
            let preloadedCatalog;
            let recitationPayload;
            const title = material.kind === 'mistake' ? mistakeSchema.parse(agent.ctx.get('studentRecords').current(agent.session.header.cwd).mistakes.row('question/' + material.mistakeId)?.value).stem.slice(0, 160)
                : material.kind === 'mistakes' ? '错题专项 · ' + material.questions.length
                    : await this.knowledge(sessionId, { kind: 'catalog' }, signal).then(async (catalog) => {
                        if (catalog.kind !== 'catalog')
                            return '';
                        preloadedCatalog = catalog;
                        const { book, lesson, pages } = selectedKnowledgeLesson(catalog.books, material, { allowSupplemental: material.kind !== 'passage' && material.kind !== 'roleplay' && material.kind !== 'recitation' && material.kind !== 'writing' && material.kind !== 'math-example' && material.kind !== 'math-variant' && material.kind !== 'lesson-explainer' });
                        if (material.kind === 'recitation') {
                            if (book.subject !== 'chinese' && book.subject !== 'english')
                                throw new RemoteError('gateway/bad-request', '朗读与背诵卡片仅支持语文和英语课本', {});
                            if (book.enabled === false)
                                throw new RemoteError('gateway/bad-request', '这本课本已停用，请选择当前课本', {});
                            const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
                            const files = workspaceStudyFiles({ agent, signal });
                            const textbooks = new TextbookStore(store.workspace, store.files(files));
                            const pageTexts = [];
                            for (const expected of pages) {
                                const page = await textbooks.page(book.id, expected.id);
                                if (page.status !== 'confirmed' || page.content?.path !== expected.contentPath || page.sha256 !== expected.sha256)
                                    throw new RemoteError('gateway/bad-request', '课文已更新，请刷新后重新选择', {});
                                const bytes = await files.read(expected.contentPath, signal, 49152);
                                if (createHash('sha256').update(bytes).digest('hex') !== expected.contentSha256)
                                    throw new RemoteError('gateway/bad-request', '课文已更新，请刷新后重新选择', {});
                                pageTexts.push(Buffer.from(bytes).toString('utf8'));
                            }
                            const segments = book.subject === 'english' ? splitEnglishPassages(pageTexts) : splitChinesePassages(pageTexts);
                            if (!segments.length)
                                throw new RemoteError('gateway/bad-request', book.subject === 'english' ? '本课暂无可切分的英语正文句子' : '本课暂无可切分的中文正文段落', {});
                            const contentSha256 = createHash('sha256').update(JSON.stringify(pages.map(item => item.contentSha256))).digest('hex');
                            if (material.resumeContentSha256 && material.resumeContentSha256 !== contentSha256) {
                                throw new RemoteError('gateway/bad-request', '背诵内容已更新，请重新选择课文', {});
                            }
                            recitationPayload = { bookId: book.id, lessonId: lesson.id, indexSha256: material.indexSha256, contentSha256, title: `${book.title} · ${lesson.title}`, subject: book.subject, segments };
                        }
                        return material.kind === 'roleplay' ? '角色对话 · ' + lesson.title
                            : material.kind === 'recitation' ? '朗读与背诵 · ' + lesson.title
                                : material.kind === 'writing' ? (book.subject === 'english' ? '英语写句仿写 · ' : '写话伴学 · ') + lesson.title
                                    : material.kind === 'math-example' ? '例题步步推 · ' + lesson.title
                                        : material.kind === 'math-variant' ? '变式一练 · ' + lesson.title
                                            : material.kind === 'lesson-explainer' ? '动画微课 · ' + lesson.title
                                                : material.kind === 'vocabulary' ? '生词复习 · ' + lesson.title
                                                    : material.kind === 'chinese-wordbook' ? '语文字词复习 · ' + lesson.title
                                                        : material.kind === 'math-notebook' ? '数学方法本复习 · ' + lesson.title
                                                            : lesson.title;
                    });
            return this.submitPanel(agent, requestId, hash, signal, async () => {
                const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
                const catalog = material.kind === 'mistake' ? undefined : preloadedCatalog ?? await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const parts = await tutoringMaterial({ agent, signal }, store, this.ctx.attachments, material, catalog?.kind === 'catalog' ? catalog.books : []);
                if (material.kind === 'mistake' || material.kind === 'mistakes' || material.kind === 'passage' && material.practice) {
                    const profile = this.ctx.get('studentProfile');
                    if (!profile)
                        throw new Error('学习档案尚未就绪，请稍后重试');
                    parts.push({ type: 'text', text: await profile.practiceContext(sessionId, material, signal) });
                }
                signal.throwIfAborted();
                return this.ctx.attachments.admitPromptContent(parts);
            }, { studentLearning: { title, selection: material, material: { title: title.slice(0, 160), owner: this.ctx.studentRecords.current(agent.session.header.cwd).courseOwner(), selection: material } }, ...(material.kind === 'audio' ? { studentAudio: material } : {}), ...(recitationPayload ? { studentRecitation: recitationPayload } : {}) });
        }
        /** Recognize one reviewed sentence locally, without admitting an answer or generating a grade.
         * @param sessionId - Authorized original listening session.
         * @param answer - Recording and exact reviewed sentence identity.
         * @param signal - Cancels local work; shutdown and timeout also cancel.
         * @returns Reference text and an unreviewed recognition draft.
         */
        async checkReading(sessionId, answer, signal) {
            const input = tutoringAnswerSchema.parse(answer), agent = await this.textbookAgent(sessionId, signal);
            if ((input.source.kind !== 'listening' && input.source.kind !== 'recitation') || !input.recording)
                throw new Error('请先选择已核对的句子并录制跟读');
            const source = input.source, recording = input.recording;
            const store = this.ctx.studentRecords.current(agent.session.header.cwd);
            const speech = this.config.speech ?? speechConfig({});
            const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.config.assistanceTimeoutMs ?? 120000)]);
            if (source.kind === 'recitation') {
                const { recitation, segment } = recitationSource(agent, source);
                const lang = recitation.subject === 'english' ? 'en' : 'zh';
                const task = readingText(this.ctx, agent, recording, { ...speech, language: lang }, lifetime);
                this.jobs.add(task);
                try {
                    const text = await task;
                    lifetime.throwIfAborted();
                    const current = recitationSource(agent, source).segment;
                    if (current.text !== segment.text)
                        throw new Error('朗读分句已更新，请重新开始');
                    return { reference: segment.text, text };
                }
                finally {
                    this.jobs.delete(task);
                }
            }
            const { audio, segment } = listeningSource(agent, store, source);
            if (!segment)
                throw new Error('请先核对逐句文本并选择一句');
            const book = await new TextbookStore(agent.session.header.cwd, store.files(workspaceStudyFiles({ agent, signal }))).book(audio.bookId).catch(() => undefined);
            const task = readingText(this.ctx, agent, recording, { ...speech, language: speechLanguage(speech, book?.subject) }, lifetime);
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
            let material = this.ctx.studentRecent.materialFor(agent.session, input.source);
            if (!material && (input.source.kind === 'listening' || input.source.kind === 'recitation')) {
                const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
                const events = agent.session.snapshotEvents();
                const sourceRequestId = input.source.requestId;
                const origin = events.flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : []).find(item => item.source.kind === 'user' && 'rpcId' in item.source && item.source.rpcId === sourceRequestId);
                const learning = origin && 'studentLearning' in origin.source ? origin.source.studentLearning : undefined;
                if (learning?.material)
                    material = learning.material;
                else if (input.source.kind === 'listening') {
                    const audioSel = tutoringSelectionSchema.safeParse(origin && 'studentAudio' in origin.source ? origin.source.studentAudio : undefined).data;
                    if (audioSel?.kind === 'audio') {
                        const title = learning?.title || store.audio.list(audioSel.bookId).find(item => item.id === audioSel.audioId)?.title;
                        material = { owner: store.courseOwner(), ...(title ? { title: title.slice(0, 160) } : {}), selection: audioSel };
                    }
                }
                else {
                    const rec = origin && 'studentRecitation' in origin.source ? origin.source.studentRecitation : undefined;
                    if (rec)
                        material = { owner: store.courseOwner(), title: (learning?.title ?? rec.title).slice(0, 160), selection: { kind: 'recitation', bookId: rec.bookId, lessonId: rec.lessonId, indexSha256: rec.indexSha256 } };
                }
            }
            const studentAttempt = { question: '', answer: input.answer || (input.workImage ? '[演算过程图]' : ''), recording: !!input.recording, ...(input.targetId ? { targetId: input.targetId } : {}), ...(material ? { material } : {}) };
            return this.submitPanel(agent, requestId, hash, signal, async () => {
                if (input.source.kind === 'turn' && !material)
                    throw new Error('找不到该轮提问的学习材料，请重新打开练习');
                if (input.targetId) {
                    const selection = material?.selection;
                    const allowed = selection?.kind === 'mistakes' ? selection.questions.some(item => item.mistakeId === input.targetId)
                        : selection && 'entryIds' in selection && selection.entryIds.includes(input.targetId);
                    if (!allowed)
                        throw new Error('作答目标不在本次练习中，请核对题目后重试');
                }
                const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
                const { question, parts } = await tutoringAnswerContent(agent, store, this.ctx.attachments, input);
                studentAttempt.question = question;
                if (material) {
                    const ownerKey = JSON.stringify(store.courseOwner());
                    const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal).catch(() => undefined);
                    const books = catalog?.kind === 'catalog' ? catalog.books : [];
                    const scope = resolveFeedbackScope(store, ownerKey, material.selection, books, input.targetId);
                    const audioOnly = Boolean(input.recording && !input.answer.trim());
                    const scopeHint = JSON.stringify({
                        attemptId: requestId,
                        audioOnly,
                        ...(scope.submittedTargetId ? { submittedTargetId: scope.submittedTargetId } : {}),
                        ...(scope.concepts.length ? { concepts: scope.concepts } : {}),
                        ...(scope.targets.length ? { targets: scope.targets } : {}),
                    });
                    parts.push({ type: 'text', text: '\n\n本次作答身份：' + requestId + '。反馈后直接单次调用 study_learning_feedback 写入判断（无需先检查）；不能把提示后的作答记为独立完成。允许记录范围：' + scopeHint });
                }
                signal.throwIfAborted();
                return this.ctx.attachments.admitPromptContent(parts);
            }, { studentAttempt });
        }
        /** Zero-wait local practice operations: prepare verified items, record real attempts, check local reading, or prefetch a mistake variant.
         * @param sessionId - Authorized main learning session.
         * @param request - Validated practice command.
         * @param signal - Cancels reads, local recognition, or background prefetching.
         * @returns Prepared payload, persisted attempt receipt, prefetched variant, or local recognition draft.
         */
        async practice(sessionId, request, signal) {
            if (isStudentTaskSession(sessionId))
                throw new RemoteError('student/main-session-required', '请选择主学习会话', {});
            const command = practiceCommandSchema.parse(request);
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            if (command.action === 'prepare') {
                const store = records.current(workspace);
                const catalog = command.selection.kind === 'mistake' ? undefined : await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const books = catalog?.kind === 'catalog' ? catalog.books : [];
                const prepared = await prepareLocalPractice({ agent, signal }, store, command.selection, books);
                return prepared.kind === 'audio' ? { kind: 'prepared', prepared } : this.wire({ kind: 'prepared', prepared });
            }
            if (command.action === 'record') {
                const prior = await records.run(workspace, async () => {
                    signal.throwIfAborted();
                    const store = records.ensure({ agent, signal });
                    return store.practice.retry(JSON.stringify(store.courseOwner()), sessionId, command.input);
                });
                if (prior)
                    return this.wire({ kind: 'recorded', ...prior });
                const source = command.input.source;
                const packMaterial = source.kind === 'pack' || source.kind === 'lab3d'
                    ? this.ctx.studentRecent.materialFor(agent.session, { kind: 'aid', callId: source.callId })
                    : undefined;
                const selection = source.kind === 'pack' || source.kind === 'lab3d' ? packMaterial?.selection : source.selection;
                const catalog = !selection || selection.kind === 'mistake'
                    ? undefined
                    : await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const books = catalog?.kind === 'catalog' ? catalog.books : [];
                return this.wire(await records.run(workspace, async () => {
                    signal.throwIfAborted();
                    const store = records.ensure({ agent, signal }), ownerKey = JSON.stringify(store.courseOwner());
                    const retry = store.practice.retry(ownerKey, sessionId, command.input);
                    if (retry)
                        return { kind: 'recorded', ...retry };
                    const resolved = await resolvePracticeRecord(agent, store, workspace, books, this.variantPrefetcher, command.input, signal, packMaterial);
                    signal.throwIfAborted();
                    const result = store.practice.record(ownerKey, sessionId, resolved, Date.now());
                    return { kind: 'recorded', ...result };
                }));
            }
            if (command.action === 'check-reading') {
                const store = records.current(workspace);
                const speech = this.config.speech ?? speechConfig({});
                const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.config.assistanceTimeoutMs ?? 120000)]);
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const books = catalog.kind === 'catalog' ? catalog.books : [];
                const prepared = await prepareLocalPractice({ agent, signal }, store, command.selection, books);
                let reference = '';
                let lang = 'zh';
                if (prepared.kind === 'recitation' && prepared.recitation) {
                    if (command.contentSha256 && command.contentSha256 !== prepared.recitation.contentSha256)
                        throw new Error('朗读背诵材料已更新，请重新打开');
                    lang = prepared.recitation.subject === 'english' ? 'en' : 'zh';
                    if (command.segmentId === '__whole__')
                        reference = prepared.recitation.segments.map(item => item.text).join('\n');
                    else {
                        const seg = prepared.recitation.segments.find(item => item.id === command.segmentId);
                        if (!seg)
                            throw new Error('找不到对应的朗读分句，请重新选择');
                        reference = seg.text;
                    }
                }
                else if (prepared.kind === 'audio' && prepared.audio) {
                    const transcript = prepared.audio.transcript;
                    const seg = transcript?.state === 'reviewed' ? transcript.segments.find(item => item.id === command.segmentId) : undefined;
                    if (!seg || (command.transcriptRevision !== undefined && transcript?.revision !== command.transcriptRevision)) {
                        throw new Error('分句已更新，请重新加载听读材料');
                    }
                    reference = seg.text;
                    lang = speechLanguage(speech, prepared.subject);
                }
                else {
                    throw new Error('请先选择已核对的听读或背诵句子');
                }
                const task = readingText(this.ctx, agent, command.recording, { ...speech, language: lang }, lifetime);
                this.jobs.add(task);
                try {
                    const text = await task;
                    lifetime.throwIfAborted();
                    return { kind: 'reading', reference, text };
                }
                finally {
                    this.jobs.delete(task);
                }
            }
            // prefetch-variant
            const store = records.current(workspace);
            const row = store.mistakes.row('question/' + command.mistakeId);
            if (!row || row.revision !== command.revision)
                throw new RemoteError('gateway/bad-request', '错题已更新，请刷新后重试', {});
            const mistake = mistakeSchema.parse(row.value);
            if (!mistake.confirmed)
                throw new RemoteError('gateway/bad-request', '请先核对原题再生成变式题', {});
            const batch = store.mistakes.batch(mistake.batchId);
            const subject = batch.subject === 'chinese' || batch.subject === 'math' || batch.subject === 'english' ? batch.subject : 'other';
            const learnerGrade = store.learningProfile.read(JSON.stringify(store.courseOwner())).fields.grade || undefined;
            const lifetime = AbortSignal.any([signal, this.shutdown.signal]);
            const task = this.variantPrefetcher.getOrGenerate(this.ctx, agent, {
                workspace,
                mistake,
                revision: row.revision,
                subject,
                ...(learnerGrade ? { learnerGrade } : {}),
                timeoutMs: this.config.assistanceTimeoutMs ?? 120000,
            }, lifetime);
            this.jobs.add(task);
            try {
                const result = await task;
                return this.wire({ kind: 'variant', ...result });
            }
            finally {
                this.jobs.delete(task);
            }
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
        /** Read or mutate the learner's vocabulary notebook in the authorized workspace.
         * @param sessionId - Authorized main Session that owns the workspace notebook.
         * @param request - Read, extract, add, batch, update or remove command; mutations carry a request ID and revision.
         * @param signal - Cancellation while resolving the Session or validating a textbook source.
         * @returns Matching entries, the saved entry or a removal receipt; stale sources and revisions reject.
         */
        async vocabulary(sessionId, request, signal) {
            const command = vocabularyCommandSchema.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.get('studentRecords'), workspace = agent.session.header.cwd;
            if (command.action === 'extract') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const book = catalog.kind === 'catalog' ? catalog.books.find(item => item.book.id === command.bookId) : undefined;
                if (!book || book.book.enabled === false || book.book.subject !== 'english' || book.indexState !== 'current' || !book.index)
                    throw new RemoteError('gateway/bad-request', '请先启用英语课本并发布已校对目录', {});
                const lessons = book.index.lessons.filter(lesson => !command.lessonId || lesson.id === command.lessonId);
                if (!lessons.length)
                    throw new RemoteError('gateway/bad-request', '课文不存在', {});
                const candidates = new Map();
                let confirmed = false;
                for (const lesson of lessons)
                    for (const pageId of lesson.pageIds) {
                        const page = book.pages.find(item => item.id === pageId);
                        if (!page || page.status !== 'confirmed' || !page.hasContent || !page.contentSha256)
                            continue;
                        confirmed = true;
                        const reply = await this.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal);
                        if (reply.kind !== 'page')
                            continue;
                        for (const candidate of extractVocabularyFromMarkdown(reply.markdown, { bookId: book.book.id, lessonId: lesson.id, pageId, contentSha256: page.contentSha256, indexSha256: book.index.review.candidateSha256 })) {
                            const key = normalizeVocabularyTerm(candidate.term);
                            if (!candidates.has(key) && candidates.size < 100)
                                candidates.set(key, candidate);
                        }
                    }
                if (!confirmed)
                    throw new RemoteError('gateway/bad-request', '请先校对课文页面', {});
                return this.wire(await records.run(workspace, async () => {
                    signal.throwIfAborted();
                    const store = records.current(workspace), owner = JSON.stringify(store.courseOwner());
                    const saved = new Set(store.vocabulary.list(owner).map(entry => entry.normalized));
                    return { candidates: [...candidates.values()].map(candidate => ({ ...candidate, alreadySaved: saved.has(normalizeVocabularyTerm(candidate.term)) })) };
                }));
            }
            if (command.action === 'add-batch' || command.action === 'add') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                if (catalog.kind !== 'catalog')
                    throw new RemoteError('gateway/bad-request', '请先刷新教材目录', {});
                const pageCache = new Map();
                if (command.action === 'add-batch')
                    for (const item of command.items)
                        await this.validateVocabularySource(sessionId, item.source, signal, catalog, pageCache);
                else
                    await this.validateVocabularySource(sessionId, command.source, signal, catalog, pageCache);
            }
            return this.wire(await records.run(workspace, async () => {
                signal.throwIfAborted();
                const owner = JSON.stringify(records.current(workspace).courseOwner());
                if (command.action === 'list')
                    return { entries: records.current(workspace).vocabulary.list(owner, command.bookId, command.lessonId) };
                const store = records.ensure({ agent, signal });
                return store.vocabulary.command(owner, command, Date.now());
            }));
        }
        async validateVocabularySource(sessionId, source, signal, catalog, pageCache) {
            const resolved = catalog ?? await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (resolved.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先刷新教材目录', {});
            const page = currentSource(resolved.books, 'english', source)?.page;
            if (!page)
                throw new RemoteError('gateway/bad-request', '条目来源已变化，请刷新课页后重试', {});
            if (source.sentence) {
                const cacheKey = `${source.bookId}:${source.pageId}:${page.revision}`;
                let body = pageCache?.get(cacheKey);
                if (body === undefined) {
                    const reply = await this.knowledge(sessionId, { kind: 'page', bookId: source.bookId, pageId: source.pageId, revision: page.revision }, signal);
                    body = reply.kind === 'page' ? reply.markdown : '';
                    pageCache?.set(cacheKey, body);
                }
                const normalize = (value) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
                if (!normalize(body).includes(normalize(source.sentence)))
                    throw new RemoteError('gateway/bad-request', '生词所在句子必须来自当前课页', {});
            }
        }
        /** Read or mutate protected Chinese wordbook entries separately from English vocabulary.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Validated Chinese wordbook read, extraction or idempotent mutation.
         * @param signal - Cancels reads before committing.
         * @returns Current entries, extracted candidates or one updated entry.
         */
        async chineseWordbook(sessionId, request, signal) {
            const command = chineseWordCommandSchema.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.get('studentRecords'), workspace = agent.session.header.cwd;
            if (command.action === 'extract') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const book = catalog.kind === 'catalog' ? catalog.books.find(item => item.book.id === command.bookId) : undefined;
                if (!book || book.book.enabled === false || book.book.subject !== 'chinese' || book.indexState !== 'current' || !book.index)
                    throw new RemoteError('gateway/bad-request', '请先启用语文课本并发布已校对目录', {});
                const lessons = book.index.lessons.filter(lesson => !command.lessonId || lesson.id === command.lessonId);
                if (!lessons.length)
                    throw new RemoteError('gateway/bad-request', '课文不存在', {});
                const candidates = new Map();
                let confirmed = false;
                for (const lesson of lessons)
                    for (const pageId of lesson.pageIds) {
                        const page = book.pages.find(item => item.id === pageId);
                        if (!page || page.status !== 'confirmed' || !page.hasContent || !page.contentSha256)
                            continue;
                        confirmed = true;
                        const reply = await this.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal);
                        if (reply.kind !== 'page')
                            continue;
                        for (const candidate of extractChineseWordsFromMarkdown(reply.markdown, { bookId: book.book.id, lessonId: lesson.id, pageId, contentSha256: page.contentSha256, indexSha256: book.index.review.candidateSha256 })) {
                            const key = `${candidate.category}:${normalizeChineseTerm(candidate.term)}`;
                            if (!candidates.has(key) && candidates.size < 100)
                                candidates.set(key, candidate);
                        }
                    }
                if (!confirmed)
                    throw new RemoteError('gateway/bad-request', '请先校对课文页面', {});
                return this.wire(await records.run(workspace, async () => {
                    signal.throwIfAborted();
                    const store = records.current(workspace), owner = JSON.stringify(store.courseOwner());
                    const saved = new Set(store.chineseWordbook.list(owner).map(entry => `${entry.category}:${entry.normalized}`));
                    return { candidates: [...candidates.values()].map(candidate => ({ ...candidate, alreadySaved: saved.has(`${candidate.category}:${normalizeChineseTerm(candidate.term)}`) })) };
                }));
            }
            if (command.action === 'add-batch' || command.action === 'add') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                if (catalog.kind !== 'catalog')
                    throw new RemoteError('gateway/bad-request', '请先刷新教材目录', {});
                const pageCache = new Map();
                if (command.action === 'add-batch')
                    for (const item of command.items)
                        await this.validateChineseWordSource(sessionId, item.source, signal, catalog, pageCache);
                else
                    await this.validateChineseWordSource(sessionId, command.source, signal, catalog, pageCache);
            }
            return this.wire(await records.run(workspace, async () => {
                signal.throwIfAborted();
                const owner = JSON.stringify(records.current(workspace).courseOwner());
                if (command.action === 'list')
                    return { entries: records.current(workspace).chineseWordbook.list(owner, command.bookId, command.lessonId, command.category) };
                const store = records.ensure({ agent, signal });
                return store.chineseWordbook.command(owner, command, Date.now());
            }));
        }
        async validateChineseWordSource(sessionId, source, signal, catalog, pageCache) {
            const resolved = catalog ?? await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (resolved.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先刷新教材目录', {});
            const page = currentSource(resolved.books, 'chinese', source)?.page;
            if (!page)
                throw new RemoteError('gateway/bad-request', '条目来源已变化，请刷新课页后重试', {});
            if (source.sentence) {
                const cacheKey = `${source.bookId}:${source.pageId}:${page.revision}`;
                let body = pageCache?.get(cacheKey);
                if (body === undefined) {
                    const reply = await this.knowledge(sessionId, { kind: 'page', bookId: source.bookId, pageId: source.pageId, revision: page.revision }, signal);
                    body = reply.kind === 'page' ? reply.markdown : '';
                    pageCache?.set(cacheKey, body);
                }
                const normalize = (value) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
                if (!normalize(body).includes(normalize(source.sentence)))
                    throw new RemoteError('gateway/bad-request', '字词所在句子必须来自当前课页', {});
            }
        }
        /** Read or mutate protected math formula and method notebook entries separately from language wordbooks.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Validated math notebook read, extraction or idempotent mutation.
         * @param signal - Cancels reads before committing.
         * @returns Current entries, extracted candidates or one updated entry.
         */
        async mathNotebook(sessionId, request, signal) {
            const command = mathNotebookCommandSchema.parse(request), agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.get('studentRecords'), workspace = agent.session.header.cwd;
            if (command.action === 'extract') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const book = catalog.kind === 'catalog' ? catalog.books.find(item => item.book.id === command.bookId) : undefined;
                if (!book || book.book.enabled === false || book.book.subject !== 'math' || book.indexState !== 'current' || !book.index)
                    throw new RemoteError('gateway/bad-request', '请先启用数学课本并发布已校对目录', {});
                const lessons = book.index.lessons.filter(lesson => !command.lessonId || lesson.id === command.lessonId);
                if (!lessons.length)
                    throw new RemoteError('gateway/bad-request', '课文不存在', {});
                const candidates = new Map();
                let confirmed = false;
                for (const lesson of lessons)
                    for (const pageId of lesson.pageIds) {
                        const page = book.pages.find(item => item.id === pageId);
                        if (!page || page.status !== 'confirmed' || !page.hasContent || !page.contentSha256)
                            continue;
                        confirmed = true;
                        const reply = await this.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal);
                        if (reply.kind !== 'page')
                            continue;
                        for (const candidate of extractMathNotebookFromMarkdown(reply.markdown, { bookId: book.book.id, lessonId: lesson.id, pageId, contentSha256: page.contentSha256, indexSha256: book.index.review.candidateSha256 })) {
                            const key = `${candidate.category}:${normalizeMathNotebookTitle(candidate.title)}`;
                            if (!candidates.has(key) && candidates.size < 100)
                                candidates.set(key, candidate);
                        }
                    }
                for (const candidate of extractMathNotebookFromConcepts(book, command.lessonId)) {
                    confirmed = true;
                    const key = `${candidate.category}:${normalizeMathNotebookTitle(candidate.title)}`;
                    if (!candidates.has(key) && candidates.size < 100)
                        candidates.set(key, candidate);
                }
                if (!confirmed)
                    throw new RemoteError('gateway/bad-request', '请先校对课文页面', {});
                return this.wire(await records.run(workspace, async () => {
                    signal.throwIfAborted();
                    const store = records.current(workspace), owner = JSON.stringify(store.courseOwner());
                    const saved = new Set(store.mathNotebook.list(owner).map(entry => `${entry.category}:${entry.normalized}`));
                    return { candidates: [...candidates.values()].map(candidate => ({ ...candidate, alreadySaved: saved.has(`${candidate.category}:${normalizeMathNotebookTitle(candidate.title)}`) })) };
                }));
            }
            if (command.action === 'add-batch' || command.action === 'add') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                if (catalog.kind !== 'catalog')
                    throw new RemoteError('gateway/bad-request', '请先刷新教材目录', {});
                const pageCache = new Map();
                if (command.action === 'add-batch')
                    for (const item of command.items)
                        await this.validateMathNotebookSource(sessionId, item.source, signal, catalog, pageCache);
                else
                    await this.validateMathNotebookSource(sessionId, command.source, signal, catalog, pageCache);
            }
            return this.wire(await records.run(workspace, async () => {
                signal.throwIfAborted();
                const owner = JSON.stringify(records.current(workspace).courseOwner());
                if (command.action === 'list')
                    return { entries: records.current(workspace).mathNotebook.list(owner, command.bookId, command.lessonId, command.category) };
                const store = records.ensure({ agent, signal });
                return store.mathNotebook.command(owner, command, Date.now());
            }));
        }
        async validateMathNotebookSource(sessionId, source, signal, catalog, pageCache) {
            const resolved = catalog ?? await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (resolved.kind !== 'catalog')
                throw new RemoteError('gateway/bad-request', '请先刷新教材目录', {});
            const page = currentSource(resolved.books, 'math', source)?.page;
            if (!page)
                throw new RemoteError('gateway/bad-request', '条目来源已变化，请刷新课页后重试', {});
            if (source.excerpt) {
                const cacheKey = `${source.bookId}:${source.pageId}:${page.revision}`;
                let body = pageCache?.get(cacheKey);
                if (body === undefined) {
                    const reply = await this.knowledge(sessionId, { kind: 'page', bookId: source.bookId, pageId: source.pageId, revision: page.revision }, signal);
                    body = reply.kind === 'page' ? reply.markdown : '';
                    pageCache?.set(cacheKey, body);
                }
                const normalize = (value) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
                if (!normalize(body).includes(normalize(source.excerpt)))
                    throw new RemoteError('gateway/bad-request', '条目摘录必须来自当前课页', {});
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
            jsonSchema.object({ kind: jsonSchema.literal('learning-content') }).strict().parse(request);
            const now = Date.now();
            const store = agent.ctx.get('studentRecords')?.current(agent.session.header.cwd);
            const lessons = (store?.interactiveCards() ?? []).map(row => lessonSchema.parse(JSON.parse(String(row.lesson))));
            const content = { learnerId: store?.courseOwner().learnerId ?? null, termId: store?.courseOwner().termId ?? 'default', catalog: interactiveLessonsView(undefined, lessons) };
            const value = { status: 'valid', data: jsonSchema.json().parse(content), versions: [], issues: [] };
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
            let lastDbToken;
            while (!signal.aborted) {
                let delay = this.config.refreshIntervalMs;
                try {
                    const agent = await this.mainAgent(sessionId, signal);
                    const store = agent.ctx.get('studentRecords')?.current(agent.session.header.cwd);
                    const dbToken = store?.changeToken();
                    if (token && dbToken && dbToken === lastDbToken) {
                        // Skip full query + schema parse when SQLite has had zero commits since the last snapshot.
                    }
                    else {
                        const value = await this.query(sessionId, request, signal);
                        lastDbToken = dbToken;
                        if (value.token !== token) {
                            yield this.wire({ kind: 'snapshot', value });
                            token = value.token;
                        }
                        delay = Math.max(1, Math.min(delay, value.refreshAfter - Date.now()));
                    }
                }
                catch (error) {
                    if (signal.aborted)
                        return;
                    token = undefined;
                    lastDbToken = undefined;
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
                await store.audio.bytesAsync(audio);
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
            const bytes = await store.audio.bytesAsync(audio), prior = store.audio.transcriptReceipt(request);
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
            const segments = await transcribe(this.ctx, agent, audio, bytes, reference.join('\n').slice(0, 16000), { ...(this.config.speech ?? speechConfig({})), language: speechLanguage(this.config.speech ?? speechConfig({}), book?.book.subject) }, AbortSignal.any([signal, AbortSignal.timeout(this.config.assistanceTimeoutMs ?? 120000)]));
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                if (!store.audio.list(request.bookId).some(item => item.id === audio.id && item.sha256 === audio.sha256))
                    throw new Error('音频已移除，请重新打开');
                await store.audio.bytesAsync(audio);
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
            const sessions = await learningSessions(this.ctx, agent.session.header.cwd, signal);
            for (const { header } of sessions.slice(0, 40)) {
                signal.throwIfAborted();
                let observation;
                try {
                    observation = await this.ctx.sessionQuery.observeSession(header.id, { signal });
                    const entries = this.ctx.studentRecent.entriesFromEvents(observation.events);
                    if (entries.length)
                        rows.push(...entries.map(row => ({ ...row, sessionId: header.id })));
                }
                catch (error) {
                    signal.throwIfAborted();
                    partial = true;
                    this.ctx.logger.warn('Student recent session could not be read: %s', error);
                }
                finally {
                    observation?.[Symbol.dispose]();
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
            const route = resolveStudyModel(this.ctx, agent, 'knowledge');
            const result = await assist(this.ctx, agent, { title: '错题关联 · ' + question.number, timeoutMs: this.config.assistanceTimeoutMs ?? 120000, ...(route ? { route } : {}),
                instructions: 'Suggest up to three textbook links for the mistake by inspecting BOTH the question stem and the learner’s actual wrong answer. Return JSON {suggestions:[{candidate,quote,reason}]}. candidate is the zero-based source number; quote must be a verbatim excerpt from its supplied text, reason explains which specific knowledge point the learner missed and how it connects to the mistake. Prefer the specific concept over a broad lesson. Return an empty list when evidence is insufficient. Do not solve or grade the question.',
                content: [{ type: 'text', text: JSON.stringify({ question: question.stem, answer: question.answer, judgment: question.judgment, candidates }) }], parse: value => parseSuggestions(value, candidates),
            }, signal);
            unchanged();
            const current = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            const keys = new Set(current.kind === 'catalog' ? knowledgeLinks(current.books.filter(book => book.book.enabled !== false)).map(mistakeLinkKey) : []);
            if (result.some(row => !keys.has(mistakeLinkKey(row.link))))
                throw new Error('教材来源已变化，请重新获取建议');
            return this.wire(result);
        }
        /** Batch-diagnose confirmed mistakes against current textbook concepts without mutating storage.
         * @param sessionId - Authorized learning session.
         * @param request - Up to 25 mistake IDs to diagnose against verified textbook concepts.
         * @param signal - Cancels catalog reads and model work.
         * @returns Draft concept links, error tags, and concise root-cause diagnoses for parent confirmation.
         */
        async diagnoseMistakes(sessionId, request, signal) {
            const agent = await this.textbookAgent(sessionId, signal);
            const input = jsonSchema.object({ mistakeIds: jsonSchema.array(jsonSchema.string().min(1).max(160)).min(1).max(25) }).strict().parse(request);
            signal = AbortSignal.any([signal, this.shutdown.signal]);
            const work = this.runBatchDiagnosis(agent, sessionId, [...new Set(input.mistakeIds)], signal);
            this.jobs.add(work);
            try {
                return await work;
            }
            finally {
                this.jobs.delete(work);
            }
        }
        async runBatchDiagnosis(agent, sessionId, mistakeIds, signal) {
            const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw new Error('请重新加载课本目录');
            const batchById = new Map(store.mistakes.batches().map(batch => [batch.id, batch]));
            const bySubject = new Map();
            for (const id of mistakeIds) {
                const row = store.mistakes.row('question/' + id);
                if (!row?.value || !('stem' in row.value) || !row.value.confirmed)
                    continue;
                const subject = batchById.get(row.value.batchId)?.subject ?? 'other';
                if (subject === 'other')
                    continue;
                const list = bySubject.get(subject) ?? [];
                list.push({
                    id: row.value.id,
                    revision: row.revision,
                    subject,
                    number: row.value.number,
                    stem: row.value.stem.slice(0, 1200),
                    answer: row.value.answer.slice(0, 400),
                    judgment: row.value.judgment,
                    existingNote: row.value.note.slice(0, 300),
                });
                bySubject.set(subject, list);
            }
            const items = [];
            for (const [subject, group] of bySubject) {
                signal.throwIfAborted();
                const conceptCatalog = buildSubjectConceptCatalog(catalog.books, subject);
                if (!conceptCatalog.length)
                    continue;
                const compactConcepts = conceptCatalog.slice(0, 360).map(entry => ({
                    id: `${entry.bookId}:${entry.conceptId}`,
                    name: entry.name,
                    lesson: entry.lessonTitle,
                    ...(entry.definition ? { def: entry.definition } : {}),
                }));
                const allowedErrorTags = subjectErrorTags(subject);
                const route = resolveStudyModel(this.ctx, agent, 'knowledge');
                const diagnosed = await assist(this.ctx, agent, {
                    title: `错题批量知识点归因 · ${subject}（${group.length} 题）`,
                    timeoutMs: this.config.assistanceTimeoutMs ?? 120000,
                    ...(route ? { route } : {}),
                    instructions: 'Analyze each learner mistake using BOTH the question stem and the learner’s actual wrong answer. Return JSON {items:[{mistakeId,conceptIds,errorTags,diagnosis}]}. For each mistake: select 1–3 exact conceptIds from the supplied concepts list representing the specific textbook knowledge points the child failed to apply (leave empty if none fits; NEVER invent IDs); select 1–2 errorTags from allowedErrorTags; and write one concise Chinese diagnosis sentence (<=80 chars) stating why the mistake happened and which knowledge point needs reinforcement. Do not solve or re-grade.',
                    content: [{ type: 'text', text: JSON.stringify({ subject, allowedErrorTags, concepts: compactConcepts, mistakes: group }) }],
                    parse: value => parseBatchDiagnosis(value, group, conceptCatalog),
                }, signal);
                items.push(...diagnosed);
            }
            return this.wire(items);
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