/** Deterministic primary-Chinese grade-band parser and adaptive defaults. */
import type { ChineseWordReviewMode } from './schema.ts';
import type { ChineseSheetStyle } from '../exams/schema.ts';
/** Primary school Chinese curriculum grade band (grades 1–2, 3–4, 5–6, or unspecified). */
export type ChineseGradeBand = 'lower' | 'middle' | 'upper' | 'unknown';
/** Parsed grade number and curriculum band derived from learner profile settings. */
export interface ParsedChineseGrade {
    grade: number | null;
    band: ChineseGradeBand;
}
/** Adaptive non-binding UI and pedagogy defaults keyed to the learner's current grade band. */
export interface ChineseGradeDefaults {
    band: ChineseGradeBand;
    grade: number | null;
    defaultSpaciousLayout: boolean;
    defaultShowRubyPinyin: boolean;
    defaultExpandHanziCard: boolean;
    defaultWordbookReviewMode: ChineseWordReviewMode;
    defaultDictationStyle: ChineseSheetStyle;
    dictationRepeats: 1 | 2 | 3;
    dictationPauseSeconds: 5 | 8 | 10 | 15;
    dictationSlowSpeed: boolean;
    defaultRecitationScope: 'sentence' | 'whole';
    defaultRecitationMask: 'full' | 'keywords' | 'clue' | 'blind';
    writingStageLabel: string;
    writingGuidance: string;
    examGuidance: string;
}
/**
 * Parse a learner's configured grade string (e.g. "二年级下册", "3年级", "Grade 5") into a Chinese curriculum band.
 * Never guesses when grade is empty or unrecognized.
 */
export declare function parseChineseGrade(gradeText?: string | null): ParsedChineseGrade;
/**
 * Resolve grade-adapted defaults for Chinese reading, wordbook, dictation, recitation, writing and exams.
 * Whenever the parent updates the learner's grade in the profile, these defaults automatically follow.
 */
export declare function chineseGradeDefaults(gradeText?: string | null): ChineseGradeDefaults;
//# sourceMappingURL=grade-band.d.ts.map