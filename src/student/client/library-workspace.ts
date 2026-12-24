/** Keep the catalog's source session stable while generation adds another session to the workspace. */
import { useEffect, useState } from 'react'
import { isStudentTaskSession, isStudentTaskWorkspace } from '../task-session.ts'
import type { StudentSessionId } from '../types.ts'

/** Select active non-subagent student workspace sessions from the client session store. */
export function selectStudentSessions<T extends { cwd?: string; parentId?: unknown; origin?: string; projectionValues?: { agentPreset?: unknown } }>(state: { ids: readonly string[]; byId: Record<string, T | undefined> }): T[] {
  return state.ids.map(id => state.byId[id]!).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student'))
}

/** Reference-equality comparator for session list selectors. */
export function sameSessionList<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index])
}

/** Select and track one main learning workspace session across background task updates. */
export function useLibraryWorkspace<T extends { id: StudentSessionId; cwd?: string | undefined }>(candidates: T[], source?: StudentSessionId) {
  const sessions = candidates.filter(item => !isStudentTaskSession(item.id) && !isStudentTaskWorkspace(item.cwd))
  const [id, setId] = useState(source ?? sessions[0]?.id)
  const session = sessions.find(item => item.id === (source ?? id)) ?? (source ? undefined : sessions[0])
  useEffect(() => { if (session) setId(session.id) }, [session?.id])
  const workspaces = sessions.filter((item, index) => sessions.findIndex(other => other.cwd === item.cwd) === index)
  return { session, workspaces, selectWorkspace: (cwd: string) => setId(sessions.find(item => item.cwd === cwd)?.id) }
}
