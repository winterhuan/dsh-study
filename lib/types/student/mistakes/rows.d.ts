import type { DatabaseSync } from 'node:sqlite';
import { type Capture, type Mistake } from './schema.ts';
/** Project synchronized notebook entries from canonical questions and answers. */
export declare class MistakeRows {
    private readonly db;
    private readonly owner;
    constructor(db: DatabaseSync, owner: () => string);
    seedStandalone(value: Mistake, questionId?: string): void;
    private remove;
    save(key: string, value: Capture | Mistake | null, mode?: 'manual' | 'source' | 'migration', answerId?: string): void;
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
    private workbook;
}
//# sourceMappingURL=rows.d.ts.map