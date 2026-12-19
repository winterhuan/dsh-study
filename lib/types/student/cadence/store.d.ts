/** Additive SQLite storage for daily/weekly/monthly review check-ins and generated review papers. */
import type { DatabaseSync } from 'node:sqlite';
import { type CadenceCheckIn, type CadencePeriod } from './schema.ts';
/** Owner-scoped storage for per-window review check-ins. */
export declare class CadenceStore {
    private readonly db;
    constructor(db: DatabaseSync);
    /** Read one period check-in record, returning an empty baseline when none exists yet. */
    readCheckIn(owner: string, period: CadencePeriod, windowKey: string, now?: number): CadenceCheckIn;
    private writeCheckIn;
    /** Toggle manual completion of one lesson or mistake item inside a specific review window. */
    setItemDone(owner: string, period: CadencePeriod, windowKey: string, itemKind: 'lesson' | 'mistake', itemKey: string, done: boolean, now?: number): CadenceCheckIn;
    /** Record a generated review exam version against a cadence window. */
    recordExamVersion(owner: string, period: CadencePeriod, windowKey: string, versionId: string, now?: number): CadenceCheckIn;
}
//# sourceMappingURL=store.d.ts.map