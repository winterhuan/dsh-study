import type { StudyFiles } from '../files/read.ts';
import { type Textbook, type TextbookPage, type TextbookModel, type TextbookUpload, type TextbookCommand, type TextbookReply, type TextbookProcessing } from './schema.ts';
import { type OrganizationInput, type OrganizationPlan } from './organization.ts';
/** A workspace-bound store. Metadata writes use the existing DSH filesystem CAS. */
export declare class TextbookStore {
    readonly workspace: string;
    private readonly files;
    private readonly defaultSignal?;
    private replacing;
    constructor(workspace: string, files: StudyFiles, defaultSignal?: AbortSignal | undefined);
    private opSignal;
    /** Read contained processing metadata together with its CAS observation. */
    record<T>(path: string, parse: (input: unknown) => T): Promise<{
        observed: import("../files/read.ts").FileObservation | undefined;
        value: T | undefined;
    }>;
    /** Publish processing metadata against the exact observed file; stale writers must reread. */
    saveRecord(path: string, value: unknown, observed: Awaited<ReturnType<StudyFiles['stat']>>): Promise<void>;
    /** Current processing task, including failures retained across restarts. */
    processing(bookId: string): Promise<TextbookProcessing | undefined>;
    /** A replaced task cannot publish progress or overwrite its successor. */
    saveProcessing(job: TextbookProcessing): Promise<void>;
    private load;
    private write;
    private updateBook;
    /** Read a book without modifying its metadata. */
    book(id: string): Promise<Textbook>;
    /** Validate page-owned material and recover an interrupted Markdown publish when requested. */
    private validatePage;
    /** Read a page, verifying its stored ownership matches the requested path. */
    page(bookId: string, pageId: string): Promise<TextbookPage>;
    /** List committed books; temporary/orphaned files are not records. */
    books(): Promise<Textbook[]>;
    /** List committed pages in capture order; unnumbered pages have their own positions. */
    pages(bookId: string): Promise<TextbookPage[]>;
    /** Resolve only generated textbook paths; reject symlinks before opening binary files. */
    private binaryPath;
    /** Publish immutable bytes before updating the metadata pointer; failed writes leave no accepted page. */
    private put;
    /** Read a bounded original/asset/revision selected from a validated page record. */
    bytes(path: string): Promise<Buffer>;
    /** Update one record with a caller-observed revision and filesystem version. */
    savePage(page: TextbookPage, expected: number): Promise<TextbookPage>;
    /** Persist bounded organization retries without changing page data. */
    saveOrganization(book: Textbook, organization: NonNullable<Textbook['organization']>): Promise<{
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
    }>;
    /** Commit the whole selection atomically; concurrent uploads or edits invalidate the plan. */
    organize(input: OrganizationInput, value: OrganizationPlan): Promise<void>;
    /** Receive original bytes idempotently; decoding precedes durable acceptance. */
    upload(request: TextbookUpload, bytes: Buffer, model?: TextbookModel): Promise<TextbookPage>;
    /** Save cropped illustrations and a Markdown revision without replacing an existing human edit. */
    parsed(page: TextbookPage, markdown: string, issues: string[], crops: {
        left: number;
        top: number;
        width: number;
        height: number;
    }[]): Promise<TextbookPage>;
    private validateMarkdown;
    /** Apply a bounded user command; provider failures do not block photo admission. */
    command(command: TextbookCommand, model: TextbookModel): Promise<TextbookReply>;
    private replacePage;
    private syncDirectory;
    private recover;
}
//# sourceMappingURL=store.d.ts.map