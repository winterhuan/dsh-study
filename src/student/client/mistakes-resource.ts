/** Native resources own bounded mistake refreshes and image reads. */
import type { Context } from '@deepseek-ai/cordis'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import type { StudentSessionId, MistakeRow, MistakeLink } from '../types.ts'
export interface MistakeResource { rows: MistakeRow[]; links: MistakeLink[]; image?: { data: string; mediaType: string } }
declare module '@deepseek-ai/dsh-client-ui-slots' { interface ResourceProtocolMap { 'student-mistakes': MistakeResource } }
export function mistakeAddress(session: StudentSessionId, refresh = 0, image?: { batchId: string; pageId: string }) {
  return `dsh-resource://student-mistakes/${encodeURIComponent(session)}?refresh=${refresh}&image=${encodeURIComponent(JSON.stringify(image ?? null))}`
}
export function mistakeProvider(remote: Pick<Context['remote']['student'], 'mistakes' | 'mistakeImage'>): ResourceProvider<'student-mistakes'> {
  return { protocol: 'student-mistakes', async *open(address, { signal }) {
    try {
      const url = new URL(address)
      if (url.protocol !== 'dsh-resource:' || url.hostname !== 'student-mistakes' || url.pathname.split('/').length !== 2) throw new Error('Invalid mistake resource address')
      const session = decodeURIComponent(url.pathname.slice(1)) as StudentSessionId
      const image: { batchId: string; pageId: string } | null = JSON.parse(url.searchParams.get('image') ?? 'null')
      if (image) {
        const result = await remote.mistakeImage(session, image.batchId, image.pageId, signal)
        yield result.ok ? { ok: true, value: { rows: [], links: [], image: result.value } } : result
        return
      }
      const rows = new Map<string, MistakeRow>()
      let cursor = 0
      while (!signal.aborted) {
        let more = true
        while (more) {
          const result = await remote.mistakes(session, { action: 'changes', after: cursor }, signal)
          if (!result.ok) { yield result; return }
          for (const row of result.value.rows) { if (row.value) rows.set(row.key, row); else rows.delete(row.key) }
          cursor = result.value.cursor; more = result.value.more
        }
        const links: MistakeLink[] = []
        let linksMore = true, after = 0
        while (linksMore) {
          const result = await remote.mistakes(session, { action: 'links', after }, signal)
          if (!result.ok) { yield result; return }
          links.push(...result.value.links ?? []); after = result.value.linksCursor ?? 0; linksMore = result.value.linksMore ?? false
        }
        yield { ok: true, value: { rows: [...rows.values()], links } }
        await new Promise<void>(resolve => {
          const end = () => { clearTimeout(timer); signal.removeEventListener('abort', end); resolve() }
          const timer = setTimeout(end, 5000)
          signal.addEventListener('abort', end, { once: true })
          if (signal.aborted) end()
        })
      }
    } catch (error) { if (!signal.aborted) yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Mistakes unavailable', {}) } }
  } }
}
