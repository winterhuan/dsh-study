import type { LearningEvidence, LearningStatus } from './profile/schema.ts';
/** Minimal source reference shared by all three subject notebooks. */
export interface NotebookSourceRef {
    bookId: string;
    lessonId: string;
    indexSha256?: string | undefined;
}
/** Compute descriptive review statuses for notebook entries from authorized learning evidence. */
export declare function computeNotebookReviewStates<Entry extends {
    id: string;
}>(entries: readonly Entry[], evidence: readonly LearningEvidence[], now: number, options: {
    selectionKind: 'vocabulary' | 'chinese-wordbook' | 'math-notebook';
    matchExamWordbookId?: boolean | undefined;
    matchesRow(entry: Entry, row: LearningEvidence): boolean;
}): Record<string, LearningStatus>;
/** Pick up to eight notebook entries from one current lesson, ordered by greatest review need. */
export declare function selectNotebookDailyReviewBatch<Source extends NotebookSourceRef, Entry extends {
    id: string;
    sources: Source[];
}>(entries: readonly Entry[], states: Record<string, LearningStatus>, isCurrentSource: (source: Source) => boolean | string, max?: number): {
    bookId: string;
    lessonId: string;
    indexSha256: string;
    entryIds: string[];
} | undefined;
//# sourceMappingURL=notebook-review-state.d.ts.map