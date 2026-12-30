import type { AttachmentStore, AttachmentAdmissionPart } from '@deepseek-ai/dsh-attachment';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { NotebookPersistedSource } from '../notebook-core.ts';
import type { StudentRecordStore } from '../records/store.ts';
import { type RecitationSegment } from './recitation.ts';
import type { TutoringSelection } from './schema.ts';
/** Shared verified textbook/notebook entry resolver for vocabulary, Chinese wordbook, and math notebook selections. */
export declare function resolveNotebookEntries<Entry extends {
    id: string;
    sources: readonly NotebookPersistedSource[];
}>(books: KnowledgeBook[], selection: {
    bookId: string;
    lessonId: string;
    indexSha256: string;
    entryIds: readonly string[];
}, spec: {
    subject: 'english' | 'chinese' | 'math';
    requireSubjectMessage?: string;
    staleMessage: string;
    mismatchMessage: string;
    loadByIds: (ids: readonly string[]) => Entry[];
    makeError?: (message: string) => Error;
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
    entries: Entry[];
};
/** Load and digest-verify confirmed Chinese/English textbook lesson pages for deterministic recitation practice. */
export declare function loadRecitationLessonPayload(exec: Pick<ToolExecution, 'agent' | 'signal'>, store: StudentRecordStore, selection: {
    bookId: string;
    lessonId: string;
    indexSha256: string;
    resumeContentSha256?: string | undefined;
}, books: KnowledgeBook[], makeError?: (message: string) => Error): Promise<{
    bookId: string;
    lessonId: string;
    indexSha256: string;
    contentSha256: string;
    title: string;
    lessonTitle: string;
    subject: 'chinese' | 'english';
    segments: RecitationSegment[];
}>;
/** Read the selected revision and supply its source as one native tutoring prompt. */
export declare function tutoringMaterial(exec: Pick<ToolExecution, 'agent' | 'signal'>, store: StudentRecordStore, attachments: AttachmentStore, selection: TutoringSelection, books: KnowledgeBook[], includeBackground?: boolean, includeImages?: boolean): Promise<AttachmentAdmissionPart[]>;
//# sourceMappingURL=material.d.ts.map