/** Pure guidance state derivation for the learning companion; never fabricates scores or mastery. */
import type { CompanionMood } from './avatar-renderer.ts'
import type { Translate } from '../locales.ts'
import type { CompanionCharacter } from './avatar-renderer.ts'
import type { ListeningResume } from '../listening-resume.ts'
import type { RecitationResume } from '../recitation-resume.ts'
import type { CompanionBusState } from './companion-bus.ts'

/** Prefer the active session over another position from the same workspace. */
export function nextResume(sessionId: string, audio?: ListeningResume, text?: RecitationResume) {
  const positions = [
    ...(audio?.indexSha256 ? [{ kind: 'listening' as const, value: audio }] : []),
    ...(text?.indexSha256 ? [{ kind: 'recitation' as const, value: text }] : []),
  ]
  return positions.filter(({ value }) => Number.isInteger(value.index) && value.index >= 0 &&
    (value.total === undefined || value.index < value.total))
    .sort((a, b) => Number(b.value.sessionId === sessionId) - Number(a.value.sessionId === sessionId) ||
      b.value.updatedAt - a.value.updatedAt)[0]
}

export type CompanionActionKind = 'onboarding' | 'exam' | 'listening' | 'recitation' | 'practice' | 'course' | 'rewards' | 'library'

export interface CompanionGuideInput {
  exercise?: CompanionBusState['exercise']
  character?: CompanionCharacter
  playingMaterial?: boolean
  working: boolean
  listening: boolean
  speaking: boolean
  signalMood?: Extract<CompanionMood, 'encouraging' | 'celebrating'> | undefined
  pendingRewards: number
  showOnboarding: boolean
  inProgressExamTitle?: string | undefined
  resumeListeningSentence?: number | undefined
  resumeRecitationSentence?: number | undefined
  recommendedTopicTitle?: string | undefined
  readyCourseTitle?: string | undefined
}

export interface CompanionGuide {
  mood: CompanionMood
  message: string
  spokenText: string
  action?: { kind: CompanionActionKind; label: string }
}

/** Derive the companion's current mood, short prompt bubble and optional one-click next action.
 * @param input - Current workbench, profile, reward and conversation signals.
 * @param t - Localized copy helper.
 * @returns Presentational guidance state without side effects.
 */
export function deriveCompanionGuide(input: CompanionGuideInput, t: Translate): CompanionGuide {
  if (input.working && !input.listening && !input.signalMood && !input.playingMaterial) {
    const message = t('compThinking')
    return { mood: 'thinking', message, spokenText: message }
  }
  if (input.listening) {
    const message = t('compListening')
    return { mood: 'listening', message, spokenText: message }
  }
  if (input.playingMaterial) {
    return { mood: 'listening', message: t('compOriginal'), spokenText: '' }
  }
  if (input.signalMood === 'celebrating') {
    const message = t('compCelebrating')
    return { mood: 'celebrating', message, spokenText: message }
  }
  if (input.signalMood === 'encouraging') {
    const message = t('compEncouraging')
    return { mood: 'encouraging', message, spokenText: message }
  }
  if (input.exercise) {
    const message = input.exercise.hint || t(input.exercise.ask ? 'compOfferHint' : 'compFocus')
    return { mood: 'idle', message, spokenText: message }
  }
  if (input.showOnboarding) {
    const message = t('compOnboarding')
    return { mood: 'idle', message, spokenText: message, action: { kind: 'onboarding', label: t('compActOnboarding') } }
  }
  if (input.inProgressExamTitle) {
    const message = t('compExam').replace('{title}', input.inProgressExamTitle)
    return { mood: 'idle', message, spokenText: message, action: { kind: 'exam', label: t('compActExam') } }
  }
  if (input.resumeListeningSentence !== undefined) {
    const message = t('compResumeListening').replace('{n}', String(input.resumeListeningSentence))
    return { mood: 'idle', message, spokenText: message, action: { kind: 'listening', label: t('compActListening') } }
  }
  if (input.resumeRecitationSentence !== undefined) {
    const message = t('compResumeRecitation').replace('{n}', String(input.resumeRecitationSentence))
    return { mood: 'idle', message, spokenText: message, action: { kind: 'recitation', label: t('compActRecitation') } }
  }
  if (input.recommendedTopicTitle) {
    const message = t('compPractice').replace('{title}', input.recommendedTopicTitle)
    return { mood: 'idle', message, spokenText: message, action: { kind: 'practice', label: t('compActPractice') } }
  }
  if (input.readyCourseTitle) {
    const message = t('compCourse').replace('{title}', input.readyCourseTitle)
    return { mood: 'idle', message, spokenText: message, action: { kind: 'course', label: t('compActCourse') } }
  }
  if (input.pendingRewards > 0) {
    const message = t('compPendingRewards').replace('{n}', String(input.pendingRewards))
    return { mood: 'idle', message, spokenText: message, action: { kind: 'rewards', label: t('compActRewards') } }
  }
  const greeting = { teacher: 'compIdle', otter: 'compOcean', fox: 'compForest', astronaut: 'compSpace' } as const
  const message = t(greeting[input.character ?? 'teacher'])
  return { mood: 'idle', message, spokenText: message, action: { kind: 'library', label: t('compActLibrary') } }
}
