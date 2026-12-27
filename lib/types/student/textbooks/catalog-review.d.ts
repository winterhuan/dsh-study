import type { KnowledgeConcept, KnowledgeIndex } from '../knowledge/schema.ts';
import { type ReviewRequest } from './reviewer.ts';
type Check = (request: ReviewRequest, pageId: string) => Promise<void>;
/** Compare each proposed alias with its representative on its own source page.
 * A disputed group stays separate. Transport and budget failures must propagate. */
export declare function reviewMerges(subject: string, input: KnowledgeConcept[], texts: Map<string, string>, check: Check): Promise<{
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
    separate: Set<string>;
}>;
/** Unchanged fields on the same reviewed source retain their evidence. */
export declare function reviewSkill(c: KnowledgeConcept, concepts: KnowledgeConcept[], texts: Map<string, string>, prior: KnowledgeIndex | undefined, check: Check): Promise<void>;
export {};
//# sourceMappingURL=catalog-review.d.ts.map