/** Client callbacks own draft timers and native navigation, without introducing another session. */
import type { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionSeq } from '@deepseek-ai/dsh-session/types'
import { checkpointSchema, type ActivityCheckpoint, type LearningActivity, type LearningActivityView, type LearningCommand, type ActivitySelection, type TranscriptCommand } from '../learning/activity-schema.ts'
import type { StudentSessionId } from '../types.ts'
import type { Translate } from './locales.ts'

type Draft = { checkpoint: ActivityCheckpoint; activity: LearningActivity; request?: Extract<LearningCommand, { action: 'checkpoint' }> | undefined; timer?: ReturnType<typeof setTimeout> | undefined; saving?: Promise<LearningActivityView> | undefined; saved(value: LearningActivityView): void; failed(error: Error): void }
const keyOf = (a: LearningActivity) => 'student-learning-draft:' + JSON.stringify([a.sessionId, a.owner, a.id])
/** One callback face is shared by the sidebar, source details and conversation cards. */
export function createLearningActions(scope: Context, t: Translate) {
  const drafts = new Map<string, Draft>()
  const lifetime = new AbortController()
  scope.effect(() => () => lifetime.abort(), 'student: navigation lifetime')
  const raw = async (sessionId: StudentSessionId, command: LearningCommand) => {
    const result = await scope.remote.student.learning(sessionId, command, new AbortController().signal)
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }
  const flush = async (id: string): Promise<LearningActivityView | undefined> => {
    const draft = drafts.get(id)
    if (!draft) return
    if (draft.saving) { const saved = await draft.saving; return await flush(id) ?? saved }
    clearTimeout(draft.timer)
    const checkpoint = structuredClone(draft.checkpoint)
    const command = draft.request ??= { action: 'checkpoint', id, requestId: crypto.randomUUID(), revision: draft.activity.revision, checkpoint }
    draft.saving = (async () => {
      const value = await raw(brandString<StudentSessionId>(draft.activity.sessionId), command)
      if (!('activity' in value)) throw new Error(t('menuUnavailable'))
      draft.activity = value.activity; draft.request = undefined
      if (JSON.stringify(draft.checkpoint) === JSON.stringify(command.checkpoint)) { drafts.delete(id); try { localStorage.removeItem(keyOf(value.activity)) } catch {} }
      draft.saved(value)
      return value
    })()
    try { const result = await draft.saving; draft.saving = undefined; return drafts.has(id) ? await flush(id) : result }
    catch (error) { draft.saving = undefined; draft.failed(error instanceof Error ? error : new Error(t('menuUnavailable'))); throw error }
  }
  scope.effect(() => () => { for (const d of drafts.values()) clearTimeout(d.timer); drafts.clear() }, 'student: draft timers')
  return {
    async command(sessionId: StudentSessionId, command: LearningCommand) {
      if ('id' in command && command.action !== 'deliver') {
        const saved = await flush(command.id)
        if (saved && 'revision' in command) command.revision = saved.activity.revision
      }
      const value = await raw(sessionId, command)
      if ('activity' in value && (command.action === 'answer' || command.action === 'retry')) {
        try { localStorage.removeItem(keyOf(value.activity)) } catch {}
      }
      return value
    },
    async start(sessionId: StudentSessionId, selection: ActivitySelection, requestId: string) {
      const value = await raw(sessionId, { action: 'start', selection, requestId })
      if (!('activity' in value)) throw new Error(t('menuUnavailable'))
      scope.uiWorkspace.openSession(sessionId)
      return value
    },
    async open(sessionId: string, activityId: string, evidenceId?: string) {
      const id = brandString<StudentSessionId>(sessionId)
      if (scope.workspaces.list.getSnapshot().archivedSessionIds.includes(id)) await scope.uiWorkspace.unarchiveSession(id)
      scope.uiWorkspace.openSession(id)
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(15000)])
      const anchor = await scope.remote.student.learningAnchor(id, activityId, evidenceId ?? null, signal)
      if (!anchor.ok) throw new Error(anchor.error.message)
      if (anchor.value === null) return
      await scope.sessions.using(id, { source: 'controllerOperation', signal }, async ({ binding }) => {
        await binding.session.loadThrough(anchor.value as SessionSeq)
        await new Promise<void>((resolve, reject) => {
          const finish = (error?: Error) => { observer.disconnect(); signal.removeEventListener('abort', abort); error ? reject(error) : resolve() }
          const abort = () => finish(new Error(t('learningLocateFailed')))
          const locate = () => {
            const target = document.getElementById(`learning-${evidenceId ?? activityId}`)
            if (!target) return
            target.scrollIntoView({ behavior: 'instant', block: 'center' })
            target.focus({ preventScroll: true })
            finish()
          }
          const observer = new MutationObserver(locate)
          observer.observe(document.body, { childList: true, subtree: true })
          signal.addEventListener('abort', abort, { once: true })
          if (signal.aborted) abort(); else locate()
        })
      })
    },
    async transcript(sessionId: StudentSessionId, command: TranscriptCommand) {
      const result = await scope.remote.student.learningTranscript(sessionId, command, new AbortController().signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    },
    recover(activity: LearningActivity): ActivityCheckpoint | undefined {
      try { const value = JSON.parse(localStorage.getItem(keyOf(activity)) ?? 'null'); if (value?.revision === activity.revision && value?.questionId === activity.checkpoint.questionId) return checkpointSchema.parse(value.checkpoint) } catch {}
      return undefined
    },
    schedule(activity: LearningActivity, checkpoint: ActivityCheckpoint, saved: Draft['saved'], failed: Draft['failed']) {
      let draft = drafts.get(activity.id)
      if (!draft) { draft = { activity, checkpoint, saved, failed }; drafts.set(activity.id, draft) }
      else { draft.checkpoint = checkpoint; draft.saved = saved; draft.failed = failed }
      try {
        const prefix = 'student-learning-draft:', keys = Object.keys(localStorage).filter(k => k.startsWith(prefix))
        for (const key of keys.slice(0, Math.max(0, keys.length - 19))) if (key !== keyOf(activity)) localStorage.removeItem(key)
        localStorage.setItem(keyOf(activity), JSON.stringify({ revision: draft.activity.revision, questionId: checkpoint.questionId, checkpoint }))
      } catch { failed(new Error(t('learningUnsaved'))) }
      if (!draft.timer && !draft.saving) draft.timer = setTimeout(() => { if (draft) draft.timer = undefined; void flush(activity.id).catch(() => {}) }, 600)
    },
    flush,
    discard(id: string) { const d = drafts.get(id); if (d?.saving) throw new Error(t('learningSaving')); if (d) { clearTimeout(d.timer); localStorage.removeItem(keyOf(d.activity)); drafts.delete(id) } },
    openKnowledge: () => scope.layout.selectPanel(brandString<import('@deepseek-ai/dsh-client-ui-layout/client').MainPanelId>('student-knowledge')),
  }
}
export type LearningActions = ReturnType<typeof createLearningActions>
