import { jsx as _jsx } from "react/jsx-runtime";
import { MistakePanel } from "./mistakes-view.js";
import { NS as mistakeNS, zh as mistakeZh, en as mistakeEn } from "./mistakes-copy.js";
import { registerModeTab } from "./mode.js";
import { registerOpenmaicSettings } from "./openmaic-settings.js";
import { IconPlayOutlineRegular, IconLayersOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives';
import { useEffect } from 'react';
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { brandString } from '@deepseek-ai/dsh-brand';
import { NS, zh, en } from "./locales.js";
import { TextbookLibrary } from "./textbooks-view.js";
import { LearningSidebar, KnowledgeHome } from "./learning-content.js";
import { KnowledgeShelf } from "./knowledge/library.js";
import { NS as knowledgeNS, zh as knowledgeZh, en as knowledgeEn } from "./knowledge/copy.js";
import { registerTeachingAids } from "./teaching-aids.js";
import { registerTutoringAudio } from "./tutoring-audio.js";
import { mountStudentResource } from "./resource.js";
import { knowledgeGenerationPrompt } from "./prompts.js";
import { isStudentTaskSession } from "../task-session.js";
export const name = 'student';
export const inject = ['slots', 'sessions', 'workspaces', 'uiSession', 'uiWorkspace', 'locale', 'sidebarRightTabs', 'sidebarRight', 'remote', 'resources', 'conversation', 'layout'];
const knowledgePanel = 'student-knowledge';
function studentCallbacks(scope, notifyMistake = () => { }) {
    const openSession = async (id) => {
        const target = brandString(id);
        if (scope.workspaces.list.getSnapshot().archivedSessionIds.includes(target))
            await scope.uiWorkspace.unarchiveSession(target);
        await scope.sessions.refresh();
        scope.uiWorkspace.openSession(target);
    };
    const startTutoring = async (sessionId, selection, requestId) => {
        const result = await scope.remote.student.startTutoring(sessionId, selection, requestId, new AbortController().signal);
        if (!result.ok)
            throw new Error(result.error.message);
        await openSession(sessionId);
    };
    return {
        openSession,
        startTutoring,
        openKnowledge: () => scope.layout.selectPanel(knowledgePanel),
        draftTutoring: (sessionId, prompt) => {
            const binding = scope.sessions.binding(sessionId);
            if (!binding)
                throw new Error(scope.locale.bind(NS)('menuUnavailable'));
            const result = scope.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' });
            const input = scope.conversation.input.for(binding.ctx);
            if (result === 'blocked')
                input.notify('info', scope.locale.bind(NS)('tutorDraftBlocked'));
            input.focus();
        },
        mistakeActions: (sessionId) => ({
            openSession, notify: notifyMistake,
            practiceGroup: (selection, requestId) => startTutoring(sessionId, selection, requestId),
            async suggest(question, revision, signal) { const result = await scope.remote.student.suggestMistakeLinks(sessionId, question, revision, signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
            practice: (id, revision, requestId) => startTutoring(sessionId, { kind: 'mistake', mistakeId: id, revision }, requestId),
            async command(request) { const result = await scope.remote.student.mistakes(sessionId, request, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
        }),
        textbookActions: (sessionId) => ({
            openSession,
            async command(request) { const result = await scope.remote.student.textbooks(sessionId, request, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
            async devices(revoke) { const result = await scope.remote.student.textbookDevices(sessionId, revoke, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
            async upload(request) { const result = await scope.remote.student.textbookUpload(sessionId, request, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
            async image(bookId, pageId, kind, index, candidate, revision) { const result = await scope.remote.student.textbookImage(sessionId, bookId, pageId, kind, index, candidate, revision, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
        }),
        openLesson: async (sessionId, lessonId) => { const result = await scope.remote.studentOpenmaicPlayback.open(sessionId, lessonId, new AbortController().signal); if (!result.ok)
            throw new Error(result.error.message); return result.value; },
    };
}
function KnowledgeIcon({ size }) { return _jsx(IconLayersOutlineRegular, { size: size }); }
function TaskReadOnly({ t }) { return _jsx("div", { className: "student-task-readonly", role: "status", children: _jsx("p", { children: t('taskReadOnly') }) }); }
function KnowledgeTools({ sessionId, t, textbookActions, pairing, hiddenBookIds }) {
    return _jsx("div", { className: "student-desk student-knowledge-tools", children: _jsx(TextbookLibrary, { api: textbookActions(sessionId), t: t, scope: sessionId, pairing: pairing, hiddenBookIds: hiddenBookIds }) });
}
function Sidebar({ sessionId, useTabInfo, useSession, useSessions, renderSlot }) {
    const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset);
    const { tab } = useTabInfo();
    useEffect(() => { if (typeof preset === 'string' && preset !== 'student')
        tab.actions.close(); }, [preset, tab.actions]);
    const session = useSession(snapshot => snapshot);
    return preset === 'student' ? renderSlot('student.desk', { sessionId, visible: tab.visible, running: !!session.running, pending: session.pendingSubmissions.length > 0 || session.awaitingFirstTurn }) : null;
}
/** Register the learning desk inside DSH's existing session sidebar. */
export async function apply(context) {
    await mountStudentResource(context);
    // Completed workers remain discoverable in their background project.
    context.remote.$on('api-session/removed', id => {
        if (isStudentTaskSession(id))
            void context.sessions.refresh().catch(error => context.logger.warn(`Student session list refresh failed: ${String(error)}`));
    });
    context.slots.inject('conversation.composer', () => context.slots.register({
        name: 'conversation.composer', priority: -20, locale: NS,
        select: owner => isStudentTaskSession(owner.sessionId) ? {} : null,
    }, TaskReadOnly));
    registerOpenmaicSettings(context);
    context.effect(() => context.locale.register(mistakeNS, { zh: mistakeZh, en: mistakeEn }), 'student: mistakes dictionaries');
    context.effect(() => context.locale.register(NS, { zh, en }), 'student: dictionaries');
    context.effect(() => context.locale.register(knowledgeNS, { zh: knowledgeZh, en: knowledgeEn }), 'student: knowledge dictionaries');
    const t = context.locale.bind(NS);
    context.effect(() => registerModeTab(context, {
        id: '@winterhuan/dsh-study', kind: 'student', keepMounted: true, title: () => t('title'),
        guide: [{ id: 'student', order: 24, title: () => t('title'), description: () => t('description'), icon: IconPlayOutlineRegular }],
    }), 'student: sidebar');
    context.inject(['remote.student', 'remote.studentOpenmaicPlayback', 'remote.studentProfile'], scope => {
        registerTeachingAids(scope);
        registerTutoringAudio(scope);
        const mistakeNotice = createSnapshotStore(undefined);
        let noticeId = 0;
        const notifyMistake = (message, success) => mistakeNotice.set({ id: ++noticeId, message, success });
        scope.slots.inject('shell.overlay', () => scope.slots.register({ name: 'shell.overlay', id: 'student-mistakes-toast', inject: () => ({ hooks: { notice: mistakeNotice }, dismiss: () => mistakeNotice.set(undefined) }) }, MistakeToast));
        const generation = {
            async openCourse(sessionId, id) {
                const result = await scope.remote.studentOpenmaicPlayback.open(sessionId, id, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                if (result.value.status !== 'opened')
                    throw new Error(scope.locale.bind(knowledgeNS)('startFailed'));
            },
            async create(source) {
                const workspace = scope.workspaces.list.getSnapshot().items.find(item => item.sessionIds.includes(source));
                if (!workspace)
                    throw new Error(scope.locale.bind(knowledgeNS)('noWorkspace'));
                return scope.sessions.create({ workspaceId: workspace.workspaceId, agentPreset: 'student' });
            },
            async submit(sessionId, selection, requestId) {
                const result = await scope.remote.student.submitIntent(sessionId, { requestId, intent: { version: 2, nativeSessionId: sessionId, generation: selection, request: knowledgeGenerationPrompt() } }, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                scope.uiWorkspace.openSession(sessionId);
            },
        };
        const { openLesson, openKnowledge, draftTutoring, startTutoring, mistakeActions, textbookActions, openSession } = studentCallbacks(scope, notifyMistake);
        scope.slots.inject('main', () => scope.slots.register({ name: 'main', key: knowledgePanel, locale: NS, children: { 'student.knowledge.textbooks': { kind: 'single', scope: 'root' }, 'student.knowledge.mistakes': { kind: 'single', scope: 'root' } } }, KnowledgeHome));
        const audioActions = {
            start: startTutoring,
            async transcript(sessionId, command, signal = new AbortController().signal) {
                const result = await scope.remote.student.learningTranscript(sessionId, command, signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                return result.value;
            },
            async upload(sessionId, input) { const result = await scope.remote.student.textbookAudioUpload(sessionId, input, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); },
            async remove(sessionId, bookId, audioId) { const result = await scope.remote.student.textbookAudioRemove(sessionId, bookId, audioId, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); },
            notify: notifyMistake,
        };
        scope.slots.inject('student.knowledge.textbooks', () => scope.slots.register({ name: 'student.knowledge.textbooks', locale: knowledgeNS, inject: () => ({ embedded: true, generation, startLesson: (sessionId, selection, requestId) => startTutoring(sessionId, { kind: 'passage', ...selection }, requestId), audioActions, async setBookEnabled(id, book) {
                    await textbookActions(id).command({ action: 'set-enabled', bookId: book.id, revision: book.revision, enabled: book.enabled === false });
                }, async pairPhone(id) {
                    const result = await scope.remote.student.mistakePair(id, new AbortController().signal);
                    if (!result.ok)
                        throw new Error(result.error.message);
                    return result.value;
                } }), children: { 'student.knowledge.tools': { kind: 'single', scope: 'root' }, 'student.mistakes': { kind: 'single', scope: 'root' } } }, KnowledgeShelf));
        scope.slots.inject('student.knowledge.mistakes', () => scope.slots.register({ name: 'student.knowledge.mistakes', locale: mistakeNS, inject: () => ({ mistakeActions }) }, MistakePanel));
        scope.slots.inject('student.mistakes', () => scope.slots.register({ name: 'student.mistakes', locale: mistakeNS, inject: () => ({ mistakeActions }) }, MistakePanel));
        const recentActions = {
            open: openSession,
            async read(sessionId, signal) { const result = await scope.remote.student.recentLearning(sessionId, signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
        };
        scope.slots.inject('student.desk', () => scope.slots.register({ name: 'student.desk', locale: NS, inject: () => ({ recentActions, submitCourse: generation.submit, notify: notifyMistake, rewardCommand: async (sessionId, command) => {
                    const result = await scope.remote.studentProfile.reward(sessionId, command, new AbortController().signal);
                    if (!result.ok)
                        throw new Error(result.error.message);
                    return result.value;
                }, profileActions: {
                    openSession,
                    async update(sessionId, command) {
                        const result = await scope.remote.studentProfile.update(sessionId, command, new AbortController().signal);
                        if (!result.ok)
                            throw new Error(result.error.message);
                        return result.value;
                    },
                }, startTutoring, openLesson, openKnowledge, draftTutoring, readResult: async (sessionId, id) => { const result = await scope.remote.student.course(sessionId, { action: 'results', id }, new AbortController().signal); if (!result.ok)
                    throw new Error(result.error.message); return result.value; }, prepareLesson: async (sessionId, id, retry) => { const result = await scope.remote.student.course(sessionId, { action: retry ? 'retry' : 'continue', id }, new AbortController().signal); if (!result.ok)
                    throw new Error(result.error.message); } }) }, LearningSidebar));
        scope.slots.inject('sidebar.panellist', () => scope.slots.register({ name: 'sidebar.panellist', id: knowledgePanel, order: 24, label: () => t('menuLibrary'), locale: knowledgeNS }, KnowledgeIcon));
        scope.slots.inject('student.knowledge.tools', () => scope.slots.register({ name: 'student.knowledge.tools', locale: NS, inject: () => ({ textbookActions }) }, KnowledgeTools));
        scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({ name: 'sidebar.right.pane.tab', key: '@winterhuan/dsh-study', children: { 'student.desk': { kind: 'single', scope: 'root' } } }, Sidebar));
    });
}
function MistakeToast({ useNotice, dismiss }) {
    const notice = useNotice(value => value);
    return notice && _jsx(Toast, { text: notice.message, ...notice.success ? { tone: 'success' } : {}, onDone: dismiss }, notice.id);
}
//# sourceMappingURL=sidebar.js.map