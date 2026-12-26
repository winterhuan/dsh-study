/** Native resources own bounded mistake refreshes and image reads. */
import type { Context } from '@deepseek-ai/cordis'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import type { StudentSessionId, MistakeRow, MistakeLink } from '../types.ts'
import { pollWhileVisible } from './polling-resource.ts'
import { mistakeReplySchema } from '../mistakes/schema.ts'

/** Resource payload for student mistake notebook rows and on-demand page/photo images. */
export interface MistakeResource { rows: MistakeRow[]; links: MistakeLink[]; image?: { data: string; mediaType: string } }
type MistakeRemoteResult = { ok: true; value: Pick<import('../mistakes/schema.ts').MistakeReply, 'rows' | 'cursor' | 'more'> } | Extract<Awaited<ReturnType<Context['remote']['student']['mistakes']>>, { ok: false }>
declare module '@deepseek-ai/dsh-client-ui-slots' { interface ResourceProtocolMap { 'student-mistakes': MistakeResource } }
type MistakeImageRequest = { batchId: string; pageId: string; preview?: string } | { examAttemptId: string; photoId: string }

/** Build a resource address for reading mistake rows or a single mistake/exam photo. */
export function mistakeAddress(session: StudentSessionId, refresh = 0, image?: MistakeImageRequest) {
  return `dsh-resource://student-mistakes/${encodeURIComponent(session)}?refresh=${refresh}&image=${encodeURIComponent(JSON.stringify(image ?? null))}`
}

/** Create the visibility-aware incremental resource provider for student mistakes. */
export function mistakeProvider(remote: Pick<Context['remote']['student'], 'mistakes' | 'mistakeImage' | 'mistakePreview' | 'examImage'>): ResourceProvider<'student-mistakes'> {
  return { protocol: 'student-mistakes', async *open(address, { signal }) {
    try {
      const url = new URL(address)
      if (url.protocol !== 'dsh-resource:' || url.hostname !== 'student-mistakes' || url.pathname.split('/').length !== 2) throw new Error('Invalid mistake resource address')
      const session = decodeURIComponent(url.pathname.slice(1)) as StudentSessionId
      const image: MistakeImageRequest | null = JSON.parse(url.searchParams.get('image') ?? 'null')
      if (image) {
        const result = 'examAttemptId' in image ? await remote.examImage(session, image.examAttemptId, image.photoId, signal)
          : image.preview ? await remote.mistakePreview(session, image.batchId, image.pageId, image.preview, signal)
            : await remote.mistakeImage(session, image.batchId, image.pageId, signal)
        yield result.ok ? { ok: true, value: { rows: [], links: [], image: result.value } } : result
        return
      }
      const rows = new Map<string, MistakeRow>()
      let cursor = 0
      let version = 0
      yield* pollWhileVisible<MistakeResource>({
        intervalMs: 5000,
        retryBaseMs: 3000,
        signal,
        unavailableMessage: 'Mistakes unavailable',
        fingerprint: () => String(version),
        async poll() {
          let more = true
          while (more) {
            const wire = await remote.mistakes(session, { action: 'changes', after: cursor }, signal)
            const result: MistakeRemoteResult = wire.ok ? { ok: true, value: mistakeReplySchema.parse(wire.value) } : wire
            if (signal.aborted || !result.ok) return result.ok ? { ok: true, value: { rows: [], links: [] } } : result
            if (result.value.rows.length > 0) version += 1
            for (const row of result.value.rows) { if (row.value) rows.set(row.key, row); else rows.delete(row.key) }
            cursor = result.value.cursor; more = result.value.more
          }
          return { ok: true, value: { rows: [...rows.values()], links: [] } }
        },
      })
    } catch (error) { if (!signal.aborted) yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Mistakes unavailable', {}) } }
  } }
}
