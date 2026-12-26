/** Choose one current lesson per subject without assigning work from a catalog alone. */
import type { LearningProfileView, LearningTopic } from './schema.ts';
/** A suggested lesson retains its reason so the learner can check why it appeared. */
export declare function todayLessons({ profile, topics }: Pick<LearningProfileView, 'profile' | 'topics'>, resumes?: {
    bookId: string;
    lessonId: string;
    indexSha256?: string | undefined;
}[]): {
    plan: {
        lesson: LearningTopic;
        reason: "assigned" | "school" | "next";
    }[];
    workbooks: LearningTopic[];
};
//# sourceMappingURL=today.d.ts.map