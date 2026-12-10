/** Stable material/question identity prevents replay awards across sessions and source revisions. */
import type { LearningEvidence } from '../profile/schema.ts';
import type { RewardKind } from './schema.ts';
/** No source, question, answer or known timestamp means no reward identity. */
export declare function rewardQuestion(row: LearningEvidence): string | null;
/** A memory requires explicit concept identity, unchanged material and a distinct earlier independent answer. */
export declare function rewardKind(row: LearningEvidence, evidence: LearningEvidence[]): RewardKind;
//# sourceMappingURL=derive.d.ts.map