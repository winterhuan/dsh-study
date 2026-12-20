/** Browser-local PNG snapshots of the 3D growth diorama shared with the weekly review movie. */
import type { RewardTheme } from '../rewards/schema.ts';
/** One locally stored diorama PNG snapshot and its real growth summary at capture time. */
export interface DioramaSnapshotRecord {
    /** Reward theme shown in the captured diorama. */
    theme: RewardTheme;
    /** Safe PNG data URL captured from the WebGL canvas. */
    dataUrl: string;
    /** Capture timestamp in milliseconds since the epoch. */
    capturedAt: number;
    /** Number of unlocked collectibles visible when the snapshot was captured. */
    unlockedCount: number;
}
/**
 * Validate that a value is a bounded, safe PNG base64 data URL.
 * @param value - Candidate snapshot data URL.
 * @returns True when the value starts with the PNG data prefix, has valid base64 characters and fits the storage budget.
 */
export declare function isDioramaSnapshotDataUrl(value: unknown): value is string;
/**
 * Persist a validated diorama snapshot, overwriting the same theme and keeping at most the two most recent records.
 * Storage failures are swallowed so the interactive diorama is never affected.
 * @param record - Snapshot record to store.
 */
export declare function saveDioramaSnapshot(record: DioramaSnapshotRecord): void;
/**
 * Read the newest stored diorama snapshot, optionally restricted to a preferred theme.
 * @param preferredTheme - Optional theme that must match the stored snapshot.
 * @returns The newest matching valid snapshot record, or undefined when none is available.
 */
export declare function readLatestDioramaSnapshot(preferredTheme?: RewardTheme): DioramaSnapshotRecord | undefined;
//# sourceMappingURL=diorama-snapshot.d.ts.map