/** Unified global toast snapshot store supporting semantic tones and legacy boolean notifications. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'

export type StudyToastTone = 'info' | 'success' | 'warn' | 'error'

export interface StudyToastNotice {
  readonly id: number
  readonly message: string
  readonly tone: StudyToastTone
  /** Backwards-compatible boolean mirror (`tone === 'success'`). */
  readonly success: boolean
}

export interface StudyToastController {
  readonly store: ReturnType<typeof createSnapshotStore<StudyToastNotice | undefined>>
  readonly notify: (message: string, successOrTone?: boolean | StudyToastTone) => void
  readonly dismiss: () => void
}

/** Create a lightweight snapshot-backed toast controller for the Study plugin overlay. */
export function createStudyToastController(): StudyToastController {
  const store = createSnapshotStore<StudyToastNotice | undefined>(undefined)
  let nextId = 0

  return {
    store,
    notify(message, successOrTone = true) {
      const tone: StudyToastTone = typeof successOrTone === 'boolean'
        ? (successOrTone ? 'success' : 'error')
        : successOrTone
      store.set({
        id: ++nextId,
        message,
        tone,
        success: tone === 'success',
      })
    },
    dismiss() {
      store.set(undefined)
    },
  }
}
