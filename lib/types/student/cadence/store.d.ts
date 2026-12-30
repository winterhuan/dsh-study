/** Relational SQLite storage for cadence review check-ins, English continuity touches, and Chinese reading logs. */
import type { DatabaseSync } from 'node:sqlite';
import { type CadenceCheckIn, type CadencePeriod, type EnglishTouch, type ReadingEntry } from './schema.ts';
/** Owner-scoped relational storage for cadence check-ins, English daily touches, and Chinese reading accumulation. */
export declare class CadenceStore {
    private readonly db;
    constructor(db: DatabaseSync);
    private ensure;
    private migrateCheckIns;
    private migrateEnglishTouches;
    private migrateReadings;
    /** Read one period check-in record, returning an empty baseline when none exists yet. */
    readCheckIn(owner: string, period: CadencePeriod, windowKey: string, now?: number): CadenceCheckIn;
    /** Toggle manual completion of one lesson or mistake item inside a specific review window without truncation. */
    setItemDone(owner: string, period: CadencePeriod, windowKey: string, itemKind: 'lesson' | 'mistake', itemKey: string, done: boolean, now?: number): CadenceCheckIn;
    /** Record a generated review paper against a cadence window, newest first, retaining every reference. */
    recordExamVersion(owner: string, period: CadencePeriod, windowKey: string, versionId: string, now?: number): CadenceCheckIn;
    /** List daily English continuity touch records for one owner. */
    listEnglishTouches(owner: string): EnglishTouch[];
    /** Idempotently record a daily English continuity touch; the last touch of the day replaces earlier ones. */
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