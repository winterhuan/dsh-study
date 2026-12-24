/** Shared visibility-aware polling helper with change-detection to prevent redundant client re-renders. */
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
/** Wait for `delayMs` while pausing wakes in background tabs without bypassing error backoff windows. */
export function sleepWhileVisible(delayMs, allowImmediateOnVisible, signal) {
    return new Promise(resolve => {
        let timer;
        let ready = false;
        const end = () => {
            if (timer)
                clearTimeout(timer);
            signal.removeEventListener('abort', end);
            if (typeof document !== 'undefined')
                document.removeEventListener('visibilitychange', onVisible);
            resolve();
        };
        const onVisible = () => { if (typeof document !== 'undefined' && !document.hidden && (allowImmediateOnVisible || ready))
            end(); };
        if (typeof document !== 'undefined')
            document.addEventListener('visibilitychange', onVisible);
        timer = setTimeout(() => { ready = true; if (typeof document !== 'undefined' && document.hidden)
            return; end(); }, delayMs);
        signal.addEventListener('abort', end, { once: true });
        if (signal.aborted)
            end();
    });
}
/**
 * Poll while the document is visible and yield only when the payload fingerprint changes or recovers from an error.
 * Exponentially backs off after failures without bypassing the backoff window on rapid tab switches.
 */
export async function* pollWhileVisible(options) {
    const { intervalMs, retryBaseMs = intervalMs, signal, poll, unavailableMessage = 'Resource unavailable' } = options;
    const fingerprint = options.fingerprint ?? (value => JSON.stringify(value));
    let failures = 0;
    let lastFingerprint;
    while (!signal.aborted) {
        let failed = false;
        try {
            const result = await poll();
            if (signal.aborted)
                return;
            if (!result.ok) {
                failed = true;
                failures = Math.min(failures + 1, 4);
                lastFingerprint = undefined;
                yield result;
            }
            else {
                failures = 0;
                const nextFingerprint = fingerprint(result.value);
                if (nextFingerprint !== lastFingerprint) {
                    lastFingerprint = nextFingerprint;
                    yield result;
                }
            }
        }
        catch (error) {
            if (signal.aborted)
                return;
            failed = true;
            failures = Math.min(failures + 1, 4);
            lastFingerprint = undefined;
            yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : unavailableMessage, {}) };
        }
        const delay = failed ? Math.min(30000, retryBaseMs * 2 ** (failures - 1)) : intervalMs;
        await sleepWhileVisible(delay, !failed, signal);
    }
}
//# sourceMappingURL=polling-resource.js.map