import type { DatabaseSync } from 'node:sqlite';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { LearningEvidence } from './schema.ts';
export interface HistoryScope {
    subject?: string | undefined;
    bookId?: string | undefined;
    unit?: string | undefined;
    lessonId?: string | undefined;
    pointId?: string | undefined;
}
/** Filter after session authorization. Course membership and reviewed knowledge links are independent dimensions. */
export declare function scopeHistory(db: DatabaseSync, owner: string, rows: LearningEvidence[], books: KnowledgeBook[], filter: HistoryScope): LearningEvidence[];
/** Unknown dates count toward lifetime results only. Rates never use pending or ungraded rows. */
export declare function historySummary(rows: LearningEvidence[], now: number): {
    total: number;
    correct: number;
    wrong: number;
    partial: number;
    corrected: number;
    consolidated: number;
    recent: number;
    recentCorrect: number;
    previous: number;
    previousCorrect: number;
    latestAt: number | null;
};
//# sourceMappingURL=history.d.ts.map