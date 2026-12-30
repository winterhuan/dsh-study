import type { DatabaseSync } from 'node:sqlite';
import type { MistakeStore } from '../mistakes/store.ts';
/** Rebuild the status from real follow-up attempts. A regrade can undo that progress. */
export declare function refreshProgress(db: DatabaseSync, originalAnswerId: string): void;
/** Notebook entries and their activity's grades commit together. Repeating a mistake creates a new fact. */
export declare function publishPracticeAnswer(db: DatabaseSync, store: MistakeStore, owner: string, answerId: string): void;
//# sourceMappingURL=remediation.d.ts.map