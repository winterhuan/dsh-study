/** Additive SQLite storage for cadence review check-ins, English continuity touches, and Chinese reading logs. */
import type { DatabaseSync } from 'node:sqlite';
import { type CadenceCheckIn, type CadencePeriod, type EnglishTouch, type ReadingEntry } from './schema.ts';
/** Owner-scoped storage for cadence check-ins, English daily touches, and Chinese reading accumulation. */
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
    /** List daily English continuity touch records for one owner. */
    listEnglishTouches(owner: string): EnglishTouch[];
    /** Idempotently record a daily English continuity touch (e.g., casual listening or 5-minute review). */
    recordEnglishTouch(owner: string, input: {
        date: string;
        kind: EnglishTouch['kind'];
        note?: string;
        at?: number;
    }): EnglishTouch;
    /** List Chinese reading accumulation entries for one owner, newest first. */
    listReadings(owner: string): ReadingEntry[];
    /** Add one Chinese reading accumulation entry; deduplicates by sourceKey when marking a built-in passage read. */
    logReading(owner: string, input: Omit<ReadingEntry, 'id' | 'at'> & {
        at?: number;
    }): ReadingEntry;
    /** Delete one Chinese reading entry owned by this learner/term. */
    removeReading(owner: string, id: string): boolean;
}
//# sourceMappingURL=store.d.ts.map