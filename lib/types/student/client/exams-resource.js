import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import { brandString } from '@deepseek-ai/dsh-brand';
import { z } from 'zod';
const querySchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('list') }), z.object({ kind: z.literal('version'), id: z.string() }),
    z.object({ kind: z.literal('attempt'), id: z.string() }), z.object({ kind: z.literal('image'), id: z.string(), photoId: z.string() }),
]);
/** Address one authorized paper, attempt or retained image. */
export function examAddress(session, query, refresh = 0) {
    return `dsh-resource://student-exams/${encodeURIComponent(session)}?query=${encodeURIComponent(JSON.stringify(query))}&refresh=${refresh}`;
}
/** Poll records while visible, retaining the last good value on recoverable failures. */
export function examProvider(remote) {
    return { protocol: 'student-exams', async *open(address, { signal }) {
            try {
                const url = new URL(address);
                if (url.protocol !== 'dsh-resource:' || url.hostname !== 'student-exams' || url.pathname.split('/').length !== 2)
                    throw new Error('Invalid exam address');
                const session = brandString(decodeURIComponent(url.pathname.slice(1))), query = querySchema.parse(JSON.parse(url.searchParams.get('query') ?? '{}'));
                do {
                    try {
                        if (query.kind === 'image') {
                            const result = await remote.examImage(session, query.id, query.photoId, signal);
                            if (!signal.aborted)
                                yield result.ok ? { ok: true, value: { image: result.value } } : result;
                            return;
                        }
                        const result = await remote.exams(session, query.kind === 'list' ? { action: 'list' } : query.kind === 'version' ? { action: 'get-version', versionId: query.id } : { action: 'get-attempt', attemptId: query.id }, signal);
                        if (signal.aborted)
                            return;
                        if (!result.ok)
                            yield result;
                        else if ('papers' in result.value)
                            yield { ok: true, value: result.value };
                        else if ('version' in result.value)
                            yield { ok: true, value: { version: result.value } };
                        else if ('answers' in result.value) {
                            const version = await remote.exams(session, { action: 'get-version', versionId: result.value.versionId }, signal);
                            if (signal.aborted)
                                return;
                            if (!version.ok)
                                yield version;
                            else if ('version' in version.value)
                                yield { ok: true, value: { attempt: result.value, version: version.value } };
                        }
                    }
                    catch (error) {
                        if (!signal.aborted)
                            yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Exams unavailable', {}) };
                    }
                    if (query.kind === 'version')
                        return;
                    await new Promise(resolve => {
                        let timer;
                        const end = () => {
                            if (timer)
                                clearTimeout(timer);
                            signal.removeEventListener('abort', end);
                            if (typeof document !== 'undefined')
                                document.removeEventListener('visibilitychange', onVisible);
                            resolve();
                        };
                        const schedule = () => {
                            if (timer)
                                clearTimeout(timer);
                            timer = setTimeout(() => {
                                if (typeof document !== 'undefined' && document.hidden)
                                    return;
                                end();
                            }, 3000);
                        };
                        const onVisible = () => { if (typeof document !== 'undefined' && !document.hidden)
                            end(); };
                        if (typeof document !== 'undefined')
                            document.addEventListener('visibilitychange', onVisible);
                        signal.addEventListener('abort', end, { once: true });
                        if (signal.aborted)
                            end();
                        else
                            schedule();
                    });
                } while (!signal.aborted);
            }
            catch (error) {
                if (!signal.aborted)
                    yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Exams unavailable', {}) };
            }
        } };
}
//# sourceMappingURL=exams-resource.js.map