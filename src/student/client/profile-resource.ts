/** The shared resource supervisor owns reconnection and cancellation of dossier reads. */
import type { Context } from '@deepseek-ai/cordis'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import type { RemoteStream, RemoteStreamOptions } from '@deepseek-ai/dsh-api-gateway/client'
import type { StudentSessionId } from '../types.ts'
import type { LearningProfileView } from '../profile/schema.ts'
import type { ProfileQuery } from '../profile/service.ts'
import { TYPERT_REMOTE } from '@winterhuan/dsh-study/remote'
import { createStreamResourceOwner } from './resource.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' { interface ResourceProtocolMap { 'student-profile': LearningProfileView } }

/** Build a resource address for reading a session's learning profile dossier. */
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
  return createStreamResourceOwner(remote, {
    protocol: 'student-profile',
    name: 'Learning profile',
    disconnectedMessage: 'Learning profile disconnected',
    unavailableMessage: 'Learning profile unavailable',
    continueOnFrameAbort: true,
    parseAddress(address) {
      try {
        const url = new URL(address)
        if (url.protocol !== 'dsh-resource:' || url.hostname !== 'student-profile' || url.pathname.split('/').length !== 2) throw new Error('Invalid learning profile address')
        return { ok: true, input: TYPERT_REMOTE.methods['studentProfile/read'].input({ strict: true }).create().parse({ sessionId: decodeURIComponent(url.pathname.slice(1)), query: JSON.parse(url.searchParams.get('query') ?? '{}') }) }
      } catch {
        return { ok: false, result: { ok: false, error: new RemoteError('student/invalid-address', 'Invalid learning profile address.', {}) } }
      }
    },
    openStream: (input, signal) => remote.studentProfile.watch(input.sessionId, input.query, signal),
    mapFrame: frame => 'value' in frame ? { ok: true, value: frame.value } : { ok: false, error: new RemoteError('student/unavailable', frame.error, {}) },
  })
}
