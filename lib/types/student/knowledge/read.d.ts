/** Read-only library projection over the same contained files as textbook imports. */
import type { StudyFiles } from '../files/read.ts';
import { type KnowledgeGeneration, type KnowledgeBook, type KnowledgeReply, type KnowledgeRequest, type KnowledgeLessonSelection } from './schema.ts';
/** Resolve an explicit lesson against a current reviewed index and confirmed pages.
 * @param books - Independently read catalog.
 * @param selection - Observed book, lesson and index fingerprint.
 * @param options - Allow a supplementary lesson for listening or vocabulary practice.
 * @returns Exact lesson sources; throws when the selection needs refreshing or proofreading.
 */
export declare function selectedKnowledgeLesson(books: KnowledgeBook[], selection: KnowledgeLessonSelection, options?: {
    allowSupplemental?: boolean;
}): {
    book: {
        format: 1;
        id: string;
        title: string;
        subject: "other" | "chinese" | "math" | "english";
        expectedPages: number | null;
        revision: number;
        enabled?: boolean | undefined;
        confirmedAt?: number | undefined;
        organization?: {
            key: string;
            state: "running" | "ready" | "needs-correction" | "failed";
            attempts: number;
            sessionId: string;
            message: string;
            retryAt?: number | undefined;
        } | undefined;
        grade?: number | undefined;
        semester?: string | undefined;
    };
    lesson: {
        id: string;
        unit: string;
        title: string;
        pageIds: string[];
        supplemental: boolean;
    };
    indexSha256: string;
    pages: {
        id: string;
        sha256: string;
        contentSha256: string;
        contentPath: string;
        position: number;
    }[];
    concepts: {
        id: string;
        name: string;
        definition: string;
        example: string;
        foundation: string;
        sources: {
            lessonId: string;
            pageId: string;
        }[];
        related: string[];
    }[];
};
/** Resolve the selected chapter or unit against the exact directory shown by the library. */
export declare function selectedGenerationScope(books: KnowledgeBook[], selection: Pick<KnowledgeGeneration, 'bookId' | 'target' | 'indexSha256' | 'pageIds'>, options?: {
    allowSupplemental?: boolean;
}): {
    book: KnowledgeBook;
    lessons: {
        id: string;
        unit: string;
        title: string;
        pageIds: string[];
        supplemental: boolean;
    }[];
};
/** Read navigation or one exact page revision without activating a tutor or changing records. */
export declare function readKnowledge(workspace: string, files: StudyFiles, request: KnowledgeRequest, signal: AbortSignal): Promise<KnowledgeReply>;
//# sourceMappingURL=read.d.ts.map