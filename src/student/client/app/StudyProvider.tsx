/** Shared React context and toast overlay for the Study client application shell. */
import { createContext, useContext, type ReactNode } from 'react'
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudyNavigator } from '../platform/navigation/navigator.ts'
import type { StudyToastController } from '../platform/toast/store.ts'
import type { StudyActions } from './actions.ts'

export interface StudyAppContextValue {
  readonly navigator: StudyNavigator
  readonly toast: StudyToastController
  readonly actions: StudyActions
}

const StudyAppContext = createContext<StudyAppContextValue | null>(null)

export interface StudyAppProviderProps {
  readonly value: StudyAppContextValue
  readonly children?: ReactNode
}

/** Provide shared Study navigation, toast, and RPC actions to descendant feature surfaces. */
export function StudyAppProvider({ value, children }: StudyAppProviderProps) {
  return <StudyAppContext.Provider value={value}>{children}</StudyAppContext.Provider>
}

/** Read the Study application context, returning null when mounted in isolated unit tests. */
export function useOptionalStudyApp(): StudyAppContextValue | null {
  return useContext(StudyAppContext)
}

/** Read the Study application context, throwing when called outside `StudyAppProvider`. */
export function useStudyApp(): StudyAppContextValue {
  const value = useContext(StudyAppContext)
  if (!value) throw new Error('useStudyApp must be called inside StudyAppProvider')
  return value
}

export type StudyToastOverlayFace = {
  hooks: { notice: StudyToastController['store'] }
  dismiss: () => void
}

/** Global toast overlay mounted in DSH `shell.overlay` and driven by `StudyToastController`. */
export function StudyToastOverlay({ useNotice, dismiss }: PropsRuntime<'shell.overlay'> & InjectFace<StudyToastOverlayFace>) {
  const notice = useNotice(value => value)
  return notice ? (
    <Toast
      key={notice.id}
      text={notice.message}
      {...(notice.tone === 'success' ? { tone: 'success' as const } : {})}
      onDone={dismiss}
    />
  ) : null
}
