import type { DatabaseSync } from 'node:sqlite';
import { type Capture } from '../mistakes/schema.ts';
import { type SchoolQuestion } from './school-schema.ts';
/** A v4 revocation could leave annotations without a retained mistake. Consume them on reactivation. */
export declare function revokedAnnotations(db: DatabaseSync, paper: string, id: string): {
    note: string;
    reference: string;
    errorTags: ("polyphone" | "sentence" | "pinyin" | "reading" | "recitation" | "vocabulary" | "listening" | "concept" | "spelling" | "grammar" | "comprehension" | "typo" | "word-usage" | "calculation" | "reading-condition" | "modeling" | "unit-format" | "geometry-visual" | "verification")[];
    links: {
        bookId: string;
        pageId: string;
        contentSha256: string;
        label: string;
        lessonId?: string | undefined;
        conceptId?: string | undefined;
        indexSha256?: string | undefined;
    }[];
} | undefined;
export declare function schoolDigest(questions: SchoolQuestion[]): string;
export declare function insertSchool(db: DatabaseSync, owner: string, batch: Capture, pages: string[], receipt: string, now: number): void;
export declare function readTranscript(db: DatabaseSync, revision: number): SchoolQuestion[];
interface PageRevision {
    paper: string;
    page: string;
    revision: number;
    operation: string;
    reviewed: boolean;
    at: number;
    reviewer: string;
    questions: SchoolQuestion[];
}
export declare function recordPage(db: DatabaseSync, input: PageRevision, current?: boolean): number;
export declare function ensureSchoolStorage(db: DatabaseSync, batch: (id: string) => Capture): void;
export {};
//# sourceMappingURL=school-rows.d.ts.map