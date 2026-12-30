import type { DatabaseSync } from 'node:sqlite';
import { type Activity } from './answers.ts';
import { type Workbook, type WorkbookPage, type SectionItem } from './schema.ts';
type MigratePage = (owner: string, book: Workbook, value: unknown) => WorkbookPage;
export declare function workbookTransaction<T>(db: DatabaseSync, action: () => T): T;
/** Transactional scan projection over shared questions, sections and activity records. */
export declare class WorkbookRows {
    private readonly db;
    constructor(db: DatabaseSync, migrate: MigratePage);
    book(owner: string, id: string): {
        id: string;
        title: string;
        bookId: string;
        subject: "chinese" | "math" | "english";
        archived: boolean;
    } | undefined;
    books(owner: string): {
        id: string;
        title: string;
        bookId: string;
        subject: "chinese" | "math" | "english";
        archived: boolean;
    }[];
    insert(owner: string, book: Workbook): void;
    save(page: WorkbookPage, revision?: number, activity?: Activity): boolean;
    private slots;
    sectionItems(owner: string, workbookId: string, sectionId: string): SectionItem[];
    page(owner: string, id: string): {
        attributions: ({
            index: number;
            status: "pending";
        } | {
            index: number;
            status: "no-match";
            reviewedAt: number;
        } | {
            index: number;
            status: "linked";
            reviewedAt: number;
            targets: {
                knowledgePointId: string;
                name: string;
                lessonId?: string | undefined;
                conceptId?: string | undefined;
            }[];
        })[];
        id: string;
        workbookId: string;
        number: number;
        revision: number;
        photos: {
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
        sourceId: string;
        lessons: string[];
        indexHash: string;
        title: string;
        state: "ready" | "review" | "edit" | "complete" | "draft" | "photo";
        questions: {
            number: string;
            prompt: string;
            reference: string;
            response: string;
            teacher: "none" | "unclear" | "correct" | "wrong";
            status: "blank" | "pending" | "unclear" | "correct" | "wrong" | "partial";
            skillHint?: string | undefined;
            responseEvidence?: {
                firstResponseStatus: "visible" | "not-recorded" | "unclear";
                firstResponse: string | null;
                correctedResponse: string | null;
                marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
            } | undefined;
        }[];
        results: {
            index: number;
            round: number;
            question: {
                number: string;
                prompt: string;
                reference: string;
                response: string;
                teacher: "none" | "unclear" | "correct" | "wrong";
                status: "blank" | "pending" | "unclear" | "correct" | "wrong" | "partial";
                skillHint?: string | undefined;
                responseEvidence?: {
                    firstResponseStatus: "visible" | "not-recorded" | "unclear";
                    firstResponse: string | null;
                    correctedResponse: string | null;
                    marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
                } | undefined;
            };
            at: number | null;
            sessionId: string;
            links: {
                bookId: string;
                pageId: string;
                contentSha256: string;
                label: string;
                lessonId?: string | undefined;
                conceptId?: string | undefined;
                indexSha256?: string | undefined;
            }[];
            sourceId: string;
            online: boolean;
        }[];
        round: number;
        date: string;
        submitted: number | null;
        archived: boolean;
        materialPageIds?: string[][] | undefined;
        questionRounds?: number[] | undefined;
        assignments?: ({
            kind: "lessons";
            lessons: string[];
        } | {
            kind: "unit";
            unitId: number;
        } | {
            kind: "whole";
            title: string;
        } | {
            kind: "pending";
        } | null)[] | undefined;
        questionLessons?: string[][] | undefined;
        answerKey?: string | undefined;
    } | undefined;
    pages(owner?: string, workbookId?: string): {
        attributions: ({
            index: number;
            status: "pending";
        } | {
            index: number;
            status: "no-match";
            reviewedAt: number;
        } | {
            index: number;
            status: "linked";
            reviewedAt: number;
            targets: {
                knowledgePointId: string;
                name: string;
                lessonId?: string | undefined;
                conceptId?: string | undefined;
            }[];
        })[];
        id: string;
        workbookId: string;
        number: number;
        revision: number;
        photos: {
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
        sourceId: string;
        lessons: string[];
        indexHash: string;
        title: string;
        state: "ready" | "review" | "edit" | "complete" | "draft" | "photo";
        questions: {
            number: string;
            prompt: string;
            reference: string;
            response: string;
            teacher: "none" | "unclear" | "correct" | "wrong";
            status: "blank" | "pending" | "unclear" | "correct" | "wrong" | "partial";
            skillHint?: string | undefined;
            responseEvidence?: {
                firstResponseStatus: "visible" | "not-recorded" | "unclear";
                firstResponse: string | null;
                correctedResponse: string | null;
                marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
            } | undefined;
        }[];
        results: {
            index: number;
            round: number;
            question: {
                number: string;
                prompt: string;
                reference: string;
                response: string;
                teacher: "none" | "unclear" | "correct" | "wrong";
                status: "blank" | "pending" | "unclear" | "correct" | "wrong" | "partial";
                skillHint?: string | undefined;
                responseEvidence?: {
                    firstResponseStatus: "visible" | "not-recorded" | "unclear";
                    firstResponse: string | null;
                    correctedResponse: string | null;
                    marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
                } | undefined;
            };
            at: number | null;
            sessionId: string;
            links: {
                bookId: string;
                pageId: string;
                contentSha256: string;
                label: string;
                lessonId?: string | undefined;
                conceptId?: string | undefined;
                indexSha256?: string | undefined;
            }[];
            sourceId: string;
            online: boolean;
        }[];
        round: number;
        date: string;
        submitted: number | null;
        archived: boolean;
        materialPageIds?: string[][] | undefined;
        questionRounds?: number[] | undefined;
        assignments?: ({
            kind: "lessons";
            lessons: string[];
        } | {
            kind: "unit";
            unitId: number;
        } | {
            kind: "whole";
            title: string;
        } | {
            kind: "pending";
        } | null)[] | undefined;
        questionLessons?: string[][] | undefined;
        answerKey?: string | undefined;
    }[];
    private project;
}
export {};
//# sourceMappingURL=rows.d.ts.map