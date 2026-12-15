/** Shared browser positions. Legacy entries without a workspace belong only to their original session. */
import { useSyncExternalStore } from 'react'
import type { StudentSessionId } from '../types.ts'

interface Position {
  sessionId: StudentSessionId
  workspace?: string | undefined
  updatedAt: number
  total?: number | undefined
  completedCount?: number | undefined
}

const event = 'study:resume-change'
function subscribe(update: () => void) {
  window.addEventListener(event, update)
  window.addEventListener('storage', update)
  return () => {
    window.removeEventListener(event, update)
    window.removeEventListener('storage', update)
  }
}
function snapshot() {
  try { return JSON.stringify([localStorage.getItem('study:listening-resume'), localStorage.getItem('study:recitation-resume')]) } catch { return '' }
}

/** Refresh the desk and companion when either practice position changes. */
export function useResumeUpdates(): void { useSyncExternalStore(subscribe, snapshot, () => '') }

/** Store one position per session and remove matching copies when practice finishes. */
export function resumeStorage<T extends Position>(key: string, same: (left: T, right: T) => boolean) {
  function readAll(): Record<string, T> {
    try {
      const values: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
      return values && typeof values === 'object' && !Array.isArray(values) ? values as Record<string, T> : {}
    } catch { return {} }
  }
  function complete(item: T) { return !!item.total && (item.completedCount ?? 0) >= item.total }
  function read(sessionId: StudentSessionId, workspace?: string): T | undefined {
    const all = readAll(), own = all[sessionId]
    if (own && (!own.workspace || own.workspace === workspace) && !complete(own)) return own
    if (!workspace) return undefined
    return Object.values(all).filter(item => item?.workspace === workspace && !complete(item)).sort((a, b) => b.updatedAt - a.updatedAt)[0]
  }
  function save(value: T): void {
    try {
      const all = readAll()
      for (const [id, entry] of Object.entries(all)) {
        if (!entry || !same(entry, value)) continue
        if (id === value.sessionId || value.workspace && entry.workspace === value.workspace) delete all[id]
      }
      if (!complete(value)) all[value.sessionId] = value
      localStorage.setItem(key, JSON.stringify(all))
      window.dispatchEvent(new Event(event))
    } catch { /* Storage can be unavailable during practice. */ }
  }
  function remove(value: T) {
    const all = readAll()
    if (all[value.sessionId]?.updatedAt !== value.updatedAt) return
    delete all[value.sessionId]
    try { localStorage.setItem(key, JSON.stringify(all)); window.dispatchEvent(new Event(event)) } catch { /* Storage is optional. */ }
  }
  return { read, save, remove }
}
