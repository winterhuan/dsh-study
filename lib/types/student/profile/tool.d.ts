import type { Context } from '@deepseek-ai/cordis';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { StudentRecordStore } from '../records/store.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
/** Allowed concepts and per-item targets resolved from a bound tutoring material. */
export interface FeedbackScope {
    concepts: Array<{
        id: string;
        name: string;
    }>;
    targets: Array<{
        id: string;
        label: string;
    }>;
    submittedTargetId: string | null;
}
/** Resolve allowed concept and target identities for an attempt so both inline admission and tool validation share one contract.
 * @param store - Workspace SQLite records store.
 * @param ownerKey - Serialized learner/term owner key.
 * @param selection - Bound tutoring selection.
 * @param books - Current knowledge catalog.
 * @param attemptTargetId - Optional targetId supplied by the learner submission.
 * @returns Validated concept list, target list and matched submittedTargetId.
 */
export declare function resolveFeedbackScope(store: StudentRecordStore, ownerKey: string, selection: TutoringSelection, books: KnowledgeBook[], attemptTargetId?: string): FeedbackScope;
/** Register the formative feedback tool for tutor assessments bound to native learner attempts.
 * @param ctx - Preset-scoped host services.
 */
export declare function registerLearningFeedback(ctx: Context): void;
//# sourceMappingURL=tool.d.ts.map