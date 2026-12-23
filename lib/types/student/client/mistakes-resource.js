import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
export function mistakeAddress(session, refresh = 0, image) {
    return `dsh-resource://student-mistakes/${encodeURIComponent(session)}?refresh=${refresh}&image=${encodeURIComponent(JSON.stringify(image ?? null))}`;
}
export function mistakeProvider(remote) {
    return { protocol: 'student-mistakes', async *open(address, { signal }) {
            try {
                const url = new URL(address);
                if (url.protocol !== 'dsh-resource:' || url.hostname !== 'student-mistakes' || url.pathname.split('/').length !== 2)
                    throw new Error('Invalid mistake resource address');
                const session = decodeURIComponent(url.pathname.slice(1));
                const image = JSON.parse(url.searchParams.get('image') ?? 'null');
                if (image) {
                    const result = 'examAttemptId' in image ? await remote.examImage(session, image.examAttemptId, image.photoId, signal)
                        : image.preview ? await remote.mistakePreview(session, image.batchId, image.pageId, image.preview, signal)
                            : await remote.mistakeImage(session, image.batchId, image.pageId, signal);
                    yield result.ok ? { ok: true, value: { rows: [], links: [], image: result.value } } : result;
                    return;
                }
                const rows = new Map();
                let cursor = 0;
                let failures = 0;
                let emitted = false;
                while (!signal.aborted) {
                    let more = true;
                    let failed = false;
                    let changed = false;
                    try {
                        while (more) {
                            const result = await remote.mistakes(session, { action: 'changes', after: cursor }, signal);
                            if (signal.aborted)
                                return;
                            if (!result.ok) {
                                yield result;
                                failed = true;
                                failures = Math.min(failures + 1, 4);
                                break;
                            }
                            if (result.value.rows.length > 0)
                                changed = true;
                            for (const row of result.value.rows) {
                                if (row.value)
                                    rows.set(row.key, row);
                                else
                                    rows.delete(row.key);
                            }
                            cursor = result.value.cursor;
                            more = result.value.more;
                        }
                    }
                    catch (error) {
                        if (signal.aborted)
                            return;
                        failed = true;
                        failures = Math.min(failures + 1, 4);
                        yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Mistakes unavailable', {}) };
                    }
                    if (!failed && (!emitted || changed || failures > 0)) {
                        failures = 0;
                        emitted = true;
                        yield { ok: true, value: { rows: [...rows.values()], links: [] } };
                    }
                    else if (!failed) {
                        failures = 0;
                    }
                    const delay = failed ? Math.min(30000, 3000 * 2 ** (failures - 1)) : 5000;
                    await new Promise(resolve => {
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
                        // Do not bypass error backoff on rapid tab switches; only wake immediately once the backoff window has elapsed or on healthy polls.
                        const onVisible = () => { if (typeof document !== 'undefined' && !document.hidden && (!failed || ready))
                            end(); };
                        if (typeof document !== 'undefined')
                            document.addEventListener('visibilitychange', onVisible);
                        timer = setTimeout(() => { ready = true; if (typeof document !== 'undefined' && document.hidden)
                            return; end(); }, delay);
                        signal.addEventListener('abort', end, { once: true });
                        if (signal.aborted)
                            end();
                    });
                }
            }
            catch (error) {
                if (!signal.aborted)
                    yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Mistakes unavailable', {}) };
            }
        } };
}
//# sourceMappingURL=mistakes-resource.js.map