import type { KnowledgeBook } from '../knowledge/schema.ts';
type Subject = 'english' | 'chinese' | 'math';
interface Source {
    bookId: string;
    lessonId: string;
    pageId: string;
    indexSha256?: string | undefined;
    contentSha256: string;
    sentence?: string | undefined;
    excerpt?: string | undefined;
}
/** Resolve a retained source against today's catalog. Older entries may omit the index digest. */
export declare function currentSource<T extends Source>(books: readonly KnowledgeBook[] | undefined, subject: Subject, source: T): {
    book: KnowledgeBook;
    lesson: {
        id: string;
        unit: string;
        title: string;
        pageIds: string[];
        supplemental: boolean;
    };
    page: import("../types.ts").KnowledgePage;
    source: T & {
        indexSha256: string;
    };
} | undefined;
/** Prefer a current excerpt in the selected lesson, keeping its own page attribution. */
export declare function lessonSource<T extends Source>(books: readonly KnowledgeBook[], subject: Subject, sources: readonly T[], selection: {
    bookId: string;
    lessonId: string;
    indexSha256?: string | undefined;
}): (T & {
    indexSha256: string;
}) | undefined;
export {};
//# sourceMappingURL=sources.d.ts.map