/** Shared visibility-aware polling helper with change-detection to prevent redundant client re-renders. */
import { type RemoteResult } from '@deepseek-ai/dsh-typert-protocol';
export interface PollWhileVisibleOptions<T> {
    intervalMs: number;
    retryBaseMs?: number;
    signal: AbortSignal;
    poll: () => Promise<RemoteResult<T>>;
    fingerprint?: (value: T) => string;
    unavailableMessage?: string;
}
/** Wait for `delayMs` while pausing wakes in background tabs without bypassing error backoff windows. */
export declare function sleepWhileVisible(delayMs: number, allowImmediateOnVisible: boolean, signal: AbortSignal): Promise<void>;
/**
 * Poll while the document is visible and yield only when the payload fingerprint changes or recovers from an error.
 * Exponentially backs off after failures without bypassing the backoff window on rapid tab switches.
 */
export declare function pollWhileVisible<T>(options: PollWhileVisibleOptions<T>): AsyncGenerator<RemoteResult<T>>;
//# sourceMappingURL=polling-resource.d.ts.map