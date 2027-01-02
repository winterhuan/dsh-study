export interface UseAsyncActionOptions<TResult> {
    /**
     * Concurrency mode:
     * - `'drop'` (default): ignore overlapping calls while an action is already running (single-flight lock).
     * - `'latest'`: abort the previous in-flight call and run the newest call.
     */
    concurrency?: 'drop' | 'latest' | undefined;
    /** Fallback error message when a thrown value has no readable message. */
    fallbackError?: string | undefined;
    /** Clear previous error immediately when starting a new run. Defaults to `true`. */
    resetErrorOnRun?: boolean | undefined;
    /** Optional success callback invoked only when mounted and not superseded/aborted. */
    onSuccess?: ((result: TResult) => void) | undefined;
    /** Optional error callback invoked for non-abort failures while mounted. */
    onError?: ((message: string, rawError: unknown) => void) | undefined;
}
export interface AsyncActionHandle<TArgs extends readonly unknown[], TResult> {
    readonly run: (...args: TArgs) => Promise<TResult | undefined>;
    readonly cancel: () => void;
    readonly clearError: () => void;
    readonly busy: boolean;
    readonly error: string;
}
/**
 * Manage an async UI mutation or query with automatic unmount cancellation,
 * single-flight or latest-wins concurrency, and safe post-unmount state guards.
 */
export declare function useAsyncAction<TArgs extends readonly unknown[], TResult>(fn: (signal: AbortSignal, ...args: TArgs) => Promise<TResult>, options?: UseAsyncActionOptions<TResult>): AsyncActionHandle<TArgs, TResult>;
//# sourceMappingURL=useAsyncAction.d.ts.map