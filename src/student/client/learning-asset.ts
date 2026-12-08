/** Large retained images and audio load only when their conversation card requests them. */
import type { Context } from '@deepseek-ai/cordis'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { TYPERT_REMOTE } from '@winterhuan/dsh-study/remote'
import type { StudentSessionId } from '../types.ts'
declare module '@deepseek-ai/dsh-client-ui-slots' { interface ResourceProtocolMap { 'student-learning-asset': { data: string; mediaType: string } } }
export function learningAssetAddress(sessionId: StudentSessionId, id: string, hash: string): string { return `dsh-resource://student-learning-asset/material?query=${encodeURIComponent(JSON.stringify({ sessionId, id, hash }))}` }
export function learningAssetProvider(remote: Context['remote']['student']): ResourceProvider<'student-learning-asset'> {
  return { protocol: 'student-learning-asset', async *open(address, { signal }) {
    try {
      const url = new URL(address)
      if (url.hostname !== 'student-learning-asset' || url.pathname !== '/material') throw new Error('Invalid material address')
      const input = TYPERT_REMOTE.methods['student/learningAsset'].input({ strict: true }).create().parse(JSON.parse(url.searchParams.get('query') ?? 'null'))
      yield await remote.learningAsset(input.sessionId, input.id, input.hash, signal)
    } catch (error) { if (!signal.aborted) yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Material unavailable', {}) } }
  } }
}
