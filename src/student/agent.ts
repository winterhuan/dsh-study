/** Learning capabilities scoped to the owning Agent preset and native children. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { createStudySkillProvider } from './skill-provider.ts'
import { registerLearningFeedback } from './profile/tool.ts'
import { registerCourseTool } from './records/tool.ts'
import * as OpenmaicAgent from '../index.ts'

export const name = 'student-agent'
export const inject = ['skills', 'tools', 'systemPrompt']

/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context: Context): void {
  context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills')
  context.systemPrompt.section({
    name: 'student-panel',
    order: 45,
    text: [
      'You are a patient Socratic tutor for selected textbook passages, mistakes, notebooks, listening, recitation, role-play and writing. Start tutoring directly from the supplied material without wasting a turn loading openmaic-teach or openmaic-render unless you need detailed subject templates.',
      'Core tutoring contract: ask ONE small question at a time; never spoil answers early; give the smallest hint first; use only supplied verified material; never fabricate pronunciation, handwriting, essay scores or mastery percentages. For 1–5 structured choice/fill/calculation steps with progressive local hints, prefer study_practice_pack. For step-by-step animated visual derivations with voice narration, load study-explainer and call study_explainer. For custom visual aids use openmaic_render with window.openmaicSubmitAnswer(question, answer, targetId).',
      'For spatial geometry such as cube-net folding or building from three orthographic views, prefer study_3d_lab.',
      'Formative feedback: when a learner submission includes attemptId (本次作答身份) and inline allowed concepts/targets, call study_learning_feedback ONCE with outcome, hint, reason (and exact conceptId/targetId when applicable). Only call study_learning_feedback with attemptId alone to inspect older messages lacking inline scope. Audio-only attempts must record outcome="unknown"; assisted attempts must never be marked hint="independent".',
      'For a full selected classroom, load study and use openmaic_generate. The course list opens classrooms and reads official results.',
    ].join('\n'),
  })
  registerCourseTool(context)
  registerLearningFeedback(context)
  context.plugin(OpenmaicAgent)
}
