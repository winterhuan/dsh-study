import type { DatabaseSync } from 'node:sqlite';
import { type BankFilter, type BankList } from './schema.ts';
export declare const ownedActivity = "FROM attempts t WHERE t.owner=? AND t.id=? AND t.mode='bank' AND t.source IN ('targeted','correction','redo','variant')";
/** Scope first and paginate questions before expanding their many-to-many relations. */
export declare function readBank(db: DatabaseSync, owner: string, filter: BankFilter): BankList;
//# sourceMappingURL=read.d.ts.map