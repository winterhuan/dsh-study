/** Shared RPC result unwrapping, error normalization, and AbortSignal composition helpers. */
/** Unwrap a Typert remote call or throw its error message. */
export async function unwrapRemote(call) {
    const result = await call;
    if (!result.ok)
        throw new Error(result.error.message);
    return result.value;
}
/** Detect standard DOM/Fetch/Node abort errors so intentional cancellations are not surfaced as failures. */
export function isAbortError(error) {
    if (error instanceof DOMException)
        return error.name === 'AbortError';
    if (error instanceof Error)
        return error.name === 'AbortError';
    return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError';
}
/** Convert an unknown thrown value into a readable user-facing error message. */
export function formatErrorMessage(error, fallback = '操作失败') {
    if (error instanceof Error && error.message.trim())
        return error.message;
    if (typeof error === 'string' && error.trim())
        return error;
    if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
        const msg = error.message.trim();
        if (msg)
            return msg;
    }
    return fallback;
}
/**
 * Create a child `AbortSignal` linked to an optional parent signal and/or timeout.
 * Call `cleanup()` in a `finally` block to release event listeners and timers.
 */
export function createScopedSignal(parent, timeoutMs) {
    const controller = new AbortController();
    let timer;
    const onParentAbort = () => {
        controller.abort(parent?.reason);
    };
    if (parent) {
        if (parent.aborted) {
            controller.abort(parent.reason);
        }
        else {
            parent.addEventListener('abort', onParentAbort, { once: true });
        }
    }
    if (timeoutMs !== undefined && timeoutMs > 0 && !controller.signal.aborted) {
        timer = setTimeout(() => {
            controller.abort(new DOMException(`Request timed out after ${timeoutMs}ms`, 'AbortError'));
        }, timeoutMs);
    }
    const cleanup = () => {
        if (timer !== undefined) {
            clearTimeout(timer);
            timer = undefined;
        }
        if (parent) {
            parent.removeEventListener('abort', onParentAbort);
        }
    };
    return {
        signal: controller.signal,
        abort: reason => controller.abort(reason),
        cleanup,
    };
}
//# sourceMappingURL=types.js.map