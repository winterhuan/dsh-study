import type { DatabaseSync } from 'node:sqlite';
import { type KnowledgeBook } from '../knowledge/schema.ts';
import { type MistakeLink } from '../mistakes/schema.ts';
import { type MistakeStore } from '../mistakes/store.ts';
import type { LearningEvidence } from '../profile/schema.ts';
import { type WorkbookPage, type WorkbookCommand, type WorkbookReply, type Workbook } from './schema.ts';
import { WorkbookIntakeStore } from './intake-store.ts';
import type { KnowledgePointCatalog } from '../knowledge/catalog.ts';
import { WorkbookRows } from './rows.ts';
type WorkbookMistakes = Pick<MistakeStore, 'workspace' | 'retainPhoto' | 'questionsWithRevision' | 'writeSourceInTransaction'>;
/** One store per workspace. Owner keys include both learner and term. */
export declare class WorkbookStore {
    private db;
    private mistakes;
    private points;
    private rows;
    readonly intake: WorkbookIntakeStore;
    constructor(db: DatabaseSync, mistakes: WorkbookMistakes, points: KnowledgePointCatalog, rows: WorkbookRows);
    /** Upgrade attempts before attaching dependent mistake records. */
    static openRows(db: DatabaseSync, points: KnowledgePointCatalog): WorkbookRows;
    private book;
    /** Read-only snapshot of owned workbooks and pages. */
    snapshot(owner: string): {
        books: Workbook[];
        pages: WorkbookPage[];
    };
    /** Resolve a source position to its stable question before combining review sources. */
    questionIds(owner: string): Map<string, string>;
    /** Resolve a page only through its owning collection. */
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
    };
    /** Verify retained originals before display, recognition or mistake publication. */
    image(page: WorkbookPage, id: string): Promise<{
        bytes: Buffer<ArrayBufferLike>;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
    }>;
    /** Only human-confirmed responses contribute evidence. Unknown dates remain unknown. */
    evidence(owner: string): LearningEvidence[];
    private save;
    private editablePage;
    private saveLinks;
    /** Runs inside the same publication transaction as the textbook and mistake index. */
    migrateCatalog(book: KnowledgeBook, prior: KnowledgeBook, migrate: (link: MistakeLink) => MistakeLink, stable?: boolean): void;
    reconcile(w: Workbook, book: KnowledgeBook): {
        reconciled: {
            sources: number;
            pages: number;
            unresolved: number;
        };
    };
    /** Recheck one unreviewed transcription without replacing its source-bound image. */
    repair(owner: string, id: string, revision: number, patch: Pick<WorkbookPage, 'questions' | 'title' | 'lessons' | 'indexHash'>): {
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
    };
    /** Late model output must still name the exact unedited source revision. */
    candidate(owner: string, id: string, revision: number, patch: Pick<WorkbookPage, 'questions' | 'title' | 'lessons' | 'indexHash'>): {
        page: {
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
        };
    };
    /** Organization changes navigation only; existing questions and attempts remain untouched. */
    organize(owner: string, id: string, revision: number, lessons: string[], indexHash: string, title: string): WorkbookPage;
    /** Only reviewed, untouched, entirely blank drafts may be released automatically. */
    release(owner: string, id: string, revision: number, book: KnowledgeBook): WorkbookPage;
    /** Serialize through StudentRecords.run. Recognition runs outside the workspace queue. */
    command(owner: string, session: string, input: WorkbookCommand, books: KnowledgeBook[]): Promise<WorkbookReply>;
    private publish;
    private writeMistakes;
}
export {};
//# sourceMappingURL=store.d.ts.map