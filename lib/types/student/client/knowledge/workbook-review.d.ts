import type { KnowledgeBook } from '../../knowledge/schema.ts';
import type { WorkbookAttributionInput, WorkbookPage } from '../../workbooks/schema.ts';
type Props = {
    book: KnowledgeBook;
    page: WorkbookPage;
    zh: boolean;
    save(lessons: string[], attributions: WorkbookAttributionInput[]): void;
};
/** Saving a review never accepts untouched suggestions or resubmits answers. */
export declare function KnowledgePointReview({ book, page, zh, save }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=workbook-review.d.ts.map