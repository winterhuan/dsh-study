/** Recompute descriptive states from evidence, never from opened materials or prose praise. */
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { LearningEvidence, LearningStatus, LearningTopic } from './schema.ts';
/** Recent independent performance must span distinct questions and at least a day. */
export declare function learningStatus(rows: LearningEvidence[], now: number): LearningStatus;
/** Group only explicit concept assignments; lesson-level evidence stays at lesson level. */
export declare function learningTopics(books: KnowledgeBook[], evidence: LearningEvidence[], now: number): LearningTopic[];
/** Recommend one actionable topic; progress alone does not require immediate repetition. */
export declare function recommendedTopic(topics: LearningTopic[]): LearningTopic | undefined;
/** Match evidence to the same exact revision represented by a topic. */
export declare function evidenceForTopic(topic: LearningTopic, evidence: LearningEvidence[]): LearningEvidence[];
//# sourceMappingURL=derive.d.ts.map