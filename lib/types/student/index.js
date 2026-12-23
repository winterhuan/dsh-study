import { StudentProfile } from "./profile/service.js";
export { StudentProfile } from "./profile/service.js";
import { speechConfig } from "./knowledge/speech-config.js";
import { ttsConfig } from "./tts/config.js";
import { StudentTts } from "./tts/service.js";
import { fastModelConfig, studyModelsConfig } from "./fast-model/config.js";
import { StudentFastModel } from "./fast-model/service.js";
import { StudentRecent } from "./tutoring/recent.js";
import { registerTaskSessions } from "./task-sessions.js";
import { StudentMistakes } from "./mistakes/service.js";
import { StudentRecords } from "./records/service.js";
import StudentRemote from "./remote-service.js";
import { StudentOpenmaicPlayback } from "./openmaic/playback.js";
import { StudentOpenmaicSettings } from "./openmaic/settings.js";
import { StudentOpenmaic, openmaicConfig } from "./openmaic/service.js";
import z from '@deepseek-ai/schemastery';
import { StudentTextbooks, textbookConfig } from "./textbooks/service.js";
export * from "./remote-service.js";
/** Independent student plugin identity. */
export const name = 'student';
/** Host services mount independently from the optional browser client. */
export const inject = ['credentials', 'agents', 'attachments', 'llm', 'typert'];
export const Config = z.object({ refreshIntervalMs: z.number().step(1).min(1).max(2_147_483_647).default(3000), speech: speechConfig.default({}), tts: ttsConfig.default({}), fastModel: fastModelConfig.default({}), models: studyModelsConfig.default({}), assistanceTimeoutMs: z.number().step(1).min(1000).max(600000).default(120000), maxWireBytes: z.number().step(1).min(1024).default(1_048_576), openmaic: openmaicConfig.default({}), textbooks: textbookConfig.default({}) });
/** Register Student reads, textbook management and course access for the Host lifetime. */
export async function apply(context, config) {
    registerTaskSessions(context);
    context.plugin(StudentOpenmaic, config.openmaic);
    context.plugin(StudentOpenmaicSettings, { ...config.openmaic, ffmpegPath: config.speech?.ffmpegPath ?? 'ffmpeg' });
    context.plugin(StudentOpenmaicPlayback);
    await context.plugin(StudentRecords);
    await context.plugin(StudentMistakes);
    await context.plugin(StudentTextbooks, config.textbooks);
    context.plugin(StudentTts, config.tts ?? {});
    context.plugin(StudentFastModel, { fastModel: config.fastModel, models: config.models });
    await context.plugin(StudentRecent);
    context.plugin(StudentRemote, config);
    context.plugin(StudentProfile, config);
}
//# sourceMappingURL=index.js.map