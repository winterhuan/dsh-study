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
/** Group practice only identifies a mistake when the answer targets a member of that group. */
export declare function attributedMistake(row: LearningEvidence): {
    mistakeId: string;
    revision: number;
    priorAttempt?: {
        answer: string;
        usedHint?: boolean | undefined;
        note?: string | undefined;
    } | undefined;
} | {
    mistakeId: string;
    revision: number;
    mode: "redo" | "variant";
} | undefined;
/** Resolve the deterministic topic identity for one evidence row. */
export declare function topicIdForEvidence(row: LearningEvidence): string;
/** A submission counts once in each linked topic and once in the activity history. */
export declare function learningTopics(books: KnowledgeBook[], evidence: LearningEvidence[], now: number, sources?: Map<string, {
    id: string;
    subject: "chinese" | "math" | "english";
    name: string;
}>): LearningTopic[];
/** Recommend one actionable topic; ties within a priority tier prefer school-progress/goal matches. */
export declare function recommendedTopic(topics: LearningTopic[], profileFields?: Pick<PersonalProfile['fields'], 'progress' | 'goal'>): LearningTopic | undefined;
/** Suggest one unpracticed current lesson matching the learner's stated school progress or goal. */
export declare function progressSuggestedTopic(topics: LearningTopic[], profileFields?: Pick<PersonalProfile['fields'], 'progress' | 'goal'>): LearningTopic | undefined;
/** Match evidence by stable skill ID or by the exact source revision and activity stream. */
export declare function evidenceForTopic(topic: LearningTopic, evidence: LearningEvidence[]): LearningEvidence[];
/** Derive deterministic consolidation states for confirmed mistakes from authorized single and attributed grouped attempts. */
export declare function mistakeConsolidationStates(mistakes: Array<{
    question: Mistake;
    revision: number;
    equivalentRevisions?: number[];
}>, evidence: LearningEvidence[], now: number): Record<string, LearningStatus>;
//# sourceMappingURL=derive.d.ts.map