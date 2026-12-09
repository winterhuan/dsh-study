import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type AudioTranscript } from './transcript.ts';
import type { LessonAudio } from './audio-schema.ts';
/** A user-configured OpenAI-compatible timestamp transcription service. */
export interface SpeechConfig {
    baseUrl: string;
    apiKeyRef: string;
    model: string;
}
/** Decode segment timing without inventing alignment from text length.
 * @param value - Untrusted verbose transcription response.
 * @param audio - Immutable source identity and measured duration.
 * @returns Ordered draft segments with a human-review reminder.
 */
export declare function transcriptionSegments(value: unknown, audio: LessonAudio): AudioTranscript['segments'];
/** Call the configured speech endpoint and retain input/output in a read-only native task.
 * @param ctx - Credentials, native session and attachment owners.
 * @param agent - Authorized learning session.
 * @param audio - Original recording metadata.
 * @param bytes - Digest-checked original bytes.
 * @param reference - Optional textbook vocabulary, not assumed to be the spoken transcript.
 * @param config - Explicit speech destination and credential reference.
 * @param signal - Request and task lifetime cancellation.
 * @returns Validated sentence timing; no model-derived grades.
 */
export declare function transcribe(ctx: Context, agent: Agent, audio: LessonAudio, bytes: Buffer, reference: string, config: SpeechConfig, signal: AbortSignal): Promise<AudioTranscript['segments']>;
//# sourceMappingURL=transcribe.d.ts.map