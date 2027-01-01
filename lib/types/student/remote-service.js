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
/** Student Remote methods retain native Session authorization and shared official-file ownership. */
import { createHash, randomUUID } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import z from '@deepseek-ai/schemastery';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { z as jsonSchema } from 'zod';
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { Remote, RemoteError, TypertRemoteService, principalOf } from '@deepseek-ai/dsh-typert-protocol';
import { conceptOptions, entryConcepts, sameConcept } from "./exams/dictation-sources.js";
import { currentSource } from "./notebooks/sources.js";
import { speechConfig, speechLanguage } from "./knowledge/speech-config.js";
import { synthesizeCompanionSpeech } from "./tts/service.js";
import { renderExplainerMp4 } from "./video/service.js";
import { readingText } from "./tutoring/reading.js";
import { transcribe } from "./knowledge/transcribe.js";
import { assist } from "./tutoring/assist.js";
import { mainModel } from "./task-sessions.js";
import { linkCandidates, parseSuggestions } from "./mistakes/suggestions.js";
import { buildSubjectConceptCatalog, parseBatchDiagnosis, subjectErrorTags, trailingJsonObject } from "./mistakes/diagnosis.js";
import { knowledgeLinks } from "./knowledge/links.js";
import { skillHint } from "./knowledge/skills.js";
import { mistakeCommandSchema, mistakeSchema, mistakeLinkKey } from "./mistakes/schema.js";
import { tutoringAnswerSchema, tutoringAnswerContent, listeningSource, recitationSource } from "./tutoring/answer.js";
import { splitChinesePassages } from "./tutoring/recitation.js";
import { tutoringSelectionSchema } from "./tutoring/schema.js";
import { loadRecitationLessonPayload, tutoringMaterial } from "./tutoring/material.js";
import { resolveCredentialString } from "./shared-io.js";
import { learningSessions } from "./learning-sessions.js";
import { isStudentTaskSession } from "./task-session.js";
import { transcriptCommandSchema } from "./knowledge/transcript.js";
import { lessonSchema, interactiveLessonsView } from "./openmaic.js";
import { admitCourse, courseOperation } from "./records/courses.js";
import { canonical } from "./learning/shared.js";
import { panelIntentSchema, panelDisplay } from "./panel-intent.js";
import { chineseDictationPaperRequestSchema, englishDictationPaperRequestSchema, examCommandSchema, examGenerationSchema, mistakeExamRequestSchema, workbookPaperRequestSchema } from "./exams/schema.js";
import { workbookExamSource } from "./workbooks/workbook-skills.js";
import { buildWorkbookPaper } from "./exams/workbook-paper.js";
import { buildChineseDictationDraft } from "./exams/chinese-dictation.js";
import { buildEnglishDictationDraft } from "./exams/english-dictation.js";
import { buildMistakeRedoDraft, generateMistakeVariantDraft } from "./exams/mistake-paper.js";
import { schoolCommandSchema } from "./exams/school-schema.js";
import { transcribeSchoolPage } from "./exams/school-recognize.js";
import { recognizeExam } from "./exams/recognize.js";
import { generateExamQuestions } from "./exams/generate.js";
import { commandSchema as workbookCommand } from "./workbooks/schema.js";
import { isUnassignedAssessment } from "./workbooks/intake-schema.js";
import { cadenceCommandSchema, cadencePaperRequestSchema } from "./cadence/schema.js";
import { calendarWindows } from "./cadence/derive.js";
import { buildCadenceReviewPaper } from "./cadence/paper.js";
import { cadenceSources } from "./cadence/sources.js";
import { readingCommandSchema } from "./reading/schema.js";
import { recommendBooksForGrade } from "./reading/catalog.js";
import { parseImportedReadingFile } from "./reading/parse.js";
import { resolveFeedbackScope } from "./profile/tool.js";
import { practiceCommandSchema } from "./practice/schema.js";
import { prepareLocalPractice } from "./practice/prepare.js";
import { resolvePracticeRecord } from "./practice/resolve.js";
import { PracticeVariantPrefetcher } from "./practice/prefetch.js";
import { readKnowledge, selectedGenerationScope, selectedKnowledgeLesson } from "./knowledge/read.js";
import { graphCommandSchema } from "./knowledge/graph-schema.js";
import { bankCommandSchema } from "./bank/schema.js";
import { audioUploadSchema } from "./knowledge/audio-schema.js";
import { extractVocabularyFromMarkdown } from "./vocabulary/extract.js";
import { normalizeVocabularyTerm, vocabularyCommandSchema } from "./vocabulary/schema.js";
import { extractChineseWordsFromMarkdown } from "./chinese-wordbook/extract.js";
import { chineseWordCommandSchema, normalizeChineseTerm } from "./chinese-wordbook/schema.js";
import { extractMathNotebookFromConcepts, extractMathNotebookFromMarkdown } from "./math-notebook/extract.js";
import { mathNotebookCommandSchema, normalizeMathNotebookTitle } from "./math-notebook/schema.js";
import { workspaceStudyFiles } from "./files/application.js";
import { TextbookStore } from "./textbooks/store.js";
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const badRequest = (message) => new RemoteError('gateway/bad-request', message, {});
const isCurrentBook = (book, subject) => !!book?.index && book.indexState === 'current' && book.book.enabled !== false && (!subject || book.book.subject === subject);
const TUTORING_TITLE_PREFIXES = {
    roleplay: '角色对话 · ', recitation: '朗读与背诵 · ', 'math-example': '例题步步推 · ',
    'math-variant': '变式一练 · ', 'lesson-explainer': '动画微课 · ', vocabulary: '生词复习 · ',
    'chinese-wordbook': '语文字词复习 · ', 'math-notebook': '数学方法本复习 · ',
};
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
        config = __runInitializers(this, _instanceExtraInitializers);
        panelIntents = new WeakMap();
        assistance = new Map();
        shutdown = new AbortController();
        jobs = new Set();
        diagnosisJobs = new Map();
        variantPrefetcher = new PracticeVariantPrefetcher();
        static inject = ['typert', 'sessionQuery', 'agents', 'remoteAccess', 'studentTextbooks', 'studentMistakes', 'sessions', 'fs', 'studentRecent', 'studentRecords', 'sessionTitle', 'credentials', 'attachments'];
        static Config = z.object({ refreshIntervalMs: z.number().step(1).min(1).max(2_147_483_647).default(3000), maxWireBytes: z.number().step(1).min(1024).default(1_048_576), speech: speechConfig.default({}), assistanceTimeoutMs: z.number().step(1).min(1000).max(7_200_000).default(1_800_000), diagnosisIdleTimeoutMs: z.number().step(1).min(1000).max(3_600_000).default(600_000) });
        /**
         * @param ctx - Host services containing authorized native Agent lookups.
         * @param config - validated refresh interval and complete wire-response limit.
         */
        constructor(ctx, config) {
            super(ctx, 'student');
            this.config = config;
            ctx.effect(() => async () => {
                this.shutdown.abort();
                await Promise.allSettled([...this.jobs]);
                await this.variantPrefetcher.dispose();
                for (const job of this.diagnosisJobs.values()) {
                    if (job.snapshot.status === 'running' || job.snapshot.status === 'stopping') {
                        job.snapshot = { ...job.snapshot, status: 'interrupted', error: 'Student 已停止，可从未完成批次继续归因。' };
                        this.ctx.studentRecords?.current(job.workspace).saveDiagnosis(job.owner, this.storedDiagnosisJob(job));
                    }
                }
            }, 'student: material assistance');
        }
        get assistanceTimeoutMs() { return this.config.assistanceTimeoutMs ?? 1_800_000; }
        async trackJob(work) {
            this.jobs.add(work);
            try {
                return await work;
            }
            finally {
                this.jobs.delete(work);
            }
        }
        async resolveMainSessionHeader(sessionId, message, requireCwd = true) {
            const header = this.ctx.sessions.get(sessionId)?.header ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header;
            if (!header || (requireCwd && !header.cwd) || header.parentSession || header.origin === 'subagent') {
                throw new RemoteError('student/main-session-required', message, {});
            }
            return header;
        }
        async readCatalog(sessionId, signal, message = '请先读取教材目录', asRemoteError = true) {
            const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            if (catalog.kind !== 'catalog')
                throw asRemoteError ? badRequest(message) : new Error(message);
            return catalog;
        }
        async runReadingCheck(agent, recording, language, signal) {
            const speech = this.config.speech ?? speechConfig({});
            const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.assistanceTimeoutMs)]);
            const text = await this.trackJob(readingText(this.ctx, agent, recording, { ...speech, language }, lifetime));
            lifetime.throwIfAborted();
            return text;
        }
        synthesizeSpeechInternal(request, signal) {
            const liveConfig = this.ctx.get('studentTts')?.config;
            return synthesizeCompanionSpeech({
                ...(liveConfig ? { config: liveConfig } : {}),
                request,
                signal,
                ffmpegPath: this.config.speech?.ffmpegPath ?? 'ffmpeg',
                resolveApiKey: async (ref) => resolveCredentialString(await this.ctx.credentials.resolve(credentialRef(ref))) ?? '',
            });
        }
        findInboxMessage(agent, rpcId) {
            return agent.session.snapshotEvents()
                .flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
                .find(item => item.source.kind === 'user' && 'rpcId' in item.source && item.source.rpcId === rpcId);
        }
        async withRecords(sessionId, signal, fn) {
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                const store = records.ensure({ agent, signal }), owner = store.courseOwner();
                return fn({ agent, records, workspace, store, owner, ownerKey: JSON.stringify(owner) });
            });
        }
        /** Synthesize short spoken guidance for the learning companion using configured local/browser/external policy.
         * @param sessionId - Authorized main Session identity.
         * @param request - Companion text, optional language, voice and playback speed.
         * @param signal - Cancels in-flight local or external TTS synthesis.
         * @returns Either base64 audio bytes for real-time lip-sync or browser-TTS delegation.
         */
        async synthesizeSpeech(sessionId, request, signal) {
            signal.throwIfAborted();
            await this.resolveMainSessionHeader(sessionId, '请选择一个学习会话', false);
            return this.synthesizeSpeechInternal(request, AbortSignal.any([signal, this.shutdown.signal]));
        }
        /** Render a HyperFrames-compatible study explainer into a local MP4 video with optional Student TTS narration.
         * @param sessionId - Authorized main Session identity owning the workspace.
         * @param request - Validated explainer HTML, title, fps, and audio/save options.
         * @param signal - Cancels headless browser capture or FFmpeg muxing.
         * @returns Encoded MP4 metadata, workspace relative path when saved, and inline base64 when under the wire cap.
         */
        async renderExplainerMp4(sessionId, request, signal) {
            signal.throwIfAborted();
            const header = await this.resolveMainSessionHeader(sessionId, '请选择一个学习工作区后再导出视频');
            try {
                return await this.trackJob(renderExplainerMp4({
                    request, workspaceDir: header.cwd, ffmpegPath: this.config.speech?.ffmpegPath ?? 'ffmpeg',
                    signal: AbortSignal.any([signal, this.shutdown.signal]),
                    synthesizeSpeech: (ttsReq, ttsSignal) => this.synthesizeSpeechInternal(ttsReq, ttsSignal),
                }));
            }
            catch (error) {
                if (error instanceof RemoteError)
                    throw error;
                throw badRequest(error instanceof Error ? error.message : '本地导出 MP4 失败');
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
            const cwd = (await this.resolveMainSessionHeader(sessionId, '请选择一个学习工作区')).cwd;
            const fs = this.ctx.fs, root = await fs.resolve(cwd, { signal });
            const target = async (path, signal) => {
                const resolved = await fs.resolve(path, { cwd, signal });
                if (!fs.contains(root, resolved))
                    throw badRequest('课本文件必须位于所选工作区');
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
                    throw badRequest('音频已移除，请刷新知识库');
                return { kind: 'audio', data: (await records.audio.bytesAsync(recording)).toString('base64'), mediaType: recording.mediaType };
            }
            const value = await readKnowledge(cwd, records?.files(files) ?? files, request, signal);
            if (value.kind === 'catalog') {
                const coursesByBook = records?.chapterCoursesByBook();
                for (const book of value.books) {
                    book.courses = coursesByBook?.get(book.book.id) ?? [];
                    if (records)
                        book.prerequisites = records.knowledgePoints.prerequisites(JSON.stringify(records.courseOwner()), book.book.id);
                    book.audio = records?.audio.list(book.book.id) ?? [];
                    book.transcripts = Object.fromEntries(book.audio.map(item => [item.id, records.audio.transcriptSummary(item.id, item.sha256)]));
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
        /** List retained Student worker sessions for the authorized learning workspace.
         * @param sessionId - Main Session that owns the task directory.
         * @param signal - Cancels session indexing and title reads.
         * @returns Recent task records without exposing another workspace's sessions.
         */
        async textbookTaskSessions(sessionId, signal) {
            const header = await this.resolveMainSessionHeader(sessionId, '请选择一个学习工作区');
            const directory = join(this.ctx.studentRecords.root, 'student-imports', createHash('sha256').update(header.cwd).digest('hex'));
            let cwd;
            try {
                cwd = await realpath(directory);
            }
            catch (error) {
                if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
                    return [];
                throw error;
            }
            const records = (await this.ctx.sessionQuery.listSessions(signal))
                .filter(record => record.header.cwd === cwd && isStudentTaskSession(record.header.id) && !record.header.parentSession && record.header.origin !== 'subagent')
                .sort((left, right) => right.header.createdAt - left.header.createdAt)
                .slice(0, 100);
            const titles = await this.ctx.sessionQuery.readTitleSnapshots(records.map(record => record.header.id), signal);
            return this.wire(records.map(({ header: task }, index) => ({
                id: task.id,
                title: titles[index]?.status === 'fulfilled' ? titles[index].value.title?.title ?? '' : '',
                createdAt: task.createdAt,
            })));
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
            const input = audioUploadSchema.parse(request);
            const { lesson } = selectedKnowledgeLesson((await this.readCatalog(sessionId, signal, 'Read the textbook catalog before importing audio.', false)).books, input);
            return this.withRecords(sessionId, signal, ({ store }) => store.audio.upload(input, lesson, signal));
        }
        /** Remove a demonstration from the library while retaining sources of existing courses.
         * @param sessionId - Authorized main Session owning the textbook.
         * @param bookId - Owning textbook.
         * @param audioId - Recording association to remove.
         * @param signal - Cancels before the mutation.
         */
        async textbookAudioRemove(sessionId, bookId, audioId, signal) {
            await this.withRecords(sessionId, signal, ({ store }) => { store.audio.remove(bookId, audioId); });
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
        /** Import and review one school paper with authorized workspace access.
         * @param sessionId - Active study session.
         * @param request - Page or manifest command.
         * @param signal - Cancels transcription before commit.
         * @returns Paper metadata or one reviewed page.
         */
        async schoolPapers(sessionId, request, signal) {
            const c = schoolCommandSchema.parse(request);
            if (c.action === 'transcribe') {
                const { agent, owner, batch, image } = await this.withRecords(sessionId, signal, async ({ store, ownerKey, agent }) => {
                    const page = store.school.page(ownerKey, c.id, c.pageId);
                    if (page.reviewed || page.revision !== c.revision)
                        throw badRequest('本页已有核对记录或已更新');
                    return { agent, owner: ownerKey, batch: store.mistakes.batch(c.id), image: await store.mistakes.imageAsync(c.id, c.pageId) };
                });
                const questions = await this.trackJob(transcribeSchoolPage(this.ctx, agent, batch, c.pageId, image.bytes, AbortSignal.any([signal, this.shutdown.signal])));
                return this.withRecords(sessionId, signal, ({ store, ownerKey }) => {
                    if (owner !== ownerKey)
                        throw badRequest('学习档案已切换，请刷新');
                    const page = store.school.save(owner, sessionId, { ...c, action: 'review', operationId: crypto.randomUUID(), questions }, false, this.config.maxWireBytes);
                    return this.wireJson({ page, paper: store.school.paper(owner, c.id) });
                });
            }
            return this.withRecords(sessionId, signal, async ({ store, ownerKey }) => {
                const school = store.school;
                if (c.action === 'list')
                    return this.wireJson({ papers: school.list(ownerKey) });
                if (c.action === 'practice')
                    return this.wireJson({ versionId: school.practice(ownerKey, c.id) });
                if (c.action === 'create' || c.action === 'adopt')
                    return this.wireJson({ paper: school.create(ownerKey, c) });
                if (c.action === 'upload')
                    return this.wireJson({ paper: await school.upload(ownerKey, c.id, c.pageId, Buffer.from(c.data, 'base64')) });
                if (c.action === 'image') {
                    school.paper(ownerKey, c.id);
                    const image = await store.mistakes.imageAsync(c.id, c.pageId);
                    // Originals have the same upload limit and digest checks as mistakeImage.
                    return { image: { data: image.bytes.toString('base64'), mediaType: image.mediaType } };
                }
                const page = c.action === 'page' ? school.page(ownerKey, c.id, c.pageId) : school.save(ownerKey, sessionId, c, true, this.config.maxWireBytes);
                return this.wireJson({ page, paper: school.paper(ownerKey, c.id) });
            });
        }
        /** Current mistake operations share the phone validation and storage owner.
         * @param sessionId - Authorized main Session.
         * @param request - Validated operation, including observed revision for mutations.
         * @param signal - Cancellation while resolving the Session.
         * @returns Current records and pagination cursors; stale mutations reject.
         */
        async mistakes(sessionId, request, signal) {
            const command = mistakeCommandSchema.parse(request);
            return this.wireJson(await this.ctx.studentMistakes.command(await this.textbookAgent(sessionId, signal), command));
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
        /** Browse and maintain the authorized learner's knowledge graph.
         * @param sessionId - Authorized main Session.
         * @param request - Graph query or edit.
         * @param signal - Cancels access to the workspace.
         * @returns Points, typed relations and the selected point's evidence.
         */
        async knowledgeGraph(sessionId, request, signal) {
            return this.withRecords(sessionId, signal, ({ store }) => this.wireJson(store.graph(graphCommandSchema.parse(request))));
        }
        /** Review bank questions and run independent activities for this learner and term.
         * @param sessionId - Authorized main Session.
         * @param request - Question, assignment, practice or paper operation.
         * @param signal - Cancels access to the workspace.
         * @returns Scoped results for the question bank and its activity editor.
         */
        async questionBank(sessionId, request, signal) {
            return this.withRecords(sessionId, signal, ({ store, ownerKey }) => this.wireJson(store.bank.command(ownerKey, sessionId, bankCommandSchema.parse(request))));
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
            const listWorkbooks = (books) => records.run(workspace, async () => store.workbooks.command(owner, sessionId, { action: 'list' }, books));
            if (c.action === 'plan' || c.action === 'queue') {
                const catalog = await this.readCatalog(sessionId, signal, '请先读取教材目录', false), listed = await listWorkbooks(catalog.books);
                const workbook = listed.books?.find(value => value.id === c.workbookId && !value.archived);
                const candidates = listed.pages?.filter(page => page.workbookId === c.workbookId) ?? [];
                if (!workbook || new Set(c.pageIds).size !== c.pageIds.length || c.pageIds.some(id => !candidates.some(page => page.id === id)))
                    throw new Error('所选照片不属于当前练习册');
                const index = catalog.books.find(value => value.book.id === workbook.bookId && isCurrentBook(value, workbook.subject));
                if (!index?.index)
                    throw new Error('请先确认当前教材目录');
                const plan = this.ctx.studentTextbooks.workbookPlan(agent, c.pageIds, c.kind);
                if (c.action === 'plan')
                    return { plan };
                if (c.indexHash !== index.index.review.candidateSha256)
                    throw new Error('教材目录已变化，请刷新后重新选择');
                const model = mainModel(agent);
                if (!model || !plan.configured)
                    throw new Error('请先选择支持图片的主模型，并配置 Jev API Key 和可用审核预算');
                const pages = candidates.filter(page => c.pageIds.includes(page.id));
                if (pages.some(page => page.state !== 'photo' || page.total || page.done))
                    throw new Error('所选页已有识别或作答内容，请只选择未处理照片');
                await records.run(workspace, async () => {
                    const items = pages.map(summary => {
                        const page = store.workbooks.page(owner, summary.id), intake = store.workbooks.intake.get(page), org = intake.organization;
                        if (intake.pageRevision !== page.revision)
                            throw new Error('所选页已更新，请刷新');
                        if (c.kind === 'organize' && !intake.preflight)
                            throw new Error('请先运行免费本地预检');
                        const comprehensive = org && isUnassignedAssessment(org);
                        const unresolved = [...(org?.issues ?? []).filter(issue => issue !== 'lesson' || !comprehensive), ...(intake.preflight?.warnings.length ? ['quality'] : []), ...(intake.preflight?.duplicateOf ? ['duplicate'] : [])];
                        if (c.kind === 'transcribe' && (intake.approval === 'pending' || intake.pageRevision !== page.revision || !org || !['practice', 'test'].includes(org.role) || !!org.duplicateOf || (!org.lessons.length && !comprehensive) || !org.printedPage || unresolved.some(issue => !intake.acceptedIssues.includes(issue)) || intake.indexHash !== c.indexHash))
                            throw new Error('精转写前，请先完成页码、重复、异常和课文关联核对');
                        return { pageId: page.id, revision: page.revision, phase: 'queued', message: '' };
                    });
                    const job = { id: c.requestId, workbookId: c.workbookId, owner, sessionId, kind: c.kind, state: 'queued', model, indexHash: c.indexHash, retryUncertain: c.retryUncertain, createdAt: Date.now(), message: '', items };
                    const prior = store.workbooks.intake.jobs(owner).find(value => value.id === job.id);
                    if (prior) {
                        const identity = (v) => JSON.stringify({ workbookId: v.workbookId, owner: v.owner, sessionId: v.sessionId, kind: v.kind, model: v.model, indexHash: v.indexHash, items: v.items.map(i => [i.pageId, i.revision]) });
                        if (identity(prior) !== identity(job))
                            throw new Error('处理请求编号已被使用');
                        return;
                    }
                    store.workbooks.intake.saveJob(job);
                });
                this.ctx.studentTextbooks.wakeWorkbooks(agent);
                return listWorkbooks(catalog.books);
            }
            if (c.action === 'pause' || c.action === 'resume') {
                const catalog = await this.readCatalog(sessionId, signal, '无法读取教材目录', false);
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
                return listWorkbooks(catalog.books);
            }
            if (c.action === 'recognize')
                throw new Error('逐页转写已并入可暂停的批量任务，请先核对页面整理，再查看费用计划并启动');
            const catalog = ['image', 'page', 'archive'].includes(c.action) ? undefined : await this.knowledge(sessionId, { kind: 'catalog' }, signal);
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                if (JSON.stringify(store.courseOwner()) !== owner)
                    throw new Error('学习档案已变化，请刷新');
                if ((c.action === 'review-skills' || c.action === 'assign' || c.action === 'reconcile') && catalog?.kind === 'catalog') {
                    const id = c.action === 'reconcile' ? c.workbookId : store.workbooks.page(owner, c.pageId).workbookId;
                    const workbook = store.workbooks.snapshot(owner).books.find(w => w.id === id);
                    const row = workbook && store.read(`.study/textbooks/${workbook.bookId}/knowledge.json`);
                    if (!row || JSON.parse(row.body).review?.candidateSha256 !== c.indexHash)
                        throw new Error('教材目录已变化，请刷新后重新选择');
                }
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
            const command = examCommandSchema.parse(request);
            return this.withRecords(sessionId, signal, async ({ workspace, store, owner, ownerKey }) => {
                if (command.action === 'start') {
                    const { version } = store.exams.getVersion(command.versionId, ownerKey);
                    const recordings = version.questions.flatMap(q => [q.audio, q.audioPrompt?.kind === 'recording' ? q.audioPrompt : undefined]).filter(Boolean);
                    if (recordings.length) {
                        const book = (await this.readCatalog(sessionId, signal)).books.find(item => item.book.id === version.bookId);
                        if (recordings.some(binding => binding && !book?.audio?.some(audio => audio.id === binding.audioId && audio.sha256 === binding.sha256))) {
                            throw badRequest('听力音频已变化或不属于当前教材，请重新绑定');
                        }
                    }
                }
                if (command.action === 'save-draft' || command.action === 'seal') {
                    const version = command.action === 'save-draft' ? command.version : store.exams.getVersion(command.versionId, ownerKey).version;
                    if (!version.bookId && version.questions.every(q => q.bankQuestionId)) {
                        return this.wireJson(store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, command));
                    }
                    const book = (await this.readCatalog(sessionId, signal)).books.find(item => item.book.id === version.bookId);
                    if (!book?.index || book.indexState !== 'current')
                        throw badRequest('教材目录已变化或尚未确认，请刷新后选择知识点');
                    const workbook = version.questions.some(q => q.workbookRef) ? store.workbooks.snapshot(ownerKey) : undefined;
                    for (const question of version.questions) {
                        const ref = question.workbookRef;
                        if (ref && workbook) {
                            const page = workbook.pages.find(p => p.id === ref.pageId && p.workbookId === ref.workbookId && !p.archived);
                            if (!page || !workbook.books.some(w => w.id === ref.workbookId && w.bookId === book.book.id && !w.archived) ||
                                page.indexHash !== book.index.review.candidateSha256)
                                throw badRequest('同步练习来源已变化，请重新出卷');
                            const index = ref.questionIndex;
                            if (index !== undefined) {
                                const source = workbookExamSource(book, page, index, ref.mode);
                                if (page.questions[index]?.prompt.trim().slice(0, 4000) !== question.prompt ||
                                    JSON.stringify(ref.knowledgePointIds) !== JSON.stringify(source.workbookRef.knowledgePointIds) ||
                                    question.concepts.length !== source.concepts.length || question.concepts.some((c, i) => !sameConcept(c, source.concepts[i])))
                                    throw badRequest('同步练习题目或知识点已变化，请重新出卷');
                            }
                            else if (ref.knowledgePointIds)
                                throw badRequest('缺少同步练习题号');
                        }
                        for (const binding of [question.audio, question.audioPrompt?.kind === 'recording' ? question.audioPrompt : undefined]) {
                            if (binding && !book.audio?.some(audio => audio.id === binding.audioId && audio.sha256 === binding.sha256))
                                throw badRequest('听力音频已变化或不属于当前教材，请重新绑定');
                        }
                    }
                    const options = conceptOptions(book, version.subject);
                    for (const question of version.questions)
                        for (const reference of question.concepts) {
                            if (question.chineseSheet || question.englishSheet) {
                                const subject = question.chineseSheet ? 'chinese' : 'english';
                                const entryId = question.chineseSheet?.wordbookEntryId ?? question.englishSheet?.wordbookEntryId;
                                const entry = entryId && (subject === 'chinese' ? store.chineseWordbook : store.vocabulary).byIds(ownerKey, [entryId])[0];
                                const allowed = entryId ? (entry ? entryConcepts(book, subject, entry, reference.lessonId) : []) : options;
                                if (subject !== version.subject || !allowed.some(option => sameConcept(option, reference)))
                                    throw badRequest('听写题来源已变化，请逐题重新关联当前课页的知识点');
                                continue;
                            }
                            const concept = reference.bookId === book.book.id && reference.indexSha256 === book.index.review.candidateSha256
                                ? book.index.concepts.find(item => item.id === reference.conceptId && item.name === reference.conceptTitle) : undefined;
                            const source = concept?.sources.find(item => item.lessonId === reference.lessonId && (!reference.pageId || item.pageId === reference.pageId));
                            const page = source && book.pages.find(item => item.id === source.pageId);
                            if (!concept || !source || reference.pageId && source.pageId !== reference.pageId || reference.contentSha256 && page?.contentSha256 !== reference.contentSha256) {
                                throw badRequest('题目知识点或教材版本已变化，请重新关联后保存');
                            }
                            reference.pageId = source.pageId;
                            reference.contentSha256 = page?.contentSha256;
                        }
                }
                const result = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, command);
                signal.throwIfAborted();
                return this.wireJson(command.action === 'list' || 'id' in result ? { ...result, workspaceId: sha256(workspace) } : result);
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
            const inputHash = sha256(canonical({ owner, input })), store = records.ensure({ agent, signal });
            const prior = await records.run(workspace, async () => store.exams.beginGeneration(input.requestId, inputHash));
            if (prior)
                return prior;
            const book = (await this.readCatalog(sessionId, signal)).books.find(item => item.book.id === input.bookId);
            if (!isCurrentBook(book, input.subject) || book.index.review.candidateSha256 !== input.indexSha256)
                throw badRequest('教材目录已变化或尚未确认，请刷新后重新选择');
            if (input.lessonIds.some(id => !book.index.lessons.some(lesson => lesson.id === id && !lesson.supplemental)))
                throw badRequest('所选课文不属于当前教材目录');
            const sources = input.conceptIds.map(id => {
                const concept = book.index.concepts.find(row => row.id === id), source = concept?.sources.find(row => input.lessonIds.includes(row.lessonId));
                const page = source && book.pages.find(row => row.id === source.pageId && row.status === 'confirmed' && row.hasContent);
                if (!concept || !source || !page?.contentSha256)
                    throw badRequest('知识点或来源页面已变化，请重新选择');
                return { concept, source, page };
            });
            const pageIds = [...new Set(sources.map(row => row.page.id))];
            if (pageIds.length > 20)
                throw badRequest('一次出卷最多选择 20 页课文');
            const pageText = new Map();
            let byteCount = 0;
            for (const pageId of pageIds) {
                const page = book.pages.find(row => row.id === pageId);
                const reply = await this.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal);
                if (reply.kind !== 'page' || !reply.page.content)
                    throw badRequest('课文内容无法读取，请刷新知识库');
                if ((byteCount += Buffer.byteLength(reply.markdown)) > 120_000)
                    throw badRequest('所选课文内容较多，请缩小出卷范围');
                pageText.set(pageId, reply.markdown);
            }
            const materials = sources.map(({ concept, source, page }) => ({
                reference: { bookId: input.bookId, indexSha256: input.indexSha256, conceptId: concept.id, conceptTitle: concept.name, lessonId: source.lessonId, pageId: page.id, contentSha256: page.contentSha256 },
                definition: concept.definition, example: concept.example, text: pageText.get(page.id),
            }));
            if (!agent.model.current())
                throw badRequest('请先选择学习会话的主模型');
            signal.throwIfAborted();
            const reserved = await records.run(workspace, async () => store.exams.reserveGeneration(input.requestId, inputHash));
            if (reserved)
                return reserved;
            const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.assistanceTimeoutMs)]);
            const learnerGrade = store.learningProfile.read(ownerKey).fields.grade;
            return this.trackJob((async () => {
                try {
                    const { questions, passages } = await generateExamQuestions(this.ctx, agent, input, materials, this.assistanceTimeoutMs, lifetime, learnerGrade);
                    const version = { paperId: input.paperId, title: input.title, subject: input.subject, bookId: input.bookId, firstMode: input.firstMode, scopeTitle: input.scopeTitle, rules: input.rules, ...(passages?.length ? { passages } : {}), questions, totalPoints: input.totalPoints };
                    return await records.run(workspace, async () => store.exams.commitGeneratedDraft(ownerKey, input.requestId, inputHash, version));
                }
                catch (error) {
                    await records.run(workspace, async () => store.exams.failGeneration(input.requestId)).catch(() => undefined);
                    throw error;
                }
            })());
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
            const book = (await this.readCatalog(sessionId, signal)).books.find(item => item.book.id === bookId);
            if (!isCurrentBook(book, 'chinese'))
                throw badRequest('请选择已启用的语文课本');
            const lesson = book.index.lessons.find(item => item.id === lessonId && !item.supplemental);
            if (!lesson)
                throw badRequest('课文不存在');
            const texts = [];
            for (const pageId of lesson.pageIds) {
                const page = book.pages.find(item => item.id === pageId && item.status === 'confirmed' && item.hasContent);
                if (!page)
                    throw badRequest('请先完成本课全部课页校对');
                const reply = await this.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal);
                if (reply.kind !== 'page' || !reply.markdown)
                    throw badRequest('课文内容无法读取，请刷新知识库');
                texts.push(reply.markdown);
            }
            return splitChinesePassages(texts);
        }
        async resolveDictationContext(sessionId, subject, input, signal) {
            const agent = await this.textbookAgent(sessionId, signal), records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            const owner = records.current(workspace).courseOwner(), ownerKey = JSON.stringify(owner);
            const book = (await this.readCatalog(sessionId, signal)).books.find(item => item.book.id === input.bookId);
            if (!isCurrentBook(book, subject) || book.index.review.candidateSha256 !== input.indexSha256) {
                throw badRequest(`${subject === 'chinese' ? '语文' : '英语'}教材目录已变化或尚未确认，请刷新后重新选择`);
            }
            const lesson = book.index.lessons.find(item => item.id === input.lessonId && !item.supplemental);
            if (!lesson)
                throw badRequest('所选课文不属于当前教材目录');
            const examConcept = conceptOptions(book, subject).find(item => item.lessonId === lesson.id);
            if (!examConcept)
                throw badRequest('所选课文暂无已审核知识点或已确认课页');
            return { agent, records, workspace, owner, ownerKey, book, lesson, examConcept };
        }
        async listSubjectMistakes(sessionId, subject, signal, ids) {
            const agent = await this.textbookAgent(sessionId, signal), records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            return records.run(workspace, async () => {
                signal.throwIfAborted();
                const current = records.current(workspace), subjectBatches = new Set(current.mistakes.batches().filter(b => b.subject === subject).map(b => b.id));
                const confirmed = current.mistakes.questions().filter(q => q.confirmed && subjectBatches.has(q.batchId));
                return ids ? ids.map(id => confirmed.find(q => q.id === id)).filter((item) => !!item) : confirmed.filter(q => q.reference.trim().length > 0);
            });
        }
        async saveExamDraft(records, workspace, agent, owner, ownerKey, sessionId, requestId, version, errorMessage, signal) {
            const result = await records.run(workspace, async () => {
                signal.throwIfAborted();
                return records.ensure({ agent, signal }).exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId, version });
            });
            if (!('version' in result))
                throw badRequest(errorMessage);
            return result;
        }
        async resolveDictationWordbook(ctx, subject, entryIds, load, missingMessage) {
            const entries = await ctx.records.run(ctx.workspace, async () => load(ctx.records.current(ctx.workspace)));
            if (entries.length !== entryIds.length)
                throw badRequest(missingMessage);
            const bindings = new Map(entries.map(entry => {
                const concept = entryConcepts(ctx.book, subject, entry, ctx.lesson.id)[0];
                if (!concept)
                    throw badRequest(`条目「${entry.term}」缺少当前来源课页的知识点，请重新选择`);
                return [entry.id, concept];
            }));
            return { entries, bindings };
        }
        /** Deterministically create an editable Chinese dictation or recitation paper draft without calling a model.
         * @param sessionId - Authorized main Session.
         * @param request - Selected Chinese wordbook entries or confirmed lesson sentences and print grid style.
         * @param signal - Cancellation before saving the draft.
         * @returns The saved draft receipt, idempotent by requestId.
         */
        async createChineseDictationPaper(sessionId, request, signal) {
            const input = chineseDictationPaperRequestSchema.parse(request);
            const ctx = await this.resolveDictationContext(sessionId, 'chinese', input, signal);
            let version;
            if (input.source === 'wordbook') {
                const { entries, bindings } = await this.resolveDictationWordbook(ctx, 'chinese', input.entryIds, s => s.chineseWordbook.byIds(ctx.ownerKey, input.entryIds), '部分语文字词已移除，请刷新后重新选择');
                version = buildChineseDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept, entryConcepts: bindings }, { entries });
            }
            else if (input.source === 'mistakes') {
                const mistakes = await this.listSubjectMistakes(sessionId, 'chinese', signal, input.mistakeIds);
                if (mistakes.length !== input.mistakeIds.length)
                    throw badRequest('部分语文错题已变化或未确认，请刷新后重新选择');
                version = buildChineseDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept }, { mistakes });
            }
            else {
                const allSegments = await this.chineseLessonPassages(sessionId, ctx.book.book.id, ctx.lesson.id, signal);
                const segments = input.segmentIndexes.map(index => allSegments[index]).filter((item) => !!item);
                if (segments.length !== input.segmentIndexes.length)
                    throw badRequest('部分课文句子已变化，请刷新后重新选择');
                version = buildChineseDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept }, { segments });
            }
            return this.saveExamDraft(ctx.records, ctx.workspace, ctx.agent, ctx.owner, ctx.ownerKey, sessionId, input.requestId, version, '无法保存听写试卷草稿', signal);
        }
        /** List confirmed Chinese mistakes with reference answers for deterministic retest dictation sheets.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param signal - Cancels store reads.
         * @returns Confirmed Chinese mistakes suitable for re-dictation or re-recitation.
         */
        async listChineseMistakes(sessionId, signal) {
            return this.listSubjectMistakes(sessionId, 'chinese', signal);
        }
        /** Deterministically create an editable English dictation or spelling paper draft without calling a model.
         * @param sessionId - Authorized main Session.
         * @param request - Selected English vocabulary entries or confirmed English mistakes and four-line/lined print style.
         * @param signal - Cancellation before saving the draft.
         * @returns The saved draft receipt, idempotent by requestId.
         */
        async createEnglishDictationPaper(sessionId, request, signal) {
            const input = englishDictationPaperRequestSchema.parse(request);
            const ctx = await this.resolveDictationContext(sessionId, 'english', input, signal);
            let version;
            if (input.source === 'wordbook') {
                const { entries, bindings } = await this.resolveDictationWordbook(ctx, 'english', input.entryIds, s => s.vocabulary.byIds(ctx.ownerKey, input.entryIds), '部分英语生词已移除，请刷新后重新选择');
                version = buildEnglishDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept, entryConcepts: bindings }, { entries });
            }
            else {
                const mistakes = await this.listSubjectMistakes(sessionId, 'english', signal, input.mistakeIds);
                if (mistakes.length !== input.mistakeIds.length)
                    throw badRequest('部分英语错题已变化或未确认，请刷新后重新选择');
                version = buildEnglishDictationDraft(input, { scopeTitle: ctx.lesson.title, concept: ctx.examConcept }, { mistakes });
            }
            return this.saveExamDraft(ctx.records, ctx.workspace, ctx.agent, ctx.owner, ctx.ownerKey, sessionId, input.requestId, version, '无法保存英语听写试卷草稿', signal);
        }
        /** List confirmed English mistakes with reference answers for deterministic re-dictation sheets.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param signal - Cancels store reads.
         * @returns Confirmed English mistakes suitable for re-dictation.
         */
        async listEnglishMistakes(sessionId, signal) {
            return this.listSubjectMistakes(sessionId, 'english', signal);
        }
        /** Build a math or English mistake redo draft (zero-LLM) or transfer-variant consolidation draft for parent sealing.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Selected confirmed math or English mistakes and redo/variant mode.
         * @param signal - Cancels reads or variant generation.
         * @returns Editable ExamVersionReceipt saved as an editable paper.
         */
        async createMistakeExam(sessionId, request, signal) {
            const input = mistakeExamRequestSchema.parse(request);
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
            const catalog = await this.readCatalog(sessionId, signal, '请先刷新教材目录');
            const toExamConcept = (book, concept, src, page) => ({
                bookId: book.book.id, indexSha256: book.index.review.candidateSha256, lessonId: src.lessonId,
                conceptId: concept.id, conceptTitle: concept.name,
                ...(page?.id ? { pageId: page.id } : {}), ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
            });
            const { owner, ownerKey, items, subject } = await records.run(workspace, async () => {
                const store = records.current(workspace), owner = store.courseOwner(), ownerKey = JSON.stringify(owner);
                const batches = new Map(store.mistakes.batches().map(batch => [batch.id, batch]));
                const firstRow = store.mistakes.row('question/' + input.mistakeIds[0]);
                if (!firstRow?.value)
                    throw badRequest('部分错题已移除，请刷新后重试');
                const firstSubject = batches.get(mistakeSchema.parse(firstRow.value).batchId)?.subject;
                const targetSubject = firstSubject === 'english' || firstSubject === 'math' ? firstSubject : undefined;
                if (!targetSubject)
                    throw badRequest('错题组卷仅支持数学或英语错题本中的题目');
                const subjectLabel = targetSubject === 'english' ? '英语' : '数学';
                const subjectBooks = catalog.books.filter(book => isCurrentBook(book, targetSubject));
                if (!subjectBooks.length)
                    throw badRequest(`请先启用已确认的${subjectLabel}课本后再生成错题试卷`);
                const fallbackBook = subjectBooks[0];
                const resolved = [];
                let targetBookId;
                for (const mistakeId of input.mistakeIds) {
                    const row = store.mistakes.row('question/' + mistakeId);
                    if (!row?.value)
                        throw badRequest('部分错题已移除，请刷新后重试');
                    const question = mistakeSchema.parse(row.value);
                    if (!question.confirmed)
                        throw badRequest('只能从已确认的错题生成试卷');
                    const batch = batches.get(question.batchId);
                    if (batch?.subject !== targetSubject)
                        throw badRequest('同一份错题试卷须选择同一学科的错题');
                    let matchedConcept;
                    for (const link of question.links) {
                        const book = subjectBooks.find(b => b.book.id === link.bookId && (!targetBookId || b.book.id === targetBookId));
                        if (!book)
                            continue;
                        if (!link.conceptId || link.indexSha256 && link.indexSha256 !== book.index.review.candidateSha256)
                            continue;
                        const concept = book.index.concepts.find(c => c.id === link.conceptId);
                        const src = concept?.sources.find(s => s.pageId === link.pageId && (!link.lessonId || s.lessonId === link.lessonId));
                        if (!book.pages.some(page => page.id === link.pageId && page.contentSha256 === link.contentSha256))
                            continue;
                        if (concept && src) {
                            targetBookId ??= book.book.id;
                            matchedConcept = toExamConcept(book, concept, src, book.pages.find(p => p.id === (src.pageId ?? link.pageId)));
                            break;
                        }
                    }
                    resolved.push({ mistake: question, revision: row.revision, ...(matchedConcept ? { concept: matchedConcept } : {}), bookId: matchedConcept?.bookId ?? targetBookId ?? fallbackBook.book.id, sourceTitle: batch.title });
                }
                return { owner, ownerKey, items: resolved, subject: targetSubject };
            });
            const version = input.mode === 'redo'
                ? buildMistakeRedoDraft(input, items, subject)
                : await this.trackJob(generateMistakeVariantDraft(this.ctx, agent, input, items, this.assistanceTimeoutMs, AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.assistanceTimeoutMs)]), subject));
            return this.saveExamDraft(records, workspace, agent, owner, ownerKey, sessionId, input.requestId, version, '无法保存错题试卷草稿', signal);
        }
        /** Update cadence review completion, English daily continuity touch, or Chinese reading accumulation.
         * @param sessionId - Authorized main Student session.
         * @param command - Validated cadence mutation command.
         * @param signal - Cancellation before committing.
         * @returns Updated window check-in, English touch, or reading entry receipt.
         */
        async cadence(sessionId, command, signal) {
            const input = cadenceCommandSchema.parse(command);
            return this.withRecords(sessionId, signal, ({ store, ownerKey }) => {
                if (input.action === 'complete-item')
                    return { checkIn: store.cadence.setItemDone(ownerKey, input.period, input.windowKey, input.itemKind, input.itemKey, input.done) };
                if (input.action === 'english-touch')
                    return { englishTouch: store.cadence.recordEnglishTouch(ownerKey, { date: input.date, kind: input.kind, ...(input.note ? { note: input.note } : {}) }) };
                if (input.action === 'log-reading') {
                    const contentChars = input.content ? (input.content.match(/[\p{Script=Han}]/gu)?.length ?? input.content.replace(/\s+/gu, '').length) : 0;
                    const chars = input.chars ?? (contentChars > 0 ? contentChars : (input.pages ?? 0) * 250);
                    return {
                        reading: store.cadence.logReading(ownerKey, {
                            date: input.date, title: input.title, category: input.category, chars, pages: input.pages ?? 0,
                            ...(input.sourceKey ? { sourceKey: input.sourceKey } : {}), ...(input.content ? { content: input.content } : {}), note: input.note ?? '',
                        }),
                    };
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
            const genreToCategory = (genre) => genre === 'science' ? 'science' : genre === 'poem' ? 'poem' : genre === 'story' || genre === 'fable' ? 'story' : 'book';
            return this.withRecords(sessionId, signal, async ({ store, ownerKey }) => {
                const recommendations = recommendBooksForGrade(store.learningProfile.read(ownerKey).fields.grade), now = Date.now();
                const reply = (extra = {}) => ({
                    books: store.reading.listBooks(ownerKey),
                    passages: store.reading.listPassages(ownerKey),
                    recommendations,
                    ...extra,
                });
                if (input.action === 'list')
                    return reply();
                if (input.action === 'add-book')
                    return store.reading.transaction(() => {
                        const updatedBook = store.reading.addBook(ownerKey, {
                            title: input.title, genre: input.genre, totalPages: input.totalPages, now,
                            ...(input.author ? { author: input.author } : {}), ...(input.currentPage !== undefined ? { currentPage: input.currentPage } : {}),
                            ...(input.catalogId ? { catalogId: input.catalogId } : {}), ...(input.note ? { note: input.note } : {}),
                        });
                        return reply({ updatedBook });
                    });
                if (input.action === 'update-book-progress')
                    return store.reading.transaction(() => {
                        const { book, deltaPages } = store.reading.updateBookProgress(ownerKey, input.id, input.currentPage, input.note, now);
                        if (deltaPages > 0) {
                            store.cadence.logReading(ownerKey, {
                                date: input.date, title: `${book.title}（P.${book.currentPage}/${book.totalPages}）`, category: genreToCategory(book.genre),
                                chars: deltaPages * book.charsPerPage, pages: deltaPages, sourceKey: `rbook:${book.id}:${input.date}:${book.currentPage}`, note: input.note ?? '', at: now,
                            });
                        }
                        return reply({ updatedBook: book });
                    });
                if (input.action === 'remove-book') {
                    store.reading.removeBook(ownerKey, input.id);
                    return reply();
                }
                if (input.action === 'import-passages')
                    return store.reading.transaction(() => {
                        const parsed = input.files.flatMap(file => parseImportedReadingFile(file.filename, file.content));
                        if (!parsed.length)
                            throw new RemoteError('gateway/bad-request', '没有识别到可导入的正文内容', {});
                        return reply({ importedCount: store.reading.importPassages(ownerKey, input.genre, parsed, now).length });
                    });
                if (input.action === 'mark-passage-read')
                    return store.reading.transaction(() => {
                        const passage = store.reading.markPassageRead(ownerKey, input.id, now);
                        store.cadence.logReading(ownerKey, {
                            date: input.date, title: passage.title, category: genreToCategory(passage.genre), chars: passage.chars,
                            pages: Math.max(1, Math.round(passage.chars / 250)), sourceKey: `rpas:${passage.id}`, note: passage.sourceLabel, at: now,
                        });
                        return reply({ updatedPassage: passage });
                    });
                if (input.action === 'capture-word') {
                    const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                    const zhBook = catalog.kind === 'catalog' ? catalog.books.find(b => isCurrentBook(b, 'chinese')) : undefined;
                    const firstLesson = zhBook?.index.lessons.find(l => !l.supplemental && l.pageIds.length > 0);
                    const firstPage = firstLesson && zhBook?.pages.find(p => firstLesson.pageIds.includes(p.id) && p.status === 'confirmed' && p.contentSha256);
                    if (!zhBook || !firstLesson || !firstPage?.contentSha256)
                        throw badRequest('请先启用至少一本已校对的语文课本，才能把好词收进语文字词本');
                    store.chineseWordbook.command(ownerKey, {
                        action: 'add', requestId: `rcap_${now}`, term: input.term, category: input.category,
                        note: input.passageTitle ? `课外阅读 · 《${input.passageTitle}》` : '课外阅读积累',
                        source: { bookId: zhBook.book.id, lessonId: firstLesson.id, pageId: firstPage.id, indexSha256: zhBook.index.review.candidateSha256, contentSha256: firstPage.contentSha256 },
                    }, now);
                    return reply();
                }
                store.reading.removePassage(ownerKey, input.id);
                return reply();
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
            const book = (await this.readCatalog(sessionId, signal, '请先刷新教材目录')).books.find(b => isCurrentBook(b, input.subject));
            if (!book)
                throw badRequest('请先启用对应学科的已审核课本后再生成复习卷');
            const now = Date.now(), win = calendarWindows(now)[input.period];
            const periodSummary = (await this.ctx.get('studentProfile')?.read(sessionId, {}, signal))?.cadence?.periods[input.period];
            if (!periodSummary || periodSummary.windowKey !== input.windowKey || win.windowKey !== input.windowKey)
                throw badRequest('复习周期已变化，请刷新后重试');
            return this.withRecords(sessionId, signal, ({ store, owner, ownerKey }) => {
                const wbSnap = store.workbooks.snapshot(ownerKey);
                const ids = periodSummary.paperMistakeIds ?? periodSummary.mistakes.map(item => item.mistakeId);
                const { mistakeSources, workbookSources } = cadenceSources(book, periodSummary.lessons, ids, {
                    mistakes: store.mistakes.questionsWithRevision(), batches: store.mistakes.batches(),
                    workbooks: wbSnap.books, workbookPages: wbSnap.pages, workbookQuestionIds: store.workbooks.questionIds(ownerKey),
                });
                const version = buildCadenceReviewPaper(input, book, mistakeSources, workbookSources);
                return store.transaction(() => {
                    const saved = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId: input.requestId, version });
                    if (!('version' in saved))
                        throw new RemoteError('gateway/bad-request', '无法保存复习卷草稿', {});
                    store.cadence.recordExamVersion(ownerKey, input.period, input.windowKey, saved.version.paperId, now);
                    return saved;
                });
            });
        }
        /** Deterministically bridge workbook practice pages into the structured Exams paper engine, optionally starting an attempt.
         * @param sessionId - Authorized main Session owning the workspace records.
         * @param request - Workbook, textbook, page IDs, first mode, start-now flag and unfinished-only scope.
         * @param signal - Cancellation before building, saving or starting the paper.
         * @returns The saved version identity, optional started attempt identity and draft receipt.
         */
        async createWorkbookPaper(sessionId, request, signal) {
            const input = workbookPaperRequestSchema.parse(request);
            const book = (await this.readCatalog(sessionId, signal, '请先刷新教材目录')).books.find(item => item.book.id === input.bookId && item.indexState === 'current' && item.index);
            if (!book?.index || book.indexState !== 'current')
                throw badRequest('请先确认当前教材目录后再生成同步练习纸');
            return this.withRecords(sessionId, signal, ({ store, owner, ownerKey }) => {
                const snapshot = store.workbooks.snapshot(ownerKey);
                const workbook = snapshot.books.find(item => item.id === input.workbookId && item.bookId === book.book.id);
                if (!workbook)
                    throw badRequest('所选练习册不属于当前课本或已停用');
                const pages = input.pageIds.map(pageId => store.workbooks.page(ownerKey, pageId));
                if (pages.some(page => page.workbookId !== workbook.id))
                    throw badRequest('所选练习页不属于当前练习册');
                const printedPages = new Map(pages.map(page => {
                    const organization = store.workbooks.intake.get(page).organization;
                    return [page.id, organization?.printedPage ?? ''];
                }));
                const version = buildWorkbookPaper(input, book, workbook, pages, printedPages);
                const saved = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'save-draft', requestId: input.requestId, version });
                if (!('version' in saved))
                    throw badRequest('无法保存同步练习卷草稿');
                if (!input.startNow)
                    return { versionId: saved.versionId, receipt: saved };
                const started = store.exams.command(ownerKey, owner.learnerId, owner.termId, sessionId, sessionId, { action: 'start', requestId: `${input.requestId.slice(0, 76)}-a`, paperId: version.paperId, versionId: saved.versionId, mode: input.firstMode });
                if (!('id' in started))
                    throw badRequest('无法开始同步练习作答');
                return { versionId: saved.versionId, attemptId: started.id, receipt: saved };
            });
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
            return this.trackJob((async () => {
                try {
                    const answers = await recognizeExam(this.ctx, agent, prepared.version, photos, this.assistanceTimeoutMs, lifetime);
                    return await records.run(workspace, async () => { lifetime.throwIfAborted(); return store.exams.saveTranscription(owner, requestId, attemptId, revision, answers); });
                }
                catch (error) {
                    await records.run(workspace, async () => store.exams.failTranscription(requestId, attemptId)).catch(() => undefined);
                    throw error;
                }
            })());
        }
        /** Read one retained source photo after checking workspace and attempt ownership.
         * @param sessionId - Authorized main Session that owns the paper attempt.
         * @param attemptId - Attempt that references the requested photo.
         * @param photoId - Retained photo identity.
         * @param signal - Cancellation while resolving the Session or reading the image.
         * @returns Base64-encoded original bytes and their media type; missing or foreign photos reject.
         */
        async examImage(sessionId, attemptId, photoId, signal) {
            const agent = await this.textbookAgent(sessionId, signal), recordStore = this.ctx.studentRecords.current(agent.session.header.cwd);
            recordStore.exams.getAttempt(attemptId, JSON.stringify(recordStore.courseOwner()));
            const image = await recordStore.exams.photoAsync(attemptId, photoId);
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
            const agent = await this.mainAgent(sessionId, signal), hash = sha256(canonical(intent));
            return this.submitPanel(agent, request.requestId, hash, signal, async () => {
                const catalog = await this.readCatalog(sessionId, signal, 'Read the current textbook catalog before starting a lesson.', false);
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
            const hash = sha256(canonical(['tutoring', material]));
            const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
            let preloadedCatalog;
            let recitationPayload;
            const title = material.kind === 'mistake' ? mistakeSchema.parse(store.mistakes.row('question/' + material.mistakeId)?.value).stem.slice(0, 160)
                : material.kind === 'mistakes' ? '错题专项 · ' + material.questions.length
                    : await this.knowledge(sessionId, { kind: 'catalog' }, signal).then(async (catalog) => {
                        if (catalog.kind !== 'catalog')
                            return '';
                        preloadedCatalog = catalog;
                        if (material.kind === 'recitation') {
                            const { lessonTitle, ...payload } = await loadRecitationLessonPayload({ agent, signal }, store, material, catalog.books, badRequest);
                            recitationPayload = payload;
                            return '朗读与背诵 · ' + lessonTitle;
                        }
                        const allowSupplemental = ['audio', 'vocabulary', 'chinese-wordbook', 'math-notebook'].includes(material.kind);
                        const { book, lesson } = selectedKnowledgeLesson(catalog.books, material, { allowSupplemental });
                        if (material.kind === 'writing')
                            return (book.subject === 'english' ? '英语写句仿写 · ' : '写话伴学 · ') + lesson.title;
                        return (TUTORING_TITLE_PREFIXES[material.kind] ?? '') + lesson.title;
                    });
            return this.submitPanel(agent, requestId, hash, signal, async () => {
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
            }, { studentLearning: { title, selection: material, material: { title: title.slice(0, 160), owner: store.courseOwner(), selection: material } }, ...(material.kind === 'audio' ? { studentAudio: material } : {}), ...(recitationPayload ? { studentRecitation: recitationPayload } : {}) });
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
            const source = input.source, store = this.ctx.studentRecords.current(agent.session.header.cwd);
            const speech = this.config.speech ?? speechConfig({});
            let reference, language, verifyUnchanged;
            if (source.kind === 'recitation') {
                const { recitation, segment } = recitationSource(agent, source);
                reference = segment.text;
                language = recitation.subject === 'english' ? 'en' : 'zh';
                verifyUnchanged = () => { if (recitationSource(agent, source).segment.text !== reference)
                    throw new Error('朗读分句已更新，请重新开始'); };
            }
            else {
                const { audio, segment } = listeningSource(agent, store, source);
                if (!segment)
                    throw new Error('请先核对逐句文本并选择一句');
                const book = await new TextbookStore(agent.session.header.cwd, store.files(workspaceStudyFiles({ agent, signal }))).book(audio.bookId).catch(() => undefined);
                reference = segment.text;
                language = speechLanguage(speech, book?.subject);
                verifyUnchanged = () => { if (listeningSource(agent, store, source).segment?.text !== reference)
                    throw new Error('分句已更新，请重新加载听读材料'); };
            }
            const text = await this.runReadingCheck(agent, input.recording, language, signal);
            verifyUnchanged();
            return { reference, text };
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
            const agent = await this.textbookAgent(sessionId, signal), hash = sha256(canonical(['answer', input]));
            let material = this.ctx.studentRecent.materialFor(agent.session, input.source);
            if (!material && (input.source.kind === 'listening' || input.source.kind === 'recitation')) {
                const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
                const origin = this.findInboxMessage(agent, input.source.requestId);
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
                    const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal).catch(() => undefined);
                    const scope = resolveFeedbackScope(store, JSON.stringify(store.courseOwner()), material.selection, catalog?.kind === 'catalog' ? catalog.books : [], input.targetId);
                    const scopeHint = JSON.stringify({
                        attemptId: requestId, audioOnly: Boolean(input.recording && !input.answer.trim()),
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
            const records = this.ctx.studentRecords, workspace = agent.session.header.cwd, store = records.current(workspace);
            if (command.action === 'prepare') {
                const catalog = command.selection.kind === 'mistake' ? undefined : await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const prepared = await prepareLocalPractice({ agent, signal }, store, command.selection, catalog?.kind === 'catalog' ? catalog.books : []);
                return prepared.kind === 'audio' ? { kind: 'prepared', prepared } : this.wire({ kind: 'prepared', prepared });
            }
            if (command.action === 'record') {
                const prior = await records.run(workspace, async () => {
                    signal.throwIfAborted();
                    const ensured = records.ensure({ agent, signal });
                    return ensured.practice.retry(JSON.stringify(ensured.courseOwner()), sessionId, command.input);
                });
                if (prior)
                    return this.wire({ kind: 'recorded', ...prior });
                const source = command.input.source;
                const packMaterial = source.kind === 'pack' || source.kind === 'lab3d' ? this.ctx.studentRecent.materialFor(agent.session, { kind: 'aid', callId: source.callId }) : undefined;
                const selection = source.kind === 'pack' || source.kind === 'lab3d' ? packMaterial?.selection : source.selection;
                const catalog = !selection || selection.kind === 'mistake' ? undefined : await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const books = catalog?.kind === 'catalog' ? catalog.books : [];
                return this.wire(await records.run(workspace, async () => {
                    signal.throwIfAborted();
                    const ensured = records.ensure({ agent, signal }), ownerKey = JSON.stringify(ensured.courseOwner());
                    const retry = ensured.practice.retry(ownerKey, sessionId, command.input);
                    if (retry)
                        return { kind: 'recorded', ...retry };
                    const resolved = await resolvePracticeRecord(agent, ensured, workspace, books, this.variantPrefetcher, command.input, signal, packMaterial);
                    signal.throwIfAborted();
                    return { kind: 'recorded', ...ensured.practice.record(ownerKey, sessionId, resolved, Date.now()) };
                }));
            }
            if (command.action === 'check-reading') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const prepared = await prepareLocalPractice({ agent, signal }, store, command.selection, catalog.kind === 'catalog' ? catalog.books : []);
                let reference = '', lang = 'zh';
                if (prepared.kind === 'recitation' && prepared.recitation) {
                    if (command.contentSha256 && command.contentSha256 !== prepared.recitation.contentSha256)
                        throw new Error('朗读背诵材料已更新，请重新打开');
                    lang = prepared.recitation.subject === 'english' ? 'en' : 'zh';
                    const seg = command.segmentId === '__whole__' ? { text: prepared.recitation.segments.map(item => item.text).join('\n') } : prepared.recitation.segments.find(item => item.id === command.segmentId);
                    if (!seg)
                        throw new Error('找不到对应的朗读分句，请重新选择');
                    reference = seg.text;
                }
                else if (prepared.kind === 'audio' && prepared.audio) {
                    const transcript = prepared.audio.transcript;
                    const seg = transcript?.state === 'reviewed' ? transcript.segments.find(item => item.id === command.segmentId) : undefined;
                    if (!seg || (command.transcriptRevision !== undefined && transcript?.revision !== command.transcriptRevision))
                        throw new Error('分句已更新，请重新加载听读材料');
                    reference = seg.text;
                    lang = speechLanguage(this.config.speech ?? speechConfig({}), prepared.subject);
                }
                else
                    throw new Error('请先选择已核对的听读或背诵句子');
                return { kind: 'reading', reference, text: await this.runReadingCheck(agent, command.recording, lang, signal) };
            }
            // prefetch-variant
            const row = store.mistakes.row('question/' + command.mistakeId);
            if (!row || row.revision !== command.revision)
                throw badRequest('错题已更新，请刷新后重试');
            const mistake = mistakeSchema.parse(row.value);
            if (!mistake.confirmed)
                throw badRequest('请先核对原题再生成变式题');
            const rawSubject = store.mistakes.batch(mistake.batchId).subject;
            const subject = rawSubject === 'chinese' || rawSubject === 'math' || rawSubject === 'english' ? rawSubject : 'other';
            const learnerGrade = store.learningProfile.read(JSON.stringify(store.courseOwner())).fields.grade || undefined;
            const result = await this.trackJob(this.variantPrefetcher.getOrGenerate(this.ctx, agent, {
                workspace, mistake, revision: row.revision, subject,
                ...(learnerGrade ? { learnerGrade } : {}), timeoutMs: this.assistanceTimeoutMs,
            }, AbortSignal.any([signal, this.shutdown.signal])));
            return this.wire({ kind: 'variant', ...result });
        }
        async submitPanel(agent, requestId, hash, signal, prepare, details) {
            const admitted = () => {
                const prior = this.findInboxMessage(agent, requestId);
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
        async runNotebookCommand(sessionId, command, signal, spec) {
            const agent = await this.textbookAgent(sessionId, signal);
            const records = this.ctx.get('studentRecords'), workspace = agent.session.header.cwd;
            if (command.action === 'extract') {
                const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
                const book = catalog.kind === 'catalog' ? catalog.books.find(item => item.book.id === command.bookId) : undefined;
                if (!isCurrentBook(book, spec.subject))
                    throw badRequest(spec.bookMissingMessage);
                const lessons = book.index.lessons.filter(lesson => !command.lessonId || lesson.id === command.lessonId);
                if (!lessons.length)
                    throw badRequest('课文不存在');
                const candidates = new Map();
                const pushCandidate = (candidate) => {
                    const key = spec.candidateKey(candidate);
                    if (!candidates.has(key) && candidates.size < 100)
                        candidates.set(key, candidate);
                };
                let confirmed = false;
                for (const lesson of lessons)
                    for (const pageId of lesson.pageIds) {
                        const page = book.pages.find(item => item.id === pageId);
                        if (!page || page.status !== 'confirmed' || !page.hasContent || !page.contentSha256)
                            continue;
                        confirmed = true;
                        const reply = await this.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal);
                        if (reply.kind === 'page')
                            for (const c of spec.extractFromPage(reply.markdown, { bookId: book.book.id, lessonId: lesson.id, pageId, contentSha256: page.contentSha256, indexSha256: book.index.review.candidateSha256 }))
                                pushCandidate(c);
                    }
                if (spec.extractExtra)
                    for (const c of spec.extractExtra(book, command.lessonId)) {
                        confirmed = true;
                        pushCandidate(c);
                    }
                if (!confirmed)
                    throw badRequest('请先校对课文页面');
                return this.wire(await records.run(workspace, async () => {
                    signal.throwIfAborted();
                    const store = records.current(workspace), saved = spec.savedKeys(store, JSON.stringify(store.courseOwner()));
                    return { candidates: [...candidates.values()].map(candidate => ({ ...candidate, alreadySaved: saved.has(spec.candidateKey(candidate)) })) };
                }));
            }
            if (command.action === 'add-batch' || command.action === 'add') {
                const catalog = await this.readCatalog(sessionId, signal, '请先刷新教材目录'), pageCache = new Map();
                const normalize = (value) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
                const sources = command.action === 'add-batch' ? (command.items ?? []).map(item => item.source) : command.source ? [command.source] : [];
                for (const src of sources) {
                    const page = currentSource(catalog.books, spec.subject, src)?.page;
                    if (!page)
                        throw badRequest('条目来源已变化，请刷新课页后重试');
                    const quoteText = src.sentence ?? src.excerpt;
                    if (quoteText) {
                        const cacheKey = `${src.bookId}:${src.pageId}:${page.revision}`;
                        let body = pageCache.get(cacheKey);
                        if (body === undefined) {
                            const reply = await this.knowledge(sessionId, { kind: 'page', bookId: src.bookId, pageId: src.pageId, revision: page.revision }, signal);
                            body = reply.kind === 'page' ? reply.markdown : '';
                            pageCache.set(cacheKey, body);
                        }
                        if (!normalize(body).includes(normalize(quoteText)))
                            throw badRequest(spec.quoteErrorMessage);
                    }
                }
            }
            return this.wire(await records.run(workspace, async () => {
                signal.throwIfAborted();
                const current = records.current(workspace), owner = JSON.stringify(current.courseOwner());
                return command.action === 'list' ? spec.listEntries(current, owner) : spec.runMutation(records.ensure({ agent, signal }), owner, Date.now());
            }));
        }
        /** Read, extract or mutate protected vocabulary entries with idempotent retry receipts.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Read, extract, add, batch, update or remove command; mutations carry a request ID and revision.
         * @param signal - Cancellation while resolving the Session or validating a textbook source.
         * @returns Matching entries, the saved entry or a removal receipt; stale sources and revisions reject.
         */
        async vocabulary(sessionId, request, signal) {
            const command = vocabularyCommandSchema.parse(request);
            return this.runNotebookCommand(sessionId, command, signal, {
                subject: 'english', bookMissingMessage: '请先启用英语课本并发布已校对目录', quoteErrorMessage: '生词所在句子必须来自当前课页',
                extractFromPage: extractVocabularyFromMarkdown, candidateKey: c => normalizeVocabularyTerm(c.term),
                savedKeys: (store, owner) => new Set(store.vocabulary.list(owner).map(e => e.normalized)),
                listEntries: (store, owner) => ({ entries: store.vocabulary.list(owner, command.action === 'list' ? command.bookId : undefined, command.action === 'list' ? command.lessonId : undefined) }),
                runMutation: (store, owner, now) => store.vocabulary.command(owner, command, now),
            });
        }
        /** Read or mutate protected Chinese wordbook entries separately from English vocabulary.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Validated Chinese wordbook read, extraction or idempotent mutation.
         * @param signal - Cancels reads before committing.
         * @returns Current entries, extracted candidates or one updated entry.
         */
        async chineseWordbook(sessionId, request, signal) {
            const command = chineseWordCommandSchema.parse(request);
            return this.runNotebookCommand(sessionId, command, signal, {
                subject: 'chinese', bookMissingMessage: '请先启用语文课本并发布已校对目录', quoteErrorMessage: '字词所在句子必须来自当前课页',
                extractFromPage: extractChineseWordsFromMarkdown, candidateKey: c => `${c.category}:${normalizeChineseTerm(c.term)}`,
                savedKeys: (store, owner) => new Set(store.chineseWordbook.list(owner).map(e => `${e.category}:${e.normalized}`)),
                listEntries: (store, owner) => ({ entries: store.chineseWordbook.list(owner, command.action === 'list' ? command.bookId : undefined, command.action === 'list' ? command.lessonId : undefined, command.action === 'list' ? command.category : undefined) }),
                runMutation: (store, owner, now) => store.chineseWordbook.command(owner, command, now),
            });
        }
        /** Read or mutate protected math formula and method notebook entries separately from language wordbooks.
         * @param sessionId - Authorized main Session owning the workspace.
         * @param request - Validated math notebook read, extraction or idempotent mutation.
         * @param signal - Cancels reads before committing.
         * @returns Current entries, extracted candidates or one updated entry.
         */
        async mathNotebook(sessionId, request, signal) {
            const command = mathNotebookCommandSchema.parse(request);
            return this.runNotebookCommand(sessionId, command, signal, {
                subject: 'math', bookMissingMessage: '请先启用数学课本并发布已校对目录', quoteErrorMessage: '条目摘录必须来自当前课页',
                extractFromPage: extractMathNotebookFromMarkdown, extractExtra: extractMathNotebookFromConcepts, candidateKey: c => `${c.category}:${normalizeMathNotebookTitle(c.title)}`,
                savedKeys: (store, owner) => new Set(store.mathNotebook.list(owner).map(e => `${e.category}:${e.normalized}`)),
                listEntries: (store, owner) => ({ entries: store.mathNotebook.list(owner, command.action === 'list' ? command.bookId : undefined, command.action === 'list' ? command.lessonId : undefined, command.action === 'list' ? command.category : undefined) }),
                runMutation: (store, owner, now) => store.mathNotebook.command(owner, command, now),
            });
        }
        /**
         * Read a shared validated Student projection without activating an absent Agent.
         * @param sessionId - native Session identity resolved through the registered main Agent lookup.
         * @param request - shared projection selector; it never names a learning block as a Session.
         * @param signal - complete source and filesystem read cancellation.
         * @returns current bounded projection. Read failures are reported by the watch stream.
         */
        async query(sessionId, request, signal) {
            const agent = await this.mainAgent(sessionId, signal);
            this.wire(request);
            jsonSchema.object({ kind: jsonSchema.literal('learning-content') }).strict().parse(request);
            const now = Date.now();
            const store = agent.ctx.get('studentRecords')?.current(agent.session.header.cwd);
            const lessons = (store?.interactiveCards() ?? []).map(row => lessonSchema.parse(JSON.parse(String(row.lesson))));
            const owner = store?.courseOwner();
            const configured = store && owner ? store.learningProfile.hasProfile(JSON.stringify(owner)) : false;
            const content = { learnerId: owner?.learnerId ?? null, termId: owner?.termId ?? 'default', catalog: interactiveLessonsView(undefined, lessons) };
            const value = configured || lessons.length > 0
                ? { status: 'valid', data: jsonSchema.json().parse(content) }
                : { status: 'missing', data: null };
            const result = { ...value, readAt: now, refreshAfter: now + this.config.refreshIntervalMs, token: sha256(JSON.stringify(value)) };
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
                try {
                    return await this.trackJob(task);
                }
                finally {
                    this.assistance.delete(key);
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
            const speech = this.config.speech ?? speechConfig({});
            const segments = await transcribe(this.ctx, agent, audio, bytes, reference.join('\n').slice(0, 16000), { ...speech, language: speechLanguage(speech, book?.book.subject) }, AbortSignal.any([signal, AbortSignal.timeout(this.assistanceTimeoutMs)]));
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
            return this.trackJob(this.suggestLinks(agent, sessionId, input, revision, AbortSignal.any([signal, this.shutdown.signal])));
        }
        async suggestLinks(agent, sessionId, question, revision, signal) {
            const store = agent.ctx.get('studentRecords').current(agent.session.header.cwd);
            const unchanged = () => { if ((store.mistakes.row('question/' + question.id)?.revision ?? 0) !== revision)
                throw new Error('错题已更新，请重新核对'); };
            unchanged();
            const subject = store.mistakes.batch(question.batchId).subject;
            const catalog = await this.readCatalog(sessionId, signal, '请重新加载课本目录', false);
            const candidates = [];
            for (const link of linkCandidates(catalog.books, subject, question.stem, question.reference, question.links)) {
                const page = catalog.books.find(book => book.book.id === link.bookId).pages.find(page => page.id === link.pageId);
                const result = await this.knowledge(sessionId, { kind: 'page', bookId: link.bookId, pageId: link.pageId, revision: page.revision }, signal);
                if (result.kind === 'page')
                    candidates.push({ link, text: result.markdown.slice(0, 8000) });
            }
            if (!candidates.length)
                return [];
            const actualResponse = question.responseEvidence?.firstResponseStatus === 'visible' ? question.responseEvidence.firstResponse : undefined;
            const result = await assist(this.ctx, agent, { title: '错题关联 · ' + question.number, timeoutMs: this.assistanceTimeoutMs,
                instructions: 'Suggest up to three textbook links for the mistake by inspecting BOTH the question stem and the learner’s actual wrong answer. Return JSON {suggestions:[{candidate,quote,reason}]}. candidate is the zero-based source number; quote must be a verbatim excerpt from its supplied text, reason explains which specific knowledge point the learner missed and how it connects to the mistake. Prefer the specific concept over a broad lesson. Return an empty list when evidence is insufficient. Do not solve or grade the question.',
                content: [{ type: 'text', text: JSON.stringify({ question: question.stem, ...(actualResponse ? { actualWrongAnswer: actualResponse } : {}), judgment: question.judgment, candidates }) }], parse: value => parseSuggestions(value, candidates),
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
         * @param request - Start, inspect or stop the workspace's background diagnosis.
         * @param signal - Cancels only this Remote request; started model work belongs to the Host.
         * @returns The current job snapshot, or undefined when no job exists yet.
         */
        async diagnoseMistakes(sessionId, request, signal) {
            const input = jsonSchema.discriminatedUnion('action', [
                jsonSchema.object({ action: jsonSchema.literal('start'), mistakeIds: jsonSchema.array(jsonSchema.string().min(1).max(160)).min(1).max(25) }).strict(),
                jsonSchema.object({ action: jsonSchema.literal('status') }).strict(),
                jsonSchema.object({ action: jsonSchema.literal('stop') }).strict(),
            ]).parse(request);
            const header = await this.resolveMainSessionHeader(sessionId, '请选择一个学习工作区');
            signal.throwIfAborted();
            const workspace = header.cwd;
            const store = this.ctx.studentRecords.current(workspace);
            const owner = JSON.stringify(store.courseOwner());
            const key = JSON.stringify([workspace, owner]);
            let current = this.diagnosisJobs.get(key);
            if (!current) {
                const saved = store.diagnosisJob();
                if (saved) {
                    current = { ...saved, workspace, owner, stopRequested: false };
                    if (saved.snapshot.status === 'running' || saved.snapshot.status === 'stopping') {
                        current.snapshot = { ...saved.snapshot, status: 'interrupted', error: 'Student 重启时归因尚未完成，可继续处理。' };
                        store.saveDiagnosis(owner, this.storedDiagnosisJob(current));
                    }
                    this.diagnosisJobs.set(key, current);
                }
            }
            if (input.action !== 'start') {
                if (!current)
                    return undefined;
                if (input.action === 'stop' && current.snapshot.status === 'running') {
                    current.stopRequested = true;
                    current.snapshot = { ...current.snapshot, status: 'stopping' };
                    store.saveDiagnosis(owner, this.storedDiagnosisJob(current));
                }
                return this.wire(current.snapshot);
            }
            if (current && (current.snapshot.status === 'running' || current.snapshot.status === 'stopping'))
                return this.wire(current.snapshot);
            if ((current?.snapshot.status === 'interrupted' || current?.snapshot.status === 'stopped' || current?.snapshot.status === 'failed') && current.nextChunk < current.chunks.length) {
                const resumed = current;
                resumed.snapshot = { ...resumed.snapshot, status: 'running' };
                delete resumed.snapshot.error;
                resumed.stopRequested = false;
                store.saveDiagnosis(resumed.owner, this.storedDiagnosisJob(resumed));
                void this.trackJob(this.runBatchDiagnosis(sessionId, resumed, this.shutdown.signal))
                    .catch(error => { resumed.snapshot = { ...resumed.snapshot, status: 'interrupted', error: error instanceof Error ? error.message : '归因中断，可继续处理' }; store.saveDiagnosis(resumed.owner, this.storedDiagnosisJob(resumed)); });
                return this.wire(resumed.snapshot);
            }
            const job = {
                workspace, owner, snapshot: { id: randomUUID(), status: 'running', items: [], completedChunks: 0, totalChunks: 0, failedChunks: 0 }, stopRequested: false, mistakeIds: [...new Set(input.mistakeIds)], chunks: [], nextChunk: 0,
            };
            this.diagnosisJobs.set(key, job);
            void this.trackJob(this.runBatchDiagnosis(sessionId, job, this.shutdown.signal))
                .catch(error => {
                job.snapshot = { ...job.snapshot, status: 'interrupted', error: error instanceof Error ? error.message : '归因中断，可继续处理' };
                store.saveDiagnosis(job.owner, this.storedDiagnosisJob(job));
            });
            return this.wire(job.snapshot);
        }
        storedDiagnosisJob(job) {
            return { snapshot: job.snapshot, mistakeIds: job.mistakeIds, chunks: job.chunks, nextChunk: job.nextChunk };
        }
        async runBatchDiagnosis(sessionId, job, signal) {
            const agent = await this.textbookAgent(sessionId, signal);
            const store = agent.ctx.get('studentRecords').current(job.workspace);
            const catalog = await this.readCatalog(sessionId, signal, '请重新加载课本目录', false);
            if (JSON.stringify(store.courseOwner()) !== job.owner)
                throw new Error('学习档案已切换，归因已暂停。');
            if (job.chunks.length) {
                for (let index = job.nextChunk; index < job.chunks.length; index++) {
                    signal.throwIfAborted();
                    if (job.stopRequested)
                        break;
                    await this.runDiagnosisChunk(job.chunks[index], index, catalog.books, agent, store, job, signal);
                }
                if (signal.aborted)
                    throw signal.reason;
                job.snapshot = { ...job.snapshot, status: job.stopRequested ? 'stopped' : 'completed' };
                store.saveDiagnosis(job.owner, this.storedDiagnosisJob(job));
                return;
            }
            const batchById = new Map(store.mistakes.batches().map(batch => [batch.id, batch]));
            const bySubject = new Map();
            for (const id of job.mistakeIds) {
                const row = store.mistakes.row('question/' + id);
                if (!row?.value || !('stem' in row.value) || !row.value.confirmed)
                    continue;
                const subject = batchById.get(row.value.batchId)?.subject ?? 'other';
                if (subject === 'other')
                    continue;
                const list = bySubject.get(subject) ?? [];
                const actualWrongAnswer = row.value.responseEvidence?.firstResponseStatus === 'visible' ? row.value.responseEvidence.firstResponse?.slice(0, 400) : undefined;
                const stem = row.value.stem.length > 1200 ? row.value.stem.slice(0, 600) + row.value.stem.slice(-600) : row.value.stem;
                list.push({ id: row.value.id, revision: row.revision, subject, number: row.value.number, stem, ...(actualWrongAnswer ? { actualWrongAnswer } : {}) });
                bySubject.set(subject, list);
            }
            job.chunks = [...bySubject].flatMap(([subject, group]) => {
                const parts = [];
                for (let index = 0; index < group.length; index += 3)
                    parts.push({ subject, group: group.slice(index, index + 3) });
                return parts;
            });
            job.snapshot = { ...job.snapshot, totalChunks: job.chunks.length };
            store.saveDiagnosis(job.owner, this.storedDiagnosisJob(job));
            for (let index = 0; index < job.chunks.length; index++) {
                signal.throwIfAborted();
                if (job.stopRequested)
                    break;
                try {
                    await this.runDiagnosisChunk(job.chunks[index], index, catalog.books, agent, store, job, signal);
                }
                catch (error) {
                    if (signal.aborted)
                        throw error;
                    if (error instanceof Error && error.name === 'TimeoutError') {
                        job.snapshot = { ...job.snapshot, status: 'interrupted', error: error.message };
                        store.saveDiagnosis(job.owner, this.storedDiagnosisJob(job));
                        return;
                    }
                    job.snapshot = { ...job.snapshot, status: 'interrupted', failedChunks: job.snapshot.failedChunks + 1, error: error instanceof Error ? error.message : '归因未完成，可继续处理' };
                    job.nextChunk = index;
                    store.saveDiagnosis(job.owner, this.storedDiagnosisJob(job));
                    return;
                }
            }
            job.snapshot = { ...job.snapshot, status: job.stopRequested ? 'stopped' : 'completed' };
            store.saveDiagnosis(job.owner, this.storedDiagnosisJob(job));
        }
        async runDiagnosisChunk(chunk, index, books, agent, store, job, signal) {
            if (JSON.stringify(store.courseOwner()) !== job.owner)
                throw new Error('学习档案已切换，归因已暂停。');
            const { subject, group } = chunk;
            const conceptCatalog = buildSubjectConceptCatalog(books, subject);
            const misses = [];
            const targets = group.flatMap(item => {
                const row = store.mistakes.row('question/' + item.id);
                if (!row?.value || !('stem' in row.value) || row.revision !== item.revision)
                    return [];
                const { reference, links } = row.value;
                const candidates = linkCandidates(books, subject, item.stem, reference, links, true).flatMap(link => {
                    const entry = conceptCatalog.find(c => c.bookId === link.bookId && c.conceptId === link.conceptId);
                    if (!entry || !link.lessonId)
                        return [];
                    const lessonTitle = books.find(b => b.book.id === link.bookId)?.index?.lessons.find(l => l.id === link.lessonId)?.title ?? entry.lessonTitle;
                    return [{ ...entry, link, lessonId: link.lessonId, lessonTitle }];
                });
                if (candidates.length)
                    return [{ ...item, candidates, hasWrongAnswer: Boolean(item.actualWrongAnswer) }];
                const hint = skillHint(subject, item.stem, reference);
                misses.push({ mistakeId: item.id, revision: item.revision, reason: !conceptCatalog.length ? 'noCatalog' : hint?.extension ? 'extension' : 'noCandidate', skill: hint?.name });
                return [];
            });
            const allowedErrorTags = subjectErrorTags(subject);
            const diagnosed = targets.length ? await assist(this.ctx, agent, {
                title: `错题批量知识点归因 · ${subject}（${group.length} 题）`, timeoutMs: this.assistanceTimeoutMs, idleTimeoutMs: this.config.diagnosisIdleTimeoutMs ?? 600_000,
                instructions: 'Match each mistake to 1–3 exact supplied textbook concept IDs using the question stem and any supplied first response. Never inspect workspace files, ask a question, solve or re-grade. When firstResponseStatus is not visible, use the stem only for concept matching and leave errorTags and diagnosis empty; do not infer why the learner was wrong. If the evidence does not support a specific concept, return empty conceptIds. Return JSON {items:[{mistakeId,conceptIds,errorTags,diagnosis}]}. Use only supplied IDs and subject-allowed tags. When a visible first response is supplied, a concise Chinese diagnosis may describe only an error directly shown by that response.',
                content: [{ type: 'text', text: JSON.stringify({ subject, allowedErrorTags, mistakes: targets.map(({ candidates, hasWrongAnswer, ...item }) => ({ ...item, firstResponseStatus: hasWrongAnswer ? 'visible' : 'not-recorded', concepts: candidates.map(c => ({ id: `${c.bookId}:${c.conceptId}`, name: c.name, lesson: c.lessonTitle, def: c.definition })) })) }) }],
                parse: value => {
                    const rejected = [];
                    return { items: parseBatchDiagnosis(value, targets, conceptCatalog, rejected), misses: rejected };
                },
                recoverTextResult: trailingJsonObject,
            }, signal) : { items: [], misses: [] };
            job.snapshot = { ...job.snapshot, items: [...job.snapshot.items, ...diagnosed.items], misses: [...job.snapshot.misses ?? [], ...misses, ...diagnosed.misses], completedChunks: job.snapshot.completedChunks + 1 };
            job.nextChunk = index + 1;
            store.saveDiagnosis(job.owner, this.storedDiagnosisJob(job));
        }
        wire(value) {
            if (Buffer.byteLength(JSON.stringify(value)) > this.config.maxWireBytes)
                throw badRequest('Student JSON exceeds the configured limit; request fewer fields or a smaller projection.');
            return value;
        }
        wireJson(value) {
            return JSON.parse(JSON.stringify(this.wire(value)));
        }
        async textbookAgent(sessionId, signal) {
            signal.throwIfAborted();
            if (!this.ctx.agents.get(sessionId)) {
                await this.resolveMainSessionHeader(sessionId, '请选择一个学习工作区');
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