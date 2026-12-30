/** Shared host I/O, subprocess, URL validation, Volatile config, and SQLite transaction helpers. */
import { execFile } from 'node:child_process';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
/** Run a child binary via `execFile` (no shell) with AbortSignal cleanup and optional SIGKILL escalation. */
export function execFileWithAbort(command, args, options = {}) {
    const { signal, timeoutMs, maxBuffer, killGraceMs } = options;
    const abortError = () => signal?.reason instanceof Error ? signal.reason : new Error('Aborted');
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(abortError());
            return;
        }
        let settled = false;
        let killTimer;
        const finish = (err, out) => {
            if (settled)
                return;
            settled = true;
            if (killTimer)
                clearTimeout(killTimer);
            signal?.removeEventListener('abort', onAbort);
            if (err)
                reject(err);
            else
                resolve(out);
        };
        const child = execFile(command, [...args], {
            ...(timeoutMs !== undefined ? { timeout: timeoutMs } : {}),
            ...(maxBuffer !== undefined ? { maxBuffer } : {}),
        }, (error, stdout, stderr) => {
            if (signal?.aborted)
                finish(abortError());
            else if (error)
                finish(error);
            else
                finish(undefined, { stdout: String(stdout), stderr: String(stderr) });
        });
        const onAbort = () => {
            try {
                child.kill('SIGTERM');
            }
            catch { /* already exited */ }
            if (killGraceMs) {
                killTimer = setTimeout(() => { try {
                    child.kill('SIGKILL');
                }
                catch { /* already exited */ } }, killGraceMs);
                killTimer.unref?.();
                child.once('close', () => finish(abortError()));
            }
            else
                finish(abortError());
        };
        signal?.addEventListener('abort', onAbort, { once: true });
    });
}
/** Stream a Fetch Response into a Buffer while enforcing a hard byte ceiling. */
export async function readBoundedResponse(response, maxBytes, onTooLarge = () => new Error('Response exceeded size limit')) {
    const headerLength = Number(response.headers.get('content-length') ?? '');
    if (Number.isFinite(headerLength) && headerLength > maxBytes) {
        await response.body?.cancel().catch(() => { });
        throw onTooLarge();
    }
    const reader = response.body?.getReader();
    if (!reader) {
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length > maxBytes)
            throw onTooLarge();
        return buffer;
    }
    const chunks = [];
    let size = 0;
    try {
        for (;;) {
            const part = await reader.read();
            if (part.done)
                break;
            size += part.value.byteLength;
            if (size > maxBytes)
                throw onTooLarge();
            chunks.push(part.value);
        }
    }
    finally {
        await reader.cancel().catch(() => { });
        reader.releaseLock();
    }
    return Buffer.concat(chunks, size);
}
/** Validate that an external endpoint uses HTTPS or a local loopback HTTP address. */
export function validateExternalUrl(raw, onError) {
    let url;
    try {
        url = new URL(raw.trim());
    }
    catch {
        throw onError ? onError('invalid') : new Error('Invalid URL');
    }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname))) {
        throw onError ? onError('insecure') : new Error('URL must use HTTPS or a loopback host');
    }
    return url;
}
/** Unwrap a Cordis Volatile handle or plain value matching `fallback`'s primitive type. */
export function readVolatileField(value, fallback) {
    const raw = value && typeof value === 'object' && 'get' in value && typeof value.get === 'function' ? value.get() : value;
    if (typeof fallback === 'string' && typeof raw === 'string')
        return raw;
    if (typeof fallback === 'number' && typeof raw === 'number')
        return raw;
    return fallback;
}
/** Extract a raw credential string from a DSH credential resolution result. */
export function resolveCredentialString(resolved) {
    if (typeof resolved === 'string')
        return resolved;
    return resolved && typeof resolved === 'object' && 'value' in resolved && typeof resolved.value === 'string' ? resolved.value : undefined;
}
/** Await a shared promise while allowing one caller's AbortSignal to stop waiting early. */
export function waitForWithAbort(promise, signal, options) {
    const abortError = () => options?.onAbort ? options.onAbort() : (signal.reason ?? new Error('Aborted'));
    if (signal.aborted) {
        options?.onRelease?.();
        return Promise.reject(abortError());
    }
    return new Promise((resolve, reject) => {
        let settled = false;
        const release = () => {
            if (settled)
                return false;
            settled = true;
            signal.removeEventListener('abort', handleAbort);
            options?.onRelease?.();
            return true;
        };
        const handleAbort = () => { if (release())
            reject(abortError()); };
        signal.addEventListener('abort', handleAbort, { once: true });
        promise.then(value => { if (release()) {
            if (signal.aborted)
                reject(abortError());
            else
                resolve(value);
        } }, error => { if (release())
            reject(error); });
        if (signal.aborted)
            handleAbort();
    });
}
/** Run a synchronous SQLite mutation inside `BEGIN IMMEDIATE` / `COMMIT`, rolling back on failure. */
export function runImmediateTransaction(db, fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
        const result = fn();
        db.exec('COMMIT');
        return result;
    }
    catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}
/** Join the workspace upgrade or run an isolated schema migration on a standalone connection. */
export function migrateTables(db, migrate) {
    if (db.isTransaction)
        migrate();
    else
        runImmediateTransaction(db, migrate);
}
//# sourceMappingURL=shared-io.js.map