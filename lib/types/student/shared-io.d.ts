import type { DatabaseSync } from 'node:sqlite';
import type { Volatile } from '@deepseek-ai/cordis';
/** Live Cordis Volatile handle or static value accepted by Study config readers. */
export type MaybeVolatile<T> = T | Volatile<T>;
/** Options for abort-aware `execFile` execution. */
export interface ExecFileWithAbortOptions {
    signal?: AbortSignal | undefined;
    timeoutMs?: number | undefined;
    maxBuffer?: number | undefined;
    killGraceMs?: number | undefined;
}
/** Run a child binary via `execFile` (no shell) with AbortSignal cleanup and optional SIGKILL escalation. */
export declare function execFileWithAbort(command: string, args: readonly string[], options?: ExecFileWithAbortOptions): Promise<{
    stdout: string;
    stderr: string;
}>;
/** Stream a Fetch Response into a Buffer while enforcing a hard byte ceiling. */
export declare function readBoundedResponse(response: Response, maxBytes: number, onTooLarge?: () => Error): Promise<Buffer>;
/** Validate that an external endpoint uses HTTPS or a local loopback HTTP address. */
export declare function validateExternalUrl(raw: string, onError?: (kind: 'invalid' | 'insecure') => Error): URL;
/** Unwrap a Cordis Volatile handle or plain value matching `fallback`'s primitive type. */
export declare function readVolatileField<T extends string | number>(value: MaybeVolatile<T> | undefined, fallback: T): T;
/** Extract a raw credential string from a DSH credential resolution result. */
export declare function resolveCredentialString(resolved: unknown): string | undefined;
/** Await a shared promise while allowing one caller's AbortSignal to stop waiting early. */
export declare function waitForWithAbort<T>(promise: Promise<T>, signal: AbortSignal, options?: {
    onAbort?: () => Error;
    onRelease?: () => void;
}): Promise<T>;
/** Run a synchronous SQLite mutation inside `BEGIN IMMEDIATE` / `COMMIT`, rolling back on failure. */
export declare function runImmediateTransaction<T>(db: DatabaseSync, fn: () => T): T;
/** Join the workspace upgrade or run an isolated schema migration on a standalone connection. */
export declare function migrateTables(db: DatabaseSync, migrate: () => void): void;
//# sourceMappingURL=shared-io.d.ts.map