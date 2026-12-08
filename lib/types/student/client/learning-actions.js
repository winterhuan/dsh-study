import { brandString } from '@deepseek-ai/dsh-brand';
import { checkpointSchema } from "../learning/activity-schema.js";
const keyOf = (a) => 'student-learning-draft:' + JSON.stringify([a.sessionId, a.owner, a.id]);
/** One callback face is shared by the sidebar, source details and conversation cards. */
export function createLearningActions(scope, t) {
    const drafts = new Map();
    const lifetime = new AbortController();
    scope.effect(() => () => lifetime.abort(), 'student: navigation lifetime');
    const raw = async (sessionId, command) => {
        const result = await scope.remote.student.learning(sessionId, command, new AbortController().signal);
        if (!result.ok)
            throw new Error(result.error.message);
        return result.value;
    };
    const flush = async (id) => {
        const draft = drafts.get(id);
        if (!draft)
            return;
        if (draft.saving) {
            const saved = await draft.saving;
            return await flush(id) ?? saved;
        }
        clearTimeout(draft.timer);
        const checkpoint = structuredClone(draft.checkpoint);
        const command = draft.request ??= { action: 'checkpoint', id, requestId: crypto.randomUUID(), revision: draft.activity.revision, checkpoint };
        draft.saving = (async () => {
            const value = await raw(brandString(draft.activity.sessionId), command);
            if (!('activity' in value))
                throw new Error(t('menuUnavailable'));
            draft.activity = value.activity;
            draft.request = undefined;
            if (JSON.stringify(draft.checkpoint) === JSON.stringify(command.checkpoint)) {
                drafts.delete(id);
                try {
                    localStorage.removeItem(keyOf(value.activity));
                }
                catch { }
            }
            draft.saved(value);
            return value;
        })();
        try {
            const result = await draft.saving;
            draft.saving = undefined;
            return drafts.has(id) ? await flush(id) : result;
        }
        catch (error) {
            draft.saving = undefined;
            draft.failed(error instanceof Error ? error : new Error(t('menuUnavailable')));
            throw error;
        }
    };
    scope.effect(() => () => { for (const d of drafts.values())
        clearTimeout(d.timer); drafts.clear(); }, 'student: draft timers');
    return {
        async command(sessionId, command) {
            if ('id' in command && command.action !== 'deliver') {
                const saved = await flush(command.id);
                if (saved && 'revision' in command)
                    command.revision = saved.activity.revision;
            }
            const value = await raw(sessionId, command);
            if ('activity' in value && (command.action === 'answer' || command.action === 'retry')) {
                try {
                    localStorage.removeItem(keyOf(value.activity));
                }
                catch { }
            }
            return value;
        },
        async start(sessionId, selection, requestId) {
            const value = await raw(sessionId, { action: 'start', selection, requestId });
            if (!('activity' in value))
                throw new Error(t('menuUnavailable'));
            scope.uiWorkspace.openSession(sessionId);
            return value;
        },
        async open(sessionId, activityId, evidenceId) {
            const id = brandString(sessionId);
            if (scope.workspaces.list.getSnapshot().archivedSessionIds.includes(id))
                await scope.uiWorkspace.unarchiveSession(id);
            scope.uiWorkspace.openSession(id);
            const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(15000)]);
            const anchor = await scope.remote.student.learningAnchor(id, activityId, evidenceId ?? null, signal);
            if (!anchor.ok)
                throw new Error(anchor.error.message);
            if (anchor.value === null)
                return;
            await scope.sessions.using(id, { source: 'controllerOperation', signal }, async ({ binding }) => {
                await binding.session.loadThrough(anchor.value);
                await new Promise((resolve, reject) => {
                    const finish = (error) => { observer.disconnect(); signal.removeEventListener('abort', abort); error ? reject(error) : resolve(); };
                    const abort = () => finish(new Error(t('learningLocateFailed')));
                    const locate = () => {
                        const target = document.getElementById(`learning-${evidenceId ?? activityId}`);
                        if (!target)
                            return;
                        target.scrollIntoView({ behavior: 'instant', block: 'center' });
                        target.focus({ preventScroll: true });
                        finish();
                    };
                    const observer = new MutationObserver(locate);
                    observer.observe(document.body, { childList: true, subtree: true });
                    signal.addEventListener('abort', abort, { once: true });
                    if (signal.aborted)
                        abort();
                    else
                        locate();
                });
            });
        },
        async transcript(sessionId, command) {
            const result = await scope.remote.student.learningTranscript(sessionId, command, new AbortController().signal);
            if (!result.ok)
                throw new Error(result.error.message);
            return result.value;
        },
        recover(activity) {
            try {
                const value = JSON.parse(localStorage.getItem(keyOf(activity)) ?? 'null');
                if (value?.revision === activity.revision && value?.questionId === activity.checkpoint.questionId)
                    return checkpointSchema.parse(value.checkpoint);
            }
            catch { }
            return undefined;
        },
        schedule(activity, checkpoint, saved, failed) {
            let draft = drafts.get(activity.id);
            if (!draft) {
                draft = { activity, checkpoint, saved, failed };
                drafts.set(activity.id, draft);
            }
            else {
                draft.checkpoint = checkpoint;
                draft.saved = saved;
                draft.failed = failed;
            }
            try {
                const prefix = 'student-learning-draft:', keys = Object.keys(localStorage).filter(k => k.startsWith(prefix));
                for (const key of keys.slice(0, Math.max(0, keys.length - 19)))
                    if (key !== keyOf(activity))
                        localStorage.removeItem(key);
                localStorage.setItem(keyOf(activity), JSON.stringify({ revision: draft.activity.revision, questionId: checkpoint.questionId, checkpoint }));
            }
            catch {
                failed(new Error(t('learningUnsaved')));
            }
            if (!draft.timer && !draft.saving)
                draft.timer = setTimeout(() => { if (draft)
                    draft.timer = undefined; void flush(activity.id).catch(() => { }); }, 600);
        },
        flush,
        discard(id) { const d = drafts.get(id); if (d?.saving)
            throw new Error(t('learningSaving')); if (d) {
            clearTimeout(d.timer);
            localStorage.removeItem(keyOf(d.activity));
            drafts.delete(id);
        } },
        openKnowledge: () => scope.layout.selectPanel(brandString('student-knowledge')),
    };
}
//# sourceMappingURL=learning-actions.js.map