/** Pure guidance state derivation for the learning companion; never fabricates scores or mastery. */
import type { CompanionMood } from './avatar-renderer.ts'
import type { Translate } from '../locales.ts'
import { cleanForCompanionSpeech } from './speech-player.ts'

export type CompanionActionKind = 'onboarding' | 'exam' | 'listening' | 'recitation' | 'practice' | 'course' | 'rewards' | 'library'

export interface CompanionGuideInput {
  working: boolean
  listening: boolean
  speaking: boolean
  signalMood?: Extract<CompanionMood, 'encouraging' | 'celebrating'> | undefined
  latestReplyText?: string | undefined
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
  if (input.working) {
    const message = t('compThinking')
    return { mood: 'thinking', message, spokenText: message }
  }
  if (input.listening) {
    const message = t('compListening')
    return { mood: 'listening', message, spokenText: message }
  }
  const replyText = input.latestReplyText ? cleanForCompanionSpeech(input.latestReplyText) : ''
  if (input.speaking && replyText) {
    return { mood: 'speaking', message: replyText.length > 90 ? `${replyText.slice(0, 90)}…` : replyText, spokenText: replyText }
  }
  if (input.signalMood === 'celebrating') {
    const message = t('compCelebrating')
    return { mood: 'celebrating', message, spokenText: message }
  }
  if (input.signalMood === 'encouraging') {
    const message = t('compEncouraging')
    return { mood: 'encouraging', message, spokenText: message }
  }
  if (input.showOnboarding) {
    const message = t('compOnboarding')
    return { mood: 'idle', message, spokenText: message, action: { kind: 'onboarding', label: t('compActOnboarding') } }
  }
  if (input.inProgressExamTitle) {
    const message = t('compExam').replace('{title}', input.inProgressExamTitle)
    return { mood: 'encouraging', message, spokenText: replyText || message, action: { kind: 'exam', label: t('compActExam') } }
  }
  if (input.resumeListeningSentence !== undefined) {
    const message = t('compResumeListening').replace('{n}', String(input.resumeListeningSentence))
    return { mood: 'idle', message, spokenText: replyText || message, action: { kind: 'listening', label: t('compActListening') } }
  }
  if (input.resumeRecitationSentence !== undefined) {
    const message = t('compResumeRecitation').replace('{n}', String(input.resumeRecitationSentence))
    return { mood: 'idle', message, spokenText: replyText || message, action: { kind: 'recitation', label: t('compActRecitation') } }
  }
  if (input.recommendedTopicTitle) {
    const message = t('compPractice').replace('{title}', input.recommendedTopicTitle)
    return { mood: 'encouraging', message, spokenText: replyText || message, action: { kind: 'practice', label: t('compActPractice') } }
  }
  if (input.readyCourseTitle) {
    const message = t('compCourse').replace('{title}', input.readyCourseTitle)
    return { mood: 'idle', message, spokenText: replyText || message, action: { kind: 'course', label: t('compActCourse') } }
  }
  if (input.pendingRewards > 0) {
    const message = t('compPendingRewards').replace('{n}', String(input.pendingRewards))
    return { mood: 'celebrating', message, spokenText: replyText || message, action: { kind: 'rewards', label: t('compActRewards') } }
  }
  if (replyText) {
    return { mood: 'encouraging', message: replyText.length > 90 ? `${replyText.slice(0, 90)}…` : replyText, spokenText: replyText }
  }
  const message = t('compIdle')
  return { mood: 'idle', message, spokenText: message, action: { kind: 'library', label: t('compActLibrary') } }
}
