/** Lifecycle-scoped AbortController registry for canceling in-flight student RPCs on teardown or session switch. */
import { type RemoteResult } from './types.ts';
export interface AbortScope {
    /** Whether the scope has already been disposed. */
    readonly disposed: boolean;
    /** Number of currently tracked in-flight operations. */
    readonly activeCount: number;
    /** Run an async operation with a managed AbortSignal that aborts when the scope is cleared or disposed. */
    run<T>(operation: (signal: AbortSignal) => Promise<T>, options?: {
        signal?: AbortSignal | undefined;
        timeoutMs?: number | undefined;
    } | undefined): Promise<T>;
    /** Convenience helper that runs and unwraps a Typert remote call under this scope's lifecycle. */
    invoke<T>(call: (signal: AbortSignal) => Promise<RemoteResult<T>>, options?: {
        signal?: AbortSignal | undefined;
        timeoutMs?: number | undefined;
    } | undefined): Promise<T>;
    /** Abort all currently active requests without permanently disposing the scope. */
    abortAll(reason?: unknown): void;
    /** Permanently dispose the scope and abort all in-flight requests. */
    dispose(reason?: unknown): void;
}
/**
 * Create a lifecycle-bound `AbortScope`.
 * Replaces fire-and-forget `() => new AbortController().signal` helpers so switching sessions
 * or unloading the plugin cleanly aborts in-flight calls.
 */
export declare function createAbortScope(): AbortScope;
//# sourceMappingURL=client.d.ts.map