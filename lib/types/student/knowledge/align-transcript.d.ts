import type { AudioTranscript } from './transcript.ts';
/** Extract prose without treating markup, images or page furniture as speech. */
export declare function extractReferenceSentences(markdown: string): string[];
/** Repair high-confidence text only; measured timing is immutable. */
export declare function alignSegmentsWithReference(segments: AudioTranscript['segments'], reference: string): AudioTranscript['segments'];
//# sourceMappingURL=align-transcript.d.ts.map