/** Photo transcription is evidence for review; matching a transcript never confirms a result. */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type ExamPhoto, type ExamVersion, type ReviewedAnswer } from './schema.ts';
/** Reject missing/foreign items and keep illegible or ambiguous responses unscored. */
export declare function parseExamTranscription(value: unknown, version: ExamVersion): ReviewedAnswer[];
/** Transcribe selected pages through a restricted native session without showing accepted answers to the model. */
export declare function recognizeExam(ctx: Context, agent: Agent, version: ExamVersion, photos: {
    metadata: ExamPhoto;
    bytes: Buffer;
}[], timeoutMs: number, signal: AbortSignal): Promise<ReviewedAnswer[]>;
//# sourceMappingURL=recognize.d.ts.map