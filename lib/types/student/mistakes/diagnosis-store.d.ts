import type { DatabaseSync } from 'node:sqlite';
import { type StoredMistakeDiagnosisJob } from './diagnosis.ts';
export declare function ensureDiagnosis(db: DatabaseSync, currentOwner: string): void;
export declare function saveDiagnosis(db: DatabaseSync, owner: string, value: StoredMistakeDiagnosisJob, updatedAt?: number): void;
export declare function readDiagnosis(db: DatabaseSync, owner: string): {
    snapshot: {
        id: string;
        status: "running" | "failed" | "completed" | "interrupted" | "stopping" | "stopped";
        items: {
            mistakeId: string;
            revision: number;
            links: {
                bookId: string;
                pageId: string;
                contentSha256: string;
                label: string;
                lessonId?: string | undefined;
                conceptId?: string | undefined;
                indexSha256?: string | undefined;
            }[];
            errorTags: ("polyphone" | "sentence" | "pinyin" | "reading" | "recitation" | "vocabulary" | "listening" | "concept" | "spelling" | "grammar" | "comprehension" | "typo" | "word-usage" | "calculation" | "reading-condition" | "modeling" | "unit-format" | "geometry-visual" | "verification")[];
            diagnosis: string;
        }[];
        completedChunks: number;
        totalChunks: number;
        failedChunks: number;
        misses?: {
            mistakeId: string;
            revision: number;
            reason: "extension" | "omitted" | "noCatalog" | "noCandidate" | "invalidConcept" | "insufficient";
            skill?: string | undefined;
        }[] | undefined;
        error?: string | undefined;
    };
    mistakeIds: string[];
    chunks: {
        subject: "chinese" | "math" | "english";
        group: {
            id: string;
            revision: number;
            subject: "chinese" | "math" | "english";
            number: string;
            stem: string;
            actualWrongAnswer?: string | undefined;
        }[];
    }[];
    nextChunk: number;
} | undefined;
//# sourceMappingURL=diagnosis-store.d.ts.map