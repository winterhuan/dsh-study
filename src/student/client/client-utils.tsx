/** Shared lightweight browser UI helpers for student RPC unwrapping, file reading, diff display and unload guards. */
import { useEffect } from 'react'
import type { DiffPart } from './text-diff.ts'

/** Result shape returned by Typert remote command calls. */
export type RemoteResult<T> = { ok: true; value: T } | { ok: false; error: { message: string } }

/** Unwrap a Typert remote call or throw its error message. */
export async function unwrapRemote<T>(call: Promise<RemoteResult<T>>): Promise<T> {
  const result = await call
  if (!result.ok) throw new Error(result.error.message)
  return result.value
}

/** Read a Blob/File as raw base64 data (without the `data:...;base64,` prefix). */
export function readFileAsBase64(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string'
      ? resolve(reader.result.slice(reader.result.indexOf(',') + 1))
      : reject(reader.error)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** Warn before leaving the page while an unsaved learner edit or review is active. */
export function useBeforeUnloadGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}

/** Render contiguous text diff parts with semantic `<ins>`, `<del>`, and `<span>` tags. */
export function TextDiffView({ parts }: { parts: readonly DiffPart[] }) {
  return <>{parts.map((part, index) => part.added
    ? <ins key={index}>{part.value}</ins>
    : part.removed
      ? <del key={index}>{part.value}</del>
      : <span key={index}>{part.value}</span>)}</>
}

/** Create a lightweight in-memory one-shot intent channel with subscription support. */
export function createIntentChannel<T extends object>() {
  let current: (T & { sequence: number }) | undefined
  let sequence = 0
  const listeners = new Set<() => void>()
  return {
    publish(intent: T): number {
      sequence += 1
      current = { ...intent, sequence }
      for (const listener of listeners) listener()
      return sequence
    },
    read: () => current,
    consume(expected?: number): void {
      if (current && (expected === undefined || current.sequence === expected)) current = undefined
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
