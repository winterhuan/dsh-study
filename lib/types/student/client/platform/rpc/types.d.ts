/** Shared RPC result unwrapping, error normalization, and AbortSignal composition helpers. */
/** Result shape returned by Typert remote command calls. */
export type RemoteResult<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: {
        message: string;
    };
};
/** Unwrap a Typert remote call or throw its error message. */
export declare function unwrapRemote<T>(call: Promise<RemoteResult<T>>): Promise<T>;
/** Detect standard DOM/Fetch/Node abort errors so intentional cancellations are not surfaced as failures. */
export declare function isAbortError(error: unknown): boolean;
/** Convert an unknown thrown value into a readable user-facing error message. */
export declare function formatErrorMessage(error: unknown, fallback?: string): string;
export interface ScopedSignalHandle {
    readonly signal: AbortSignal;
    readonly abort: (reason?: unknown) => void;
    readonly cleanup: () => void;
}
/**
 * Create a child `AbortSignal` linked to an optional parent signal and/or timeout.
 * Call `cleanup()` in a `finally` block to release event listeners and timers.
 */
export declare function createScopedSignal(parent?: AbortSignal, timeoutMs?: number): ScopedSignalHandle;
//# sourceMappingURL=types.d.ts.map