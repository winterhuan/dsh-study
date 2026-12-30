/** Relational audio and transcript storage with idempotent migration from JSON bodies. */
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { type LessonAudio } from './audio-schema.ts';
import { type AudioTranscript } from './transcript.ts';
type Row = Record<string, SQLOutputValue>;
/** Stable file identity follows the existing protected-file convention. */
export declare const fileKey: (path: string) => string;
export declare const audioTables = "\nCREATE TABLE IF NOT EXISTS textbook_audio(\n  audio_id TEXT PRIMARY KEY,\n  lesson_id TEXT NOT NULL,\n  file_id TEXT NOT NULL REFERENCES files(file_id),\n  title TEXT NOT NULL,\n  description TEXT NOT NULL,\n  filename TEXT NOT NULL,\n  duration_seconds REAL NOT NULL,\n  created_at INTEGER NOT NULL,\n  retired_at INTEGER,\n  book_id TEXT GENERATED ALWAYS AS (substr(lesson_id, 1, instr(lesson_id, ':') - 1)) VIRTUAL\n) STRICT;\nCREATE INDEX IF NOT EXISTS textbook_audio_book ON textbook_audio(book_id);\nCREATE TABLE IF NOT EXISTS audio_pages(\n  audio_id TEXT NOT NULL REFERENCES textbook_audio(audio_id),\n  position INTEGER NOT NULL,\n  page_id TEXT NOT NULL,\n  PRIMARY KEY(audio_id, position)\n) STRICT;\nCREATE TABLE IF NOT EXISTS learning_transcripts(\n  audio_id TEXT NOT NULL,\n  revision INTEGER NOT NULL CHECK(revision > 0),\n  source_sha256 TEXT NOT NULL,\n  state TEXT NOT NULL CHECK(state IN ('draft', 'reviewed', 'stale')),\n  reviewed_at INTEGER,\n  duration_seconds REAL NOT NULL,\n  PRIMARY KEY(audio_id, revision)\n) STRICT;\nCREATE TABLE IF NOT EXISTS transcript_segments(\n  audio_id TEXT NOT NULL,\n  revision INTEGER NOT NULL,\n  segment_id TEXT NOT NULL,\n  position INTEGER NOT NULL,\n  start_seconds REAL NOT NULL,\n  end_seconds REAL NOT NULL,\n  text TEXT NOT NULL,\n  note TEXT,\n  words_declared INTEGER NOT NULL DEFAULT 0 CHECK(words_declared IN (0, 1)),\n  PRIMARY KEY(audio_id, revision, segment_id),\n  UNIQUE(audio_id, revision, position),\n  FOREIGN KEY(audio_id, revision) REFERENCES learning_transcripts(audio_id, revision) ON DELETE CASCADE\n) STRICT;\nCREATE TABLE IF NOT EXISTS transcript_words(\n  audio_id TEXT NOT NULL,\n  revision INTEGER NOT NULL,\n  segment_id TEXT NOT NULL,\n  position INTEGER NOT NULL,\n  start_seconds REAL NOT NULL,\n  end_seconds REAL NOT NULL,\n  text TEXT NOT NULL,\n  PRIMARY KEY(audio_id, revision, segment_id, position),\n  FOREIGN KEY(audio_id, revision, segment_id) REFERENCES transcript_segments(audio_id, revision, segment_id) ON DELETE CASCADE\n) STRICT;\nCREATE TABLE IF NOT EXISTS learning_receipts(\n  id TEXT PRIMARY KEY,\n  hash TEXT NOT NULL,\n  result TEXT NOT NULL\n) STRICT;";
/** Shared projection used by library listings and course audio references. */
export declare const audioColumns = "a.audio_id,a.lesson_id,a.title,a.description,a.filename,a.duration_seconds,a.created_at,\n  f.relative_path,f.sha256,f.byte_length,f.media_type";
export declare function lessonAudioFromRow(db: DatabaseSync, row: Row): LessonAudio;
export declare function lessonAudioById(db: DatabaseSync, audioId: string): LessonAudio | undefined;
/** Register a retained file row from metadata alone, used when migrating originals without workspace access. */
export declare function registerFileMetadata(db: DatabaseSync, file: {
    path: string;
    sha256: string;
    byteLength: number;
    mediaType: string;
    createdAt: number;
}): string;
export declare function saveTranscriptRows(db: DatabaseSync, value: AudioTranscript): void;
export declare function readTranscriptRows(db: DatabaseSync, audioId: string, revision: number): AudioTranscript | undefined;
export declare function latestTranscriptRevision(db: DatabaseSync, audioId: string): number | undefined;
/** Create the relational audio tables and migrate legacy JSON bodies in place. */
export declare function ensureAudioTables(db: DatabaseSync): void;
export {};
//# sourceMappingURL=audio-tables.d.ts.map