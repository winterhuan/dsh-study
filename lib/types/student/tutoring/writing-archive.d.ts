/** Read-only Chinese writing growth portfolio derived deterministically from authorized native submissions. */
import type { LearningEvidence } from '../profile/schema.ts';
import type { StudentSessionId } from '../types.ts';
/** One lesson's writing growth record showing first draft vs latest revised draft without grading. */
export interface WritingPortfolioEntry {
    id: string;
    title: string;
    bookId: string;
    lessonId: string;
    firstDraft: string;
    latestDraft: string;
    draftCount: number;
    firstAt: number | null;
    latestAt: number | null;
    sessionId: StudentSessionId;
}
/**
 * Group authorized `kind === 'writing'` submissions by lesson to surface draft-to-revision growth.
 * Strictly read-only, never assigns essay scores or mastery percentages.
 */
export declare function deriveWritingPortfolio(evidence: readonly LearningEvidence[], chineseBookIds?: ReadonlySet<string>): WritingPortfolioEntry[];
//# sourceMappingURL=writing-archive.d.ts.map