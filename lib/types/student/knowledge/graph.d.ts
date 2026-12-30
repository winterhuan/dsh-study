/** Directed prerequisites and categories, plus one canonical row per undirected pair. */
import type { DatabaseSync } from 'node:sqlite';
export type RelationType = 'is_a' | 'requires' | 'related';
export declare function ensureKnowledgeGraph(db: DatabaseSync): void;
/** Reviewed textbook associations never establish prerequisite or category direction. */
export declare function importKnowledgeRelations(db: DatabaseSync, owner: string, bookId: string): void;
/** An explicit removal of a textbook association survives importing the same textbook again. */
export declare function changeRelation(db: DatabaseSync, owner: string, from: string, to: string, type: RelationType, add: boolean): void;
//# sourceMappingURL=graph.d.ts.map