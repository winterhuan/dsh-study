/** Lifecycle-safe async action hook replacing duplicated ref-lock + busy + error + AbortController boilerplate. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatErrorMessage, isAbortError } from "./types.js";
/**
 * Manage an async UI mutation or query with automatic unmount cancellation,
 * single-flight or latest-wins concurrency, and safe post-unmount state guards.
 */
export function useAsyncAction(fn, options) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const fnRef = useRef(fn);
    fnRef.current = fn;
    const optionsRef = useRef(options);
    optionsRef.current = options;
    const mountedRef = useRef(true);
    const controllerRef = useRef(null);
    const runIdRef = useRef(0);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            controllerRef.current?.abort();
            controllerRef.current = null;
        };
    }, []);
    const cancel = useCallback(() => {
        runIdRef.current += 1;
        controllerRef.current?.abort();
        controllerRef.current = null;
        if (mountedRef.current)
            setBusy(false);
    }, []);
    const clearError = useCallback(() => {
        if (mountedRef.current)
            setError('');
    }, []);
    const run = useCallback(async (...args) => {
        const mode = optionsRef.current?.concurrency ?? 'drop';
        if (controllerRef.current) {
            if (mode === 'drop')
                return undefined;
            controllerRef.current.abort();
            controllerRef.current = null;
        }
        const controller = new AbortController();
        controllerRef.current = controller;
        const myRunId = ++runIdRef.current;
        if (mountedRef.current) {
            setBusy(true);
            if (optionsRef.current?.resetErrorOnRun !== false)
                setError('');
        }
        try {
            const value = await fnRef.current(controller.signal, ...args);
            if (mountedRef.current && runIdRef.current === myRunId && !controller.signal.aborted) {
                optionsRef.current?.onSuccess?.(value);
            }
            return value;
        }
        catch (caught) {
            if (controller.signal.aborted || isAbortError(caught)) {
                return undefined;
            }
            if (mountedRef.current && runIdRef.current === myRunId) {
                const message = formatErrorMessage(caught, optionsRef.current?.fallbackError);
                setError(message);
                optionsRef.current?.onError?.(message, caught);
            }
            return undefined;
        }
        finally {
            if (controllerRef.current === controller) {
                controllerRef.current = null;
            }
            if (mountedRef.current && runIdRef.current === myRunId) {
                setBusy(false);
            }
        }
    }, []);
    return { run, cancel, clearError, busy, error };
}
//# sourceMappingURL=useAsyncAction.js.map