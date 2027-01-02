/** Lifecycle-scoped AbortController registry for canceling in-flight student RPCs on teardown or session switch. */
import { createScopedSignal, unwrapRemote } from "./types.js";
/**
 * Create a lifecycle-bound `AbortScope`.
 * Replaces fire-and-forget `() => new AbortController().signal` helpers so switching sessions
 * or unloading the plugin cleanly aborts in-flight calls.
 */
export function createAbortScope() {
    const active = new Set();
    let isDisposed = false;
    function abortSet(reason) {
        const snapshot = [...active];
        active.clear();
        for (const controller of snapshot) {
            controller.abort(reason);
        }
    }
    async function run(operation, options) {
        if (isDisposed) {
            throw new DOMException('RPC scope has been disposed', 'AbortError');
        }
        const owned = new AbortController();
        active.add(owned);
        const linked = createScopedSignal(options?.signal, options?.timeoutMs);
        const onOwnedAbort = () => linked.abort(owned.signal.reason);
        owned.signal.addEventListener('abort', onOwnedAbort, { once: true });
        try {
            return await operation(linked.signal);
        }
        finally {
            owned.signal.removeEventListener('abort', onOwnedAbort);
            linked.cleanup();
            active.delete(owned);
        }
    }
    return {
        get disposed() {
            return isDisposed;
        },
        get activeCount() {
            return active.size;
        },
        run,
        invoke(call, options) {
            return run(signal => unwrapRemote(call(signal)), options);
        },
        abortAll(reason) {
            abortSet(reason);
        },
        dispose(reason) {
            isDisposed = true;
            abortSet(reason);
        },
    };
}
//# sourceMappingURL=client.js.map