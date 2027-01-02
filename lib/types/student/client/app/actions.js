import { brandString } from '@deepseek-ai/dsh-brand';
import { openClassroom } from "../classroom.js";
import { unwrapRemote } from "../client-utils.js";
import { markAudioAutoOpen } from "../auto-open.js";
import { NS } from "../locales.js";
import { NS as knowledgeNS } from "../knowledge/copy.js";
import { knowledgeGenerationPrompt } from "../prompts.js";
import { supportsLocalPractice } from "../../practice/eligibility.js";
import { examCommandResultSchema } from "../../exams/schema.js";
import { mistakeReplySchema } from "../../mistakes/schema.js";
const sig = () => new AbortController().signal;
/** Create DSH session unarchive/refresh/open helpers used by both the navigator and RPC actions. */
export function createSessionHelpers(scope) {
    const prepareSession = async (id) => {
        const target = brandString(id);
        if (scope.workspaces.list.getSnapshot().archivedSessionIds.includes(target)) {
            await scope.uiWorkspace.unarchiveSession(target);
        }
        await scope.sessions.refresh();
        return target;
    };
    const openSession = async (id) => {
        scope.uiWorkspace.openSession(await prepareSession(id));
    };
    return { prepareSession, openSession };
}
/** Construct all domain-grouped client RPC action facades bound to a DSH client scope. */
export function createStudyActions(scope, deps) {
    const remote = scope.remote.student;
    const { navigator, toast, prepareSession, openSession, selectKnowledgePanel, openWorkbenchTab } = deps;
    const notify = (message, success) => toast.notify(message, success);
    const synthesizeSpeech = (sessionId, request, signal) => unwrapRemote(remote.synthesizeSpeech(sessionId, request, signal));
    const exportExplainerMp4 = (sessionId, request, signal) => unwrapRemote(remote.renderExplainerMp4(sessionId, request, signal));
    const transcript = (sessionId, command, signal = sig()) => unwrapRemote(remote.learningTranscript(sessionId, command, signal));
    const workbookImage = async (sessionId, pageId, photoId, signal = sig()) => {
        const reply = await unwrapRemote(remote.workbooks(sessionId, { action: 'image', pageId, photoId }, signal));
        if (!reply.image)
            throw new Error('Workbook page image unavailable');
        return reply.image;
    };
    const startTutoring = async (sessionId, selection, requestId) => {
        await unwrapRemote(remote.startTutoring(sessionId, selection, requestId, sig()));
        if (selection.kind === 'audio')
            markAudioAutoOpen(requestId);
        await openSession(sessionId);
    };
    const startLearning = async (sessionId, selection, requestId) => {
        if (supportsLocalPractice(selection)) {
            await navigator.openWorkbenchPractice(selection, { sessionId });
            return;
        }
        await startTutoring(sessionId, selection, requestId);
    };
    const openLesson = (sessionId, lessonId) => openClassroom(() => unwrapRemote(scope.remote.studentOpenmaicPlayback.open(sessionId, lessonId, sig())), scope.locale.bind(NS));
    const draftTutoring = (sessionId, prompt) => {
        const binding = scope.sessions.binding(sessionId);
        if (!binding)
            throw new Error(scope.locale.bind(NS)('menuUnavailable'));
        const result = scope.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' });
        const input = scope.conversation.input.for(binding.ctx);
        if (result === 'blocked')
            input.notify('info', scope.locale.bind(NS)('tutorDraftBlocked'));
        input.focus();
    };
    const practice = {
        async prepare(sessionId, selection, signal) {
            const value = await unwrapRemote(remote.practice(sessionId, { action: 'prepare', selection }, signal));
            if (value.kind !== 'prepared')
                throw new Error('无法准备练习材料');
            return value.prepared;
        },
        async record(sessionId, input, signal) {
            const value = await unwrapRemote(remote.practice(sessionId, { action: 'record', input }, signal));
            if (value.kind !== 'recorded')
                throw new Error('无法保存练习记录');
            return { attempt: value.attempt, duplicated: value.duplicated };
        },
        async prefetchVariant(sessionId, mistakeId, revision, signal) {
            const value = await unwrapRemote(remote.practice(sessionId, { action: 'prefetch-variant', mistakeId, revision }, signal));
            return value.kind === 'variant' ? { variant: value.variant, cached: value.cached } : { variant: null, cached: false };
        },
        async checkReading(sessionId, req, signal) {
            const value = await unwrapRemote(remote.practice(sessionId, { action: 'check-reading', ...req }, signal));
            if (value.kind !== 'reading')
                throw new Error('语音核对失败');
            return { reference: value.reference, text: value.text };
        },
        loadMistakeImage: (sessionId, batchId, pageId, signal) => unwrapRemote(remote.mistakeImage(sessionId, batchId, pageId, signal)),
    };
    const vocabulary = {
        command: (sessionId, request) => unwrapRemote(remote.vocabulary(sessionId, request, sig())),
    };
    const chineseWordbook = {
        command: (sessionId, request) => unwrapRemote(remote.chineseWordbook(sessionId, request, sig())),
    };
    const mathNotebook = {
        command: (sessionId, request) => unwrapRemote(remote.mathNotebook(sessionId, request, sig())),
    };
    const createAndOpenExam = async (sessionId, call) => {
        const value = await unwrapRemote(call);
        navigator.openExamVersion(sessionId, value.versionId);
        return value;
    };
    const mistakeActions = (sessionId) => ({
        openSession,
        notify,
        openExamAttempt: attemptId => navigator.openExamAttempt(sessionId, attemptId),
        async createMistakeExam(request) {
            const value = await unwrapRemote(remote.createMistakeExam(sessionId, request, sig()));
            navigator.openExamVersion(sessionId, value.versionId);
            return value;
        },
        async addMathPitfall(question, link) {
            const title = (question.note.trim() || question.stem.trim()).replace(/\s+/gu, ' ').slice(0, 72) || `错题 ${question.number}`;
            await unwrapRemote(remote.mathNotebook(sessionId, {
                action: 'add',
                requestId: crypto.randomUUID(),
                title,
                category: 'pitfall',
                expression: [
                    question.note.trim(),
                    question.reference.trim() ? `参考答案：${question.reference.trim()}` : '',
                ].filter(Boolean).join('\n').slice(0, 1000) || question.stem.trim().slice(0, 1000),
                example: question.stem.trim().slice(0, 1000),
                note: question.errorTags.length ? `错因标签：${question.errorTags.join('、')}` : '',
                source: {
                    bookId: link.bookId,
                    pageId: link.pageId,
                    lessonId: link.lessonId,
                    contentSha256: link.contentSha256,
                    ...(link.indexSha256 ? { indexSha256: link.indexSha256 } : {}),
                },
            }, sig()));
        },
        practiceGroup: (selection, requestId) => startLearning(sessionId, selection, requestId),
        suggest: (question, revision, signal) => unwrapRemote(remote.suggestMistakeLinks(sessionId, question, revision, signal)),
        diagnoseBatch: async (mistakeIds, signal) => {
            const job = await unwrapRemote(remote.diagnoseMistakes(sessionId, { action: 'start', mistakeIds }, signal));
            if (!job)
                throw new Error('错题归因任务未能启动');
            return job;
        },
        diagnosisStatus: signal => unwrapRemote(remote.diagnoseMistakes(sessionId, { action: 'status' }, signal)),
        stopDiagnosis: () => unwrapRemote(remote.diagnoseMistakes(sessionId, { action: 'stop' }, sig())),
        practice: (id, revision, requestId) => startLearning(sessionId, { kind: 'mistake', mistakeId: id, revision }, requestId),
        explainMistake: (id, revision, requestId) => startLearning(sessionId, { kind: 'mistake', mistakeId: id, revision, explainMode: 'explainer' }, requestId),
        command: async (request) => {
            const result = await remote.mistakes(sessionId, request, sig());
            if (!result.ok)
                throw result.error;
            return mistakeReplySchema.parse(result.value);
        },
    });
    const textbookActions = (sessionId) => ({
        openSession,
        taskSessions: () => unwrapRemote(remote.textbookTaskSessions(sessionId, sig())),
        command: request => unwrapRemote(remote.textbooks(sessionId, request, sig())),
        devices: revoke => unwrapRemote(remote.textbookDevices(sessionId, revoke, sig())),
        upload: request => unwrapRemote(remote.textbookUpload(sessionId, request, sig())),
        image: (bookId, pageId, kind, index, candidate, revision) => unwrapRemote(remote.textbookImage(sessionId, bookId, pageId, kind, index, candidate, revision, sig())),
    });
    const examActions = {
        synthesizeSpeech,
        transcript,
        command: async (sessionId, command) => {
            const result = await remote.exams(sessionId, command, sig());
            if (!result.ok)
                throw result.error;
            return examCommandResultSchema.parse(result.value);
        },
        generate: (sessionId, request) => unwrapRemote(remote.generateExam(sessionId, request, sig())),
        createChineseSheet: (sessionId, request) => unwrapRemote(remote.createChineseDictationPaper(sessionId, request, sig())),
        listChineseWordbook: async (sessionId, bookId) => (await unwrapRemote(remote.chineseWordbook(sessionId, { action: 'list', bookId }, sig()))).entries ?? [],
        listChinesePassages: (sessionId, bookId, lessonId) => unwrapRemote(remote.chineseLessonPassages(sessionId, bookId, lessonId, sig())),
        listChineseMistakes: sessionId => unwrapRemote(remote.listChineseMistakes(sessionId, sig())),
        createEnglishSheet: (sessionId, request) => unwrapRemote(remote.createEnglishDictationPaper(sessionId, request, sig())),
        listEnglishWordbook: async (sessionId, bookId) => (await unwrapRemote(remote.vocabulary(sessionId, { action: 'list', bookId }, sig()))).entries ?? [],
        listEnglishMistakes: sessionId => unwrapRemote(remote.listEnglishMistakes(sessionId, sig())),
        pair: sessionId => unwrapRemote(remote.examPair(sessionId, sig())),
        image: (sessionId, attemptId, photoId) => unwrapRemote(remote.examImage(sessionId, attemptId, photoId, sig())),
        workbookImage,
        recognize: (sessionId, attemptId, requestId, revision, allowRetry) => unwrapRemote(remote.recognizeExam(sessionId, attemptId, requestId, revision, allowRetry, sig())),
        schoolPapers: async (sessionId, request) => {
            const { schoolReplySchema } = await import("../../exams/school-schema.js");
            return schoolReplySchema.parse(await unwrapRemote(remote.schoolPapers(sessionId, request, sig())));
        },
    };
    const generation = {
        async openCourse(sessionId, id) {
            const result = await openLesson(sessionId, id);
            if (result.status !== 'opened')
                throw new Error(scope.locale.bind(knowledgeNS)('startFailed'));
        },
        async create(source) {
            const workspace = scope.workspaces.list.getSnapshot().items.find(item => item.sessionIds.includes(source));
            if (!workspace)
                throw new Error(scope.locale.bind(knowledgeNS)('noWorkspace'));
            return scope.sessions.create({ workspaceId: workspace.workspaceId, agentPreset: 'student' });
        },
        async submit(sessionId, selection, requestId) {
            await unwrapRemote(remote.submitIntent(sessionId, {
                requestId,
                intent: { version: 2, nativeSessionId: sessionId, generation: selection, request: knowledgeGenerationPrompt() },
            }, sig()));
            scope.uiWorkspace.openSession(sessionId);
        },
    };
    const readingActions = {
        command: (sessionId, request) => unwrapRemote(remote.reading(sessionId, request, sig())),
        async logWorkbookPassage(sessionId, passage, date) {
            await unwrapRemote(remote.cadence(sessionId, {
                action: 'log-reading',
                date,
                title: passage.title,
                category: 'workbook',
                chars: passage.chars,
                pages: 1,
                sourceKey: passage.sourceKey,
            }, sig()));
        },
    };
    const audioActions = {
        start: startLearning,
        transcript,
        upload: async (sessionId, input) => {
            await unwrapRemote(remote.textbookAudioUpload(sessionId, input, sig()));
        },
        remove: async (sessionId, bookId, audioId) => {
            await unwrapRemote(remote.textbookAudioRemove(sessionId, bookId, audioId, sig()));
        },
        notify,
    };
    const openKnowledgeLesson = (sessionId, bookId, lessonId, audioId) => {
        navigator.openKnowledgeLesson(sessionId, bookId, lessonId, audioId ? { audioId } : undefined);
    };
    const cadenceActions = {
        command: (sessionId, command) => unwrapRemote(remote.cadence(sessionId, command, sig())),
        createPaper: (sessionId, request) => createAndOpenExam(sessionId, remote.createCadencePaper(sessionId, request, sig())),
        createMathVariantPaper: (sessionId, request) => createAndOpenExam(sessionId, remote.createMistakeExam(sessionId, request, sig())),
        openExamVersion: navigator.openExamVersion,
    };
    const profileActions = {
        openSession,
        async recoverAssessment(sessionId, prompt) {
            await prepareSession(sessionId);
            try {
                await scope.sessions.using(sessionId, { source: 'studentAssessmentDraft' }, async (reference) => {
                    await reference.ready;
                    scope.uiWorkspace.openSession(sessionId);
                    draftTutoring(sessionId, prompt);
                });
            }
            catch (error) {
                notify(error instanceof Error ? error.message : scope.locale.bind(NS)('menuUnavailable'), false);
            }
        },
        update: (sessionId, command) => unwrapRemote(scope.remote.studentProfile.update(sessionId, command, sig())),
    };
    const knowledgeGraphAndBank = {
        graph: (id, c) => unwrapRemote(remote.knowledgeGraph(id, c, sig())),
        bank: (id, c) => unwrapRemote(remote.questionBank(id, c, sig())),
        notify,
        openExamVersion: navigator.openExamVersion,
        workbookImage,
    };
    const knowledgeShelfProps = {
        embedded: true,
        workbook: (id, command, signal) => unwrapRemote(remote.workbooks(id, command, signal)),
        startTutoring: startLearning,
        generation,
        vocabulary,
        chineseWordbook,
        mathNotebook,
        synthesizeSpeech,
        startLesson: (sessionId, selection, requestId) => startTutoring(sessionId, { kind: 'passage', ...selection }, requestId),
        audioActions,
        setBookEnabled: async (id, book) => {
            await textbookActions(id).command({ action: 'set-enabled', bookId: book.id, revision: book.revision, enabled: book.enabled === false });
        },
        pairPhone: (id) => unwrapRemote(remote.mistakePair(id, sig())),
        openWorkbookPaper: async (sessionId, request) => {
            const reply = await unwrapRemote(remote.createWorkbookPaper(sessionId, request, sig()));
            if (reply.attemptId)
                navigator.openExamAttempt(sessionId, reply.attemptId);
            else
                navigator.openExamVersion(sessionId, reply.versionId);
            return reply;
        },
    };
    const deskProps = {
        submitCourse: generation.submit,
        notify,
        openExams: () => navigator.openExam(),
        openReadingLibrary: () => navigator.openKnowledgeSection('reading'),
        openExamAttempt: navigator.openExamAttempt,
        cadenceActions,
        synthesizeSpeech,
        exportExplainerMp4,
        rewardCommand: (sessionId, command) => unwrapRemote(scope.remote.studentProfile.reward(sessionId, command, sig())),
        profileActions,
        openDesk: openWorkbenchTab,
        startTutoring,
        practice,
        openLesson,
        openKnowledge: selectKnowledgePanel,
        openKnowledgeLesson,
        vocabulary,
        chineseWordbook,
        mathNotebook,
        draftTutoring,
        readResult: (sessionId, id) => unwrapRemote(remote.course(sessionId, { action: 'results', id }, sig())),
        prepareLesson: async (sessionId, id, retry) => {
            await unwrapRemote(remote.course(sessionId, { action: retry ? 'retry' : 'continue', id }, sig()));
        },
    };
    return {
        notify,
        prepareSession,
        openSession,
        openLesson,
        synthesizeSpeech,
        exportExplainerMp4,
        transcript,
        workbookImage,
        startTutoring,
        startLearning,
        draftTutoring,
        practice,
        vocabulary,
        chineseWordbook,
        mathNotebook,
        mistakeActions,
        textbookActions,
        examActions,
        generation,
        readingActions,
        audioActions,
        cadenceActions,
        profileActions,
        knowledgeGraphAndBank,
        knowledgeShelfProps,
        deskProps,
        openKnowledgeLesson,
    };
}
//# sourceMappingURL=actions.js.map