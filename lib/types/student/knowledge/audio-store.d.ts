/** Protected audio associations and immutable workspace originals used by course snapshots. */
import type { DatabaseSync } from 'node:sqlite';
import { type LessonAudio, type AudioUpload } from './audio-schema.ts';
import type { KnowledgeLesson, TranscriptSummary } from './schema.ts';
import { type AudioTranscript, type TranscriptCommand } from './transcript.ts';
/** One connection owns associations; source files remain available to admitted courses after removal. */
export declare class LessonAudioStore {
    private readonly db;
    readonly workspace: string;
    constructor(db: DatabaseSync, workspace: string);
    /** List metadata without reading or transferring recordings. */
    list(bookId: string): LessonAudio[];
    /** Import a decodable audio container; repeated originals in the same lesson reuse their identity. */
    upload(input: AudioUpload, lesson: KnowledgeLesson, signal: AbortSignal): Promise<LessonAudio>;
    /** Retire a library association; admitted courses keep their original source reference. */
    remove(bookId: string, id: string): void;
    private assertAudioPath;
    private verifyAudioBytes;
    /** Read the exact retained original and reject file replacement or path escape. */
    bytes(recording: LessonAudio): Buffer;
    /** Asynchronously read the exact retained original without blocking the event loop. */
    bytesAsync(recording: LessonAudio): Promise<Buffer>;
    /** Read the latest transcript for this recording, marking a replaced source stale. */
    transcript(audioId: string, sha256: string): AudioTranscript | undefined;
    /** Summarize transcript readiness for catalog rendering without transferring transcript text. */
    transcriptSummary(audioId: string, sha256: string): TranscriptSummary;
    private receiptValue;
    /** Return a completed request before spending another model call. */
    transcriptReceipt(command: Exclude<TranscriptCommand, {
        action: 'read';
    }>): AudioTranscript | undefined;
    /** Write a new transcript revision and its retry receipt together. */
    saveTranscript(command: Exclude<TranscriptCommand, {
        action: 'read';
    }>, duration: number, generated?: AudioTranscript['segments']): AudioTranscript;
    private writeTranscript;
}
//# sourceMappingURL=audio-store.d.ts.map