/** Pure guidance state derivation for the learning companion; never fabricates scores or mastery. */
import type { CompanionCharacter, CompanionMood } from './avatar-renderer.ts'
import type { Translate } from '../locales.ts'
import type { ListeningResume } from '../listening-resume.ts'
import type { RecitationResume } from '../recitation-resume.ts'
import type { CompanionBusState } from './companion-bus.ts'

/** Prefer the active session over another position from the same workspace. */
export function nextResume(sessionId: string, audio?: ListeningResume, text?: RecitationResume) {
  const positions = [
    ...(audio?.indexSha256 ? [{ kind: 'listening' as const, value: audio }] : []),
    ...(text?.indexSha256 ? [{ kind: 'recitation' as const, value: text }] : []),
  ]
  return positions
    .filter(({ value }) => Number.isInteger(value.index) && value.index >= 0 && (value.total === undefined || value.index < value.total))
    .sort((a, b) => Number(b.value.sessionId === sessionId) - Number(a.value.sessionId === sessionId) || b.value.updatedAt - a.value.updatedAt)[0]
}

/** One-click workbench action suggested by the learning companion. */
export type CompanionActionKind = 'onboarding' | 'exam' | 'listening' | 'recitation' | 'practice' | 'course' | 'rewards' | 'library'

/** Signals consumed by {@link deriveCompanionGuide} to pick the next companion state. */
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

/** Presentational companion mood, prompt copy, spoken text and optional primary action. */
export interface CompanionGuide {
  mood: CompanionMood
  message: string
  spokenText: string
  action?: { kind: CompanionActionKind; label: string }
}

const IDLE_GREETING = { teacher: 'compIdle', otter: 'compOcean', fox: 'compForest', astronaut: 'compSpace' } as const

/** Derive the companion's current mood, short prompt bubble and optional one-click next action.
 * @param input - Current workbench, profile, reward and conversation signals.
 * @param t - Localized copy helper.
 * @returns Presentational guidance state without side effects.
 */
export function deriveCompanionGuide(input: CompanionGuideInput, t: Translate): CompanionGuide {
  const say = (mood: CompanionMood, message: string, action?: CompanionGuide['action'], spokenText = message): CompanionGuide =>
    (action ? { mood, message, spokenText, action } : { mood, message, spokenText })
  const act = (kind: CompanionActionKind, message: string, labelKey: Parameters<Translate>[0]) =>
    say('idle', message, { kind, label: t(labelKey) })

  if (input.working && !input.listening && !input.signalMood && !input.playingMaterial) return say('thinking', t('compThinking'))
  if (input.listening) return say('listening', t('compListening'))
  if (input.playingMaterial) return say('listening', t('compOriginal'), undefined, '')
  if (input.signalMood) return say(input.signalMood, t(input.signalMood === 'celebrating' ? 'compCelebrating' : 'compEncouraging'))
  if (input.exercise) return say('idle', input.exercise.hint || t(input.exercise.ask ? 'compOfferHint' : 'compFocus'))
  if (input.showOnboarding) return act('onboarding', t('compOnboarding'), 'compActOnboarding')
  if (input.inProgressExamTitle) return act('exam', t('compExam').replace('{title}', input.inProgressExamTitle), 'compActExam')
  if (input.resumeListeningSentence !== undefined) return act('listening', t('compResumeListening').replace('{n}', String(input.resumeListeningSentence)), 'compActListening')
  if (input.resumeRecitationSentence !== undefined) return act('recitation', t('compResumeRecitation').replace('{n}', String(input.resumeRecitationSentence)), 'compActRecitation')
  if (input.readyCourseTitle) return act('course', t('compCourse').replace('{title}', input.readyCourseTitle), 'compActCourse')
  if (input.recommendedTopicTitle) return act('practice', t('compPractice').replace('{title}', input.recommendedTopicTitle), 'compActPractice')
  if (input.pendingRewards > 0) return act('rewards', t('compPendingRewards').replace('{n}', String(input.pendingRewards)), 'compActRewards')
  return act('library', t(IDLE_GREETING[input.character ?? 'teacher']), 'compActLibrary')
}
