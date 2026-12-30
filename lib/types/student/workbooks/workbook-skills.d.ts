import type { ExamWorkbookMode } from '../exams/schema.ts';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { MistakeLink } from '../mistakes/schema.ts';
import type { WorkbookAttributionInput, WorkbookPage } from './schema.ts';
/** Restrict suggestions to the section. Explicit reviews may refer to other lessons. */
export declare function workbookChoices(book: KnowledgeBook, lessons?: string[]): {
    link: {
        bookId: string;
        pageId: string;
        contentSha256: string;
        label: string;
        lessonId?: string | undefined;
        conceptId?: string | undefined;
        indexSha256?: string | undefined;
    };
    name: string;
    conceptId: string;
    lessonId: string;
}[];
/** Predictions are review drafts, never a source of mastery. */
export declare function proposeAttributions(book: KnowledgeBook, page: WorkbookPage): WorkbookAttributionInput[];
export declare function bindingLinks(book: KnowledgeBook, page: WorkbookPage, lessons: MistakeLink[]): Map<number, {
    bookId: string;
    pageId: string;
    contentSha256: string;
    label: string;
    lessonId?: string | undefined;
    conceptId?: string | undefined;
    indexSha256?: string | undefined;
}[]>;
/** Snapshot all confirmed identities, including those without a textbook source. */
export declare function workbookExamSource(book: KnowledgeBook, page: WorkbookPage, index: number, mode: ExamWorkbookMode, printedPage?: string): {
    concepts: {
        bookId: string;
        pageId: string;
        contentSha256: string;
        indexSha256: string;
        lessonId: string;
        conceptId: string;
        conceptTitle: string;
    }[];
    workbookRef: {
        knowledgePointIds?: string[];
        printedPage?: string;
        photoId?: string;
        workbookId: string;
        pageId: string;
        pageNumber: number;
        questionIndex: number;
        mode: "written" | "oral" | "visual";
    };
};
//# sourceMappingURL=workbook-skills.d.ts.map