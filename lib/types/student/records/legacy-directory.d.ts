import type { DatabaseSync } from 'node:sqlite';
import { type KnowledgeIndex } from '../knowledge/schema.ts';
/** Decode the previous relational layout during upgrade only. */
export declare function readV3Directory(db: DatabaseSync, bookId: string, indexHash: string): KnowledgeIndex | undefined;
/** Keep only the outgoing content needed to resolve existing references during this transaction. */
export declare function legacyReferences(db: DatabaseSync): KnowledgeIndex[];
//# sourceMappingURL=legacy-directory.d.ts.map