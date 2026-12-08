/** Protected audio associations and immutable workspace originals used by course snapshots. */
import type { DatabaseSync } from 'node:sqlite';
import { type LessonAudio, type AudioUpload } from './audio-schema.ts';
import type { KnowledgeLesson } from './schema.ts';
/** One connection owns associations; source files remain available to admitted courses after removal. */
export declare class LessonAudioStore {
    private readonly db;
    readonly workspace: string;
    constructor(db: DatabaseSync, workspace: string);
    /** List metadata without reading or transferring recordings. */
    list(bookId: string): LessonAudio[];
    /** Import a decodable audio container; repeated originals in the same lesson reuse their identity. */
    upload(input: AudioUpload, lesson: KnowledgeLesson, signal: AbortSignal): Promise<LessonAudio>;
    /** Remove a library association; courses retain their original source reference. */
    remove(bookId: string, id: string): void;
    /** Read the exact retained original and reject file replacement or path escape. */
    bytes(recording: LessonAudio): Buffer;
}
//# sourceMappingURL=audio-store.d.ts.map