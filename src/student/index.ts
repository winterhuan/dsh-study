import { StudentProfile } from './profile/service.ts'
export { StudentProfile } from './profile/service.ts'
import { speechConfig } from './knowledge/speech-config.ts'
import { ttsConfig, type TtsConfig } from './tts/config.ts'
import { StudentTts } from './tts/service.ts'
import { fastModelConfig, studyModelsConfig, type FastModelConfig, type StudyModelsConfig } from './fast-model/config.ts'
import { StudentFastModel } from './fast-model/service.ts'
import { StudentRecent } from './tutoring/recent.ts'
import type { Context } from '@deepseek-ai/cordis'
import { registerTaskSessions } from './task-sessions.ts'
import { StudentMistakes } from './mistakes/service.ts'
import { StudentRecords } from './records/service.ts'
import StudentRemote from './remote-service.ts'
import type { StudentTransportConfig } from './types.ts'
import { StudentOpenmaicPlayback } from './openmaic/playback.ts'
import { StudentOpenmaicSettings } from './openmaic/settings.ts'
import { StudentOpenmaic, openmaicConfig } from './openmaic/service.ts'
import type { StudentOpenmaicConfig } from './openmaic/service.ts'
import z from '@deepseek-ai/schemastery'
import { StudentTextbooks, textbookConfig, type TextbookConfig } from './textbooks/service.ts'
export * from './remote-service.ts'
export type * from './types.ts'

/** Independent student plugin identity. */
export const name = 'student'
/** Host services mount independently from the optional browser client. */
export const inject = ['credentials', 'agents', 'attachments', 'llm', 'typert']
/** Validated Host refresh interval and serialized response cap. */
export interface StudentHostConfig extends StudentTransportConfig { openmaic: StudentOpenmaicConfig; textbooks: TextbookConfig; tts?: TtsConfig; fastModel?: FastModelConfig; models?: StudyModelsConfig }
export const Config = z.object({ refreshIntervalMs: z.number().step(1).min(1).max(2_147_483_647).default(3000), speech: speechConfig.default({}), tts: ttsConfig.default({}), fastModel: fastModelConfig.default({}), models: studyModelsConfig.default({}), assistanceTimeoutMs: z.number().step(1).min(1000).max(600000).default(120000), maxWireBytes: z.number().step(1).min(1024).default(1_048_576), openmaic: openmaicConfig.default({}), textbooks: textbookConfig.default({}) })

/** Register Student reads, textbook management and course access for the Host lifetime. */
export async function apply(context: Context, config: StudentHostConfig): Promise<void> {
  registerTaskSessions(context)
  context.plugin(StudentOpenmaic, config.openmaic)
  context.plugin(StudentOpenmaicSettings, { ...config.openmaic, ffmpegPath: config.speech?.ffmpegPath ?? 'ffmpeg' })
  context.plugin(StudentOpenmaicPlayback)
  await context.plugin(StudentRecords)
  await context.plugin(StudentMistakes)
  await context.plugin(StudentTextbooks, config.textbooks)
  context.plugin(StudentTts, config.tts ?? {})
  context.plugin(StudentFastModel, { fastModel: config.fastModel, models: config.models })
  await context.plugin(StudentRecent)
  context.plugin(StudentRemote, config)
  context.plugin(StudentProfile, config)
}
