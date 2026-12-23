/** Three-subject discipline trackers: Math depth (variant mastery), English daily streak, and Chinese reading volume. */
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { Capture, Mistake } from '../mistakes/schema.ts';
import type { LearningEvidence } from '../profile/schema.ts';
import type { Workbook, WorkbookPage } from '../workbooks/schema.ts';
import type { ReadingPassage, ShelfBook } from '../reading/schema.ts';
import type { CadenceDisciplines, ChineseReadingSummary, EnglishStreakSummary, EnglishTouch, MathMasteryStage, MathMasterySummary, ReadingEntry } from './schema.ts';
/** Determine whether one evidence row represents a transfer-variant attempt distinct from the original mistake stem. */
export declare function isVariantEvidence(row: LearningEvidence, originalStem: string): boolean;
/** Derive four-step Math mastery ("透") across all confirmed math mistakes. */
export declare function deriveMathMastery(mistakes: readonly {
    question: Mistake;
    revision: number;
}[], batches: readonly Capture[], evidenceByMistake: ReadonlyMap<string, LearningEvidence[]>, now: number): {
    summary: MathMasterySummary;
    stageByMistakeId: Map<string, MathMasteryStage>;
};
/** Derive English daily continuity ("勤"): consecutive active days, gap warning, and 7-day dot strip. */
export declare function deriveEnglishStreak(books: readonly KnowledgeBook[], evidence: readonly LearningEvidence[], batches: readonly Capture[], mistakes: readonly {
    question: Mistake;
    revision: number;
}[], touches: readonly EnglishTouch[], dueVocabCount: number, now: number): EnglishStreakSummary;
/** Extract reading passages from Chinese companion workbooks and aggregate reading accumulation ("堆"). */
export declare function deriveChineseReading(workbooks: readonly Workbook[], workbookPages: readonly WorkbookPage[], readings: readonly ReadingEntry[], now: number, shelfBooks?: readonly ShelfBook[], libraryPassages?: readonly Pick<ReadingPassage, 'genre' | 'readCount'>[]): ChineseReadingSummary;
/** Combine all three discipline trackers into one summary block. */
export declare function deriveCadenceDisciplines(params: {
    now: number;
    books: readonly KnowledgeBook[];
    evidence: readonly LearningEvidence[];
    mistakes: readonly {
        question: Mistake;
        revision: number;
    }[];
    batches: readonly Capture[];
    evidenceByMistake: ReadonlyMap<string, LearningEvidence[]>;
    workbooks: readonly Workbook[];
    workbookPages: readonly WorkbookPage[];
    englishTouches: readonly EnglishTouch[];
    readings: readonly ReadingEntry[];
    shelfBooks?: readonly ShelfBook[];
    libraryPassages?: readonly Pick<ReadingPassage, 'genre' | 'readCount'>[];
    dueVocabCount: number;
}): {
    disciplines: CadenceDisciplines;
    mathStageByMistakeId: Map<string, MathMasteryStage>;
};
//# sourceMappingURL=disciplines.d.ts.map