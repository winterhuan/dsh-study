/** The shared resource supervisor owns reconnection and cancellation of dossier reads. */
import type { Context } from '@deepseek-ai/cordis'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { RemoteStreamCarrierError, type RemoteStream, type RemoteStreamOptions } from '@deepseek-ai/dsh-api-gateway/client'
import type { StudentSessionId } from '../types.ts'
import type { LearningProfileView } from '../profile/schema.ts'
import type { ProfileQuery } from '../profile/service.ts'
import { TYPERT_REMOTE } from '@winterhuan/dsh-study/remote'

declare module '@deepseek-ai/dsh-client-ui-slots' { interface ResourceProtocolMap { 'student-profile': LearningProfileView } }

export function profileAddress(sessionId: StudentSessionId, query: ProfileQuery, refresh = 0): string {
  return 'dsh-resource://student-profile/' + encodeURIComponent(sessionId) + '?query=' + encodeURIComponent(JSON.stringify(query)) + '&refresh=' + refresh
}
/** Narrow transport surface allows resource lifecycle checks with the native stream supervisor. */
interface ProfileRemote {
  studentProfile: Pick<Context['remote']['studentProfile'], 'watch'>
  $stream<T>(options: RemoteStreamOptions<T>): RemoteStream<T>
}
/** Own every active stream until cancellation has settled, including Client plugin disposal. */
export function createProfileResourceOwner(remote: ProfileRemote): { provider: ResourceProvider<'student-profile'>; dispose(): Promise<void> } {
  const streams = new Set<RemoteStream<{ value: LearningProfileView } | { error: string }>>()
  let disposed = false
  return { provider: { protocol: 'student-profile', async *open(address, { signal }) {
    if (signal.aborted || disposed) return
    const url = new URL(address)
    if (url.protocol !== 'dsh-resource:' || url.hostname !== 'student-profile' || url.pathname.split('/').length !== 2) throw new Error('Invalid learning profile address')
    const input = TYPERT_REMOTE.methods['studentProfile/read'].input({ strict: true }).create().parse({ sessionId: decodeURIComponent(url.pathname.slice(1)), query: JSON.parse(url.searchParams.get('query') ?? '{}') })
    let carrier = Promise.withResolvers<Error>()
    const stream = remote.$stream({
      name: 'Learning profile', open: generationSignal => remote.studentProfile.watch(input.sessionId, input.query, AbortSignal.any([signal, generationSignal])),
      carrierFailed: error => carrier.resolve(error),
      ended: () => new RemoteStreamCarrierError('Learning profile disconnected'),
    })
    streams.add(stream)
    const abort = () => { void stream.dispose() }
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
    const iterator = stream[Symbol.asyncIterator]()
    let pending = iterator.next()
    try {
      while (true) {
        const outcome = await Promise.race([pending.then(result => ({ kind: 'frame' as const, result })), carrier.promise.then(error => ({ kind: 'carrier' as const, error }))])
        if (outcome.kind === 'carrier') {
          carrier = Promise.withResolvers<Error>()
          if (!signal.aborted && !disposed) yield { ok: false, error: new RemoteError('student/unavailable', outcome.error.message, {}) }
          continue
        }
        if (outcome.result.done) return
        const item = outcome.result.value
        pending = iterator.next()
        if (signal.aborted || disposed) return
        if (item.signal.aborted) continue
        item.accept()
        yield 'value' in item.value ? { ok: true, value: item.value.value } : { ok: false, error: new RemoteError('student/unavailable', item.value.error, {}) }
      }
    } catch (error) {
      if (!signal.aborted && !disposed) yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Learning profile unavailable', {}) }
    } finally { signal.removeEventListener('abort', abort); await stream.dispose(); await pending.catch(() => {}); streams.delete(stream) }
  } }, async dispose() { disposed = true; await Promise.all([...streams].map(stream => stream.dispose())) } }
}
