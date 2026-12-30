/** Decode v2 documents and v3/v4 rows before retiring their source tables in the upgrade transaction. */
import type { DatabaseSync } from 'node:sqlite';
import { type MistakeLink } from './schema.ts';
import type { MistakeRows } from './rows.ts';
import type { WorkbookStore } from '../workbooks/store.ts';
export declare class PreviousMistakes {
    private readonly db;
    constructor(db: DatabaseSync);
    read(key: string): {
        id: string;
        batchId: string;
        number: string;
        stem: string;
        answer: string;
        reference: string;
        note: string;
        judgment: "unknown" | "wrong" | "partial";
        grading: "parent" | "teacher" | "self";
        confirmed: boolean;
        errorTags: ("polyphone" | "sentence" | "pinyin" | "reading" | "recitation" | "vocabulary" | "listening" | "concept" | "spelling" | "grammar" | "comprehension" | "typo" | "word-usage" | "calculation" | "reading-condition" | "modeling" | "unit-format" | "geometry-visual" | "verification")[];
        regions: {
            pageId: string;
            x: number;
            y: number;
            width: number;
            height: number;
        }[];
        links: {
            bookId: string;
            pageId: string;
            contentSha256: string;
            label: string;
            lessonId?: string | undefined;
            conceptId?: string | undefined;
            indexSha256?: string | undefined;
        }[];
        schoolSource?: {
            paperId: string;
            questionId: string;
            pageId: string;
        } | undefined;
        workbookSource?: {
            workbookId: string;
            pageId: string;
            sourceId: string;
            round: number;
            index: number;
            points?: {
                id: string;
                subject: "chinese" | "math" | "english";
                name: string;
            }[] | undefined;
            noMatch?: true | undefined;
        } | undefined;
        parts?: {
            prompt: string;
            answer: string;
            reference: string;
            judgment: "unknown" | "blank" | "correct" | "wrong" | "partial";
            responseEvidence?: {
                firstResponseStatus: "visible" | "not-recorded" | "unclear";
                firstResponse: string | null;
                correctedResponse: string | null;
                marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
            } | undefined;
        }[] | undefined;
        responseEvidence?: {
            firstResponseStatus: "visible" | "not-recorded" | "unclear";
            firstResponse: string | null;
            correctedResponse: string | null;
            marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
        } | undefined;
        errorReason?: string | undefined;
        examSource?: {
            paperId: string;
            versionId: string;
            attemptId: string;
            questionId: string;
            photos: string[];
        } | undefined;
    } | {
        id: string;
        title: string;
        subject: "other" | "chinese" | "math" | "english";
        date: string;
        closed: boolean;
        pages: {
            id: string;
            sha256: string;
            mediaType: "image/jpeg" | "image/png" | "image/webp";
            width: number;
            height: number;
            state: "running" | "ready" | "failed" | "received";
            error: string;
            requestId: string;
            sessionId?: string | undefined;
            startedAt?: number | undefined;
            model?: {
                provider: string;
                model: string;
            } | undefined;
        }[];
        schoolPaper?: true | undefined;
    };
    private attempt;
}
/** Hold projections only in process memory until all source answers have been migrated. */
export declare function stageMistakes(db: DatabaseSync): {
    prepare(data: MistakeRows, owner: string, store: WorkbookStore): void;
    translate(migrate: (link: MistakeLink) => MistakeLink): void;
    finish(data: MistakeRows, owner: string): void;
} | undefined;
//# sourceMappingURL=legacy.d.ts.map