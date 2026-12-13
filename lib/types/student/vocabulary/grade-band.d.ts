/** Deterministic primary-English grade-band parser and adaptive defaults. */
import { type ChineseGradeBand } from '../chinese-wordbook/grade-band.ts';
import type { EnglishWordReviewMode } from './schema.ts';
import type { EnglishSheetStyle } from '../exams/schema.ts';
/** Primary school English curriculum grade band (grades 1–2, 3–4, 5–6, or unspecified). */
export type EnglishGradeBand = ChineseGradeBand;
/** Adaptive non-binding UI and pedagogy defaults keyed to the learner's current grade band. */
export interface EnglishGradeDefaults {
    band: EnglishGradeBand;
    grade: number | null;
    defaultSpaciousLayout: boolean;
    defaultWordReviewMode: EnglishWordReviewMode;
    defaultDictationStyle: EnglishSheetStyle;
    dictationRepeats: 1 | 2 | 3;
    dictationPauseSeconds: 5 | 8 | 10 | 15;
    dictationSlowSpeed: boolean;
    defaultRoleplayMode: 'script' | 'blind';
    defaultRecitationScope: 'sentence' | 'whole';
    defaultRecitationMask: 'full' | 'keywords' | 'clue' | 'blind';
    roleplayGuidance: string;
    writingStageLabel: string;
    writingGuidance: string;
    examGuidance: string;
}
/**
 * Resolve grade-adapted defaults for English reading, vocabulary review, dictation sheets, recitation, role-play, writing and exams.
 * Whenever the parent updates the learner's grade in the profile, these defaults automatically follow while always permitting manual override.
 */
export declare function englishGradeDefaults(gradeText?: string | null): EnglishGradeDefaults;
//# sourceMappingURL=grade-band.d.ts.map