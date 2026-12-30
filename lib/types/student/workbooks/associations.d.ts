import type { KnowledgeBook, KnowledgeIndex } from '../knowledge/schema.ts';
import { type MistakeLink } from '../mistakes/schema.ts';
import type { MistakeStore } from '../mistakes/store.ts';
import type { Workbook, WorkbookPage } from './schema.ts';
type Result = WorkbookPage['results'][number];
type Publication = {
    stable?: boolean;
    before: KnowledgeIndex;
    prior: KnowledgeBook;
    migrate(link: MistakeLink): MistakeLink;
};
export declare function workbookSource(page: WorkbookPage, r: Result, subject: Workbook['subject']): {
    points?: {
        id: string;
        subject: "chinese" | "math" | "english";
        name: string;
    }[];
    noMatch?: true;
    workbookId: string;
    pageId: string;
    sourceId: string;
    round: number;
    index: number;
};
/** Translate the entire scope or leave the page stale. A legacy chapter digest commits to its page set. */
export declare function translatePage(page: WorkbookPage, book: KnowledgeBook, publication?: Publication, shared?: Map<string, MistakeLink[]>): WorkbookPage | undefined;
export declare function projectResults(book: KnowledgeBook, page: WorkbookPage, links: MistakeLink[]): {
    results: {
        links: {
            bookId: string;
            pageId: string;
            contentSha256: string;
            label: string;
            lessonId?: string | undefined;
            conceptId?: string | undefined;
            indexSha256?: string | undefined;
        }[];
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
        sourceId: string;
        online: boolean;
    }[];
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
/** The source is fixed by the unique answer. A reconciliation only refreshes its reviewed links. */
export declare function syncWorkbookMistakes(store: Pick<MistakeStore, 'questionsWithRevision' | 'writeSourceInTransaction'>, pairs: {
    before: WorkbookPage;
    after: WorkbookPage;
}[], subject: Workbook['subject']): void;
export {};
//# sourceMappingURL=associations.d.ts.map