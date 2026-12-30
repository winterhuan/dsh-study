/** Deterministic daily, weekly and monthly spaced-review derivation from Study learning evidence, mistakes and workbooks. */
import type { KnowledgeBook } from '../knowledge/schema.ts';
import { type CadenceMistake } from './sources.ts';
import type { Capture } from '../mistakes/schema.ts';
import type { LearningEvidence, LearningStatus, LearningTopic } from '../profile/schema.ts';
import { type Workbook, type WorkbookPage } from '../workbooks/schema.ts';
import type { CadenceCheckIn, CadencePeriod, CadenceView, EnglishTouch, ReadingEntry, RetentionStage } from './schema.ts';
/** Calendar window bounds in local time for deterministic daily, weekly and monthly grouping. */
export interface CalendarWindow {
    period: CadencePeriod;
    windowKey: string;
    fromDate: string;
    toDate: string;
    startMs: number;
    endMs: number;
}
/** Format a local Date as YYYY-MM-DD. */
export declare function localDateKey(ms: number): string;
/** Compute ISO week key (YYYY-Www) using local calendar date. */
export declare function isoWeekKey(ms: number): string;
/** Compute the local calendar windows for daily, weekly (Mon-Sun) and monthly (1st-last day). */
export declare function calendarWindows(now: number): Record<CadencePeriod, CalendarWindow>;
/** Recommend monthly review during the final 3 days of a month, weekly on Sat/Sun, otherwise daily. */
export declare function recommendCadencePeriod(now: number): CadencePeriod;
/** Derive the three-tier retention stage (new -> daily 1d -> weekly 7d -> monthly 30d) and due status from evidence. */
export declare function deriveRetention(rows: readonly LearningEvidence[], now: number): {
    stage: RetentionStage;
    due: boolean;
    latestIndependentCorrectAt: number | null;
};
/** Inputs required to derive the complete daily/weekly/monthly cadence view from Study records. */
export interface DeriveCadenceInput {
    now: number;
    books: readonly KnowledgeBook[];
    topics: readonly LearningTopic[];
    evidence: readonly LearningEvidence[];
    checkIns: Record<CadencePeriod, CadenceCheckIn>;
    mistakes: readonly CadenceMistake[];
    batches: readonly Capture[];
    workbookQuestionIds?: ReadonlyMap<string, string>;
    mistakeStates: Record<string, LearningStatus>;
    workbooks: readonly Workbook[];
    workbookPages: readonly WorkbookPage[];
    notebookDue: {
        english: number;
        chinese: number;
        math: number;
    };
    englishTouches?: readonly EnglishTouch[];
    readings?: readonly ReadingEntry[];
    shelfBooks?: readonly import('../reading/schema.ts').ShelfBook[];
    libraryPassages?: readonly Pick<import('../reading/schema.ts').ReadingPassage, 'genre' | 'readCount'>[];
}
/** Derive the complete daily/weekly/monthly review plan from verified Study evidence, mistakes and workbooks. */
export declare function deriveCadenceView(input: DeriveCadenceInput): CadenceView;
//# sourceMappingURL=derive.d.ts.map