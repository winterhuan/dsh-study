import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { TutoringAnswer } from './answer.ts';
import type { SpeechConfig } from '../knowledge/speech-config.ts';
/** Transcribe a bounded learner recording locally; retain original audio in the explicit submission.
 * @param ctx - Native local speech, subprocess and recording owners.
 * @param agent - Authorized learning session.
 * @param recording - Validated browser recording.
 * @param config - Speech configuration; external mode is deliberately not used for learner audio.
 * @param signal - Cancels decoding and transcription.
 * @returns Unreviewed text, never a correctness or pronunciation judgment.
 */
export declare function readingText(ctx: Context, agent: Agent, recording: NonNullable<TutoringAnswer['recording']>, config: SpeechConfig, signal: AbortSignal): Promise<string>;
//# sourceMappingURL=reading.d.ts.map