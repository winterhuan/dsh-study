import type { TutoringAnswer } from '../tutoring/answer.ts';
type Recording = NonNullable<TutoringAnswer['recording']>;
/** Encode one bounded learner recording for native answer admission. */
export declare function readRecording(blob: Blob): Promise<Recording>;
export {};
//# sourceMappingURL=recording.d.ts.map