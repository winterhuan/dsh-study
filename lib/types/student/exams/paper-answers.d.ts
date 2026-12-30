import type { DatabaseSync } from 'node:sqlite';
import { type ExamAnswerInput, type ExamAttemptView, type ExamPhoto, type ReviewedAnswer } from './schema.ts';
export declare const activityTables = "\nCREATE TABLE IF NOT EXISTS paper_photos(\n  photo_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, page_number INTEGER NOT NULL,\n  sha256 TEXT NOT NULL, media_type TEXT NOT NULL, relative_path TEXT NOT NULL UNIQUE,\n  selected INTEGER NOT NULL CHECK(selected IN (0,1)), created_at INTEGER NOT NULL\n) STRICT;\nCREATE INDEX IF NOT EXISTS paper_photo_page ON paper_photos(attempt_id,page_number,created_at);\nCREATE TABLE IF NOT EXISTS paper_hints(\n  request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, question_id TEXT NOT NULL, created_at INTEGER NOT NULL\n) STRICT;\nCREATE INDEX IF NOT EXISTS paper_hint_slot ON paper_hints(attempt_id,question_id);\nCREATE TABLE IF NOT EXISTS paper_operations(\n  request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, created_at INTEGER NOT NULL,\n  attempt_id TEXT REFERENCES attempts, version_id TEXT, hint_slot TEXT,\n  CHECK((attempt_id IS NULL)<>(version_id IS NULL))\n) STRICT;\nCREATE TABLE IF NOT EXISTS paper_generations(\n  request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('running','complete','failed')),\n  version_id TEXT, created_at INTEGER NOT NULL\n) STRICT;\nCREATE TABLE IF NOT EXISTS paper_transcriptions(\n  request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, photo_hash TEXT NOT NULL,\n  state TEXT NOT NULL CHECK(state IN ('running','complete','unknown','superseded')), created_at INTEGER NOT NULL\n) STRICT;\nCREATE INDEX IF NOT EXISTS paper_transcription_state ON paper_transcriptions(attempt_id,state,photo_hash);\nCREATE TABLE IF NOT EXISTS paper_transcription_photos(\n  request_id TEXT NOT NULL REFERENCES paper_transcriptions, position INTEGER NOT NULL,\n  photo_id TEXT NOT NULL REFERENCES paper_photos, PRIMARY KEY(request_id,position)\n) STRICT;\nCREATE TABLE IF NOT EXISTS paper_results(\n  attempt_id TEXT PRIMARY KEY REFERENCES attempts, confirmed_at INTEGER NOT NULL, reviewer TEXT NOT NULL,\n  total_points REAL\n) STRICT;\nCREATE TABLE IF NOT EXISTS paper_answer_order(\n  answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE, input_position INTEGER, review_position INTEGER\n) STRICT;\nCREATE TABLE IF NOT EXISTS paper_grade_history(\n  id INTEGER PRIMARY KEY, answer_id TEXT NOT NULL REFERENCES answers,\n  request_id TEXT NOT NULL, correction_id TEXT, phase TEXT NOT NULL CHECK(phase IN ('transcribed','before','after','confirmed','reviewed')),\n  position INTEGER NOT NULL, at INTEGER NOT NULL, reviewer TEXT, response TEXT NOT NULL,\n  status TEXT NOT NULL, score REAL, reason TEXT NOT NULL, first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT,\n  UNIQUE(answer_id,request_id,phase)\n) STRICT;";
export declare function photoHash(photos: ExamPhoto[]): string;
export declare function reservePhotos(db: DatabaseSync, request: string, attempt: string, photos: ExamPhoto[], state: string, at: number): void;
export declare function evidenceColumns(e: ReviewedAnswer['responseEvidence']): (string | null)[];
export declare function evidenceFields(row: Record<string, unknown>): {
    responseEvidence?: never;
} | {
    responseEvidence: {
        marking?: {};
        firstResponseStatus: {};
        firstResponse: unknown;
        correctedResponse: unknown;
    };
};
export declare function rawResponse(response: string, evidence: ReviewedAnswer['responseEvidence']): string | null;
export declare function onlineInput(db: DatabaseSync, attempt: string, answer: ExamAnswerInput): void;
export declare function readInputs(db: DatabaseSync, attempt: string): ExamAnswerInput[];
export declare function readReview(db: DatabaseSync, attempt: string): ReviewedAnswer[];
export declare function writeReview(db: DatabaseSync, attempt: string, rows: ReviewedAnswer[], method: string): void;
export declare function archiveGrades(db: DatabaseSync, attempt: string, request: string, phase: 'before' | 'after' | 'transcribed' | 'confirmed' | 'reviewed', rows: ReviewedAnswer[], at: number, reviewer?: string, correction?: string): void;
export declare function recordResult(db: DatabaseSync, attempt: string, score: number, at: number, reviewer: string): void;
export declare function readResult(db: DatabaseSync, attempt: string): ExamAttemptView['result'];
//# sourceMappingURL=paper-answers.d.ts.map