/** Exam reads share the native resource lifecycle; no mutation is encoded in an address. */
import type { Context } from '@deepseek-ai/cordis'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { brandString } from '@deepseek-ai/dsh-brand'
import { z } from 'zod'
import type { StudentSessionId } from '../types.ts'
import type { ExamAttemptView, ExamPaperCard, ExamVersionReceipt } from '../exams/schema.ts'
import { pollWhileVisible } from './polling-resource.ts'

export interface ExamResource { papers?: ExamPaperCard[]; attempts?: ExamAttemptView[]; workspaceId?: string; version?: ExamVersionReceipt; attempt?: ExamAttemptView; image?: { data: string; mediaType: string } }
const querySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('list') }), z.object({ kind: z.literal('version'), id: z.string() }),
  z.object({ kind: z.literal('attempt'), id: z.string() }), z.object({ kind: z.literal('image'), id: z.string(), photoId: z.string() }),
])
type Query = z.infer<typeof querySchema>
declare module '@deepseek-ai/dsh-client-ui-slots' { interface ResourceProtocolMap { 'student-exams': ExamResource } }
/** Address one authorized paper, attempt or retained image. */
export function examAddress(session: StudentSessionId, query: Query, refresh = 0): string {
  return `dsh-resource://student-exams/${encodeURIComponent(session)}?query=${encodeURIComponent(JSON.stringify(query))}&refresh=${refresh}`
}
/** Poll records while visible, skipping duplicate yields and reusing immutable version receipts. */
export function examProvider(remote: Pick<Context['remote']['student'], 'exams' | 'examImage'>): ResourceProvider<'student-exams'> {
  return { protocol: 'student-exams', async *open(address, { signal }) {
    try {
      const url = new URL(address)
      if (url.protocol !== 'dsh-resource:' || url.hostname !== 'student-exams' || url.pathname.split('/').length !== 2) throw new Error('Invalid exam address')
      const session = brandString<StudentSessionId>(decodeURIComponent(url.pathname.slice(1))), query = querySchema.parse(JSON.parse(url.searchParams.get('query') ?? '{}'))
      if (query.kind === 'image') {
        const result = await remote.examImage(session, query.id, query.photoId, signal)
        if (!signal.aborted) yield result.ok ? { ok: true, value: { image: result.value } } : result
        return
      }
      if (query.kind === 'version') {
        const result = await remote.exams(session, { action: 'get-version', versionId: query.id }, signal)
        if (!signal.aborted) yield result.ok && 'version' in result.value ? { ok: true, value: { version: result.value } } : result.ok ? { ok: false, error: new RemoteError('student/unavailable', 'Exams unavailable', {}) } : result
        return
      }
      let cachedVersion: ExamVersionReceipt | undefined
      for await (const frame of pollWhileVisible<ExamResource>({
        intervalMs: 3000,
        signal,
        unavailableMessage: 'Exams unavailable',
        poll: async () => {
          const result = await remote.exams(session, query.kind === 'list' ? { action: 'list' } : { action: 'get-attempt', attemptId: query.id }, signal)
          if (!result.ok) return result
          if ('papers' in result.value) return { ok: true, value: result.value }
          if ('answers' in result.value) {
            if (!cachedVersion || cachedVersion.versionId !== result.value.versionId) {
              const version = await remote.exams(session, { action: 'get-version', versionId: result.value.versionId }, signal)
              if (!version.ok) return version
              if ('version' in version.value) cachedVersion = version.value
            }
            if (cachedVersion) return { ok: true, value: { attempt: result.value, version: cachedVersion } }
          }
          return { ok: false, error: new RemoteError('student/unavailable', 'Exams unavailable', {}) }
        },
      })) {
        yield frame
      }
    } catch (error) { if (!signal.aborted) yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Exams unavailable', {}) } }
  } }
}
