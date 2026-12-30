/** Explicit textbook job columns and file references for resumable work. */
import type { DatabaseSync } from 'node:sqlite';
export declare const activeIndex = "kind='index' AND state IN ('queued','reviewing','generating','checking')";
export declare function artifactPurpose(path: string): "other" | "review" | "adjudication" | "knowledge-candidate" | "page-checkpoint";
type SaveArtifact = (jobId: string, bookId: string, path: string, value: unknown) => void;
/** Stage old rows without renaming tables while other workspace triggers are still being installed. */
export declare function ensureTextbookJobs(db: DatabaseSync, save: SaveArtifact): void;
export {};
//# sourceMappingURL=textbook-jobs.d.ts.map