/** Recompute descriptive states from evidence, never from opened materials or prose praise. */
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { Mistake } from '../mistakes/schema.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { LearningActivityKind, LearningEvidence, LearningStatus, LearningTopic, PersonalProfile } from './schema.ts';
/** Activities with a separate history when no explicit concept was assessed. */
export declare const ACTIVITY_KINDS: Readonly<Partial<Record<TutoringSelection['kind'], LearningActivityKind>>>;
/** Revision-specific identity shared by progress, activities and linked resources. */
export declare const lessonTopicKey: (book: string, revision: string, lesson: string, concept?: string) => string;
/** Recent independent performance must span distinct questions and at least a day. */
export declare function learningStatus(rows: LearningEvidence[], now: number): LearningStatus;
/** Resolve the deterministic topic identity for one evidence row. */
export declare function topicIdForEvidence(row: LearningEvidence): string;
/** Group only explicit concept assignments; specialized activities stay separate from generic lesson Q&A. */
export declare function learningTopics(books: KnowledgeBook[], evidence: LearningEvidence[], now: number): LearningTopic[];
/** Recommend one actionable topic; ties within a priority tier prefer school-progress/goal matches. */
export declare function recommendedTopic(topics: LearningTopic[], profileFields?: Pick<PersonalProfile['fields'], 'progress' | 'goal'>): LearningTopic | undefined;
/** Suggest one unpracticed current lesson matching the learner's stated school progress or goal. */
export declare function progressSuggestedTopic(topics: LearningTopic[], profileFields?: Pick<PersonalProfile['fields'], 'progress' | 'goal'>): LearningTopic | undefined;
/** Match evidence to the same exact revision and activity stream represented by a topic. */
export declare function evidenceForTopic(topic: LearningTopic, evidence: LearningEvidence[]): LearningEvidence[];
/** Derive deterministic consolidation states for confirmed mistakes from authorized single and attributed grouped attempts. */
export declare function mistakeConsolidationStates(mistakes: Array<{
    question: Mistake;
    revision: number;
    equivalentRevisions?: number[];
}>, evidence: LearningEvidence[], now: number): Record<string, LearningStatus>;
//# sourceMappingURL=derive.d.ts.map