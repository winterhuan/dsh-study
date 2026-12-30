import type { DatabaseSync } from 'node:sqlite';
import { type KnowledgeIndex } from '../knowledge/schema.ts';
/** Collapse legacy snapshots to the reviewed content of each book in the upgrade transaction. */
export declare function ensureDirectories(db: DatabaseSync): void;
/** Keep chapter and concept identities while replacing current review data and ordered edges. */
export declare function writeDirectory(db: DatabaseSync, index: KnowledgeIndex): void;
/** Reassemble the original review order so that the sealed candidate digest remains verifiable. */
export declare function readDirectory(db: DatabaseSync, bookId: string): KnowledgeIndex | undefined;
/** Keep only the latest unresolved review draft and the review evidence. */
export declare function clearPublishedCandidates(db: DatabaseSync, bookId?: string): void;
//# sourceMappingURL=directory.d.ts.map