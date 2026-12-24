/** Student resource streams own current reads, stale failures, reconnect and awaited closure. */
import { createProfileResourceOwner } from './profile-resource.ts'
import { examProvider } from './exams-resource.ts'
import { mistakeProvider } from './mistakes-resource.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import type { ResourceProtocolMap } from '@deepseek-ai/dsh-client-ui-slots'
import type { RemoteStream, RemoteStreamOptions } from '@deepseek-ai/dsh-api-gateway/client'
import { RemoteStreamCarrierError } from '@deepseek-ai/dsh-api-gateway/client'
import { RemoteError, type RemoteResult, type RemoteStreamHandle, type TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@winterhuan/dsh-study/remote'
import { TYPERT_REMOTE } from '@winterhuan/dsh-study/remote'
import type { StudentSessionId, StudentQueryRequest, StudentQueryResult, StudentWatchFrame } from '../types.ts'
import type { KnowledgeReply, KnowledgeRequest } from '../knowledge/schema.ts'

/** Knowledge resource payload with lazily hydrated inline data-URL page assets. */
export type KnowledgeResource = KnowledgeReply & { images?: Record<string, string> }

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface ResourceProtocolMap {
    /** Current Student projection with explicit partial status and independent Session cut. */
    student: StudentQueryResult
    'student-knowledge': KnowledgeResource
  }
}
declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    'student/main-session-required': Record<string, never>
    'student/invalid-address': Record<string, never>
    'student/unavailable': Record<string, never>
    'student/invalid-records': Record<string, never>
  }
}
/** The generated stream and its native reconnect supervisor are the resource's transport seam. */
export interface StudentResourceRemote {
  readonly student: Pick<Context['remote']['student'], 'watch'>
  $stream<T>(options: RemoteStreamOptions<T>): RemoteStream<T>
}
/** Provider and awaited shutdown owned by one Client plugin. */
export interface StudentResourceOwner { provider: ResourceProvider<'student'>; dispose(): Promise<void> }

/** Address one shared query in a native Session; block and term identities remain in query data. */
export function studentResourceAddress(sessionId: StudentSessionId, request: StudentQueryRequest): string {
  return `dsh-resource://student/session/${encodeURIComponent(sessionId)}?query=${encodeURIComponent(JSON.stringify(request))}`
}

/** Exact revision addresses prevent a late page response from replacing another selection. */
export function knowledgeAddress(sessionId: StudentSessionId, request: KnowledgeRequest, refresh = 0): string {
  return `dsh-resource://student-knowledge/session/${encodeURIComponent(sessionId)}?query=${encodeURIComponent(JSON.stringify(request))}&refresh=${refresh}`
}

function parseSessionAddress(address: string, host: string): { sessionId: string; request: unknown } {
  const uri = new URL(address), parts = uri.pathname.split('/')
  if (uri.protocol !== 'dsh-resource:' || uri.hostname !== host || parts.length !== 3 || parts[1] !== 'session' || !parts[2] || uri.hash || uri.searchParams.getAll('query').length !== 1) throw new Error(`Invalid ${host} address.`)
  return { sessionId: decodeURIComponent(parts[2]), request: JSON.parse(uri.searchParams.get('query')!) }
}

/** Resource provider for textbook catalog, pages, and progressive inline asset hydration. */
export function knowledgeProvider(remote: Pick<Context['remote']['student'], 'knowledge'>): ResourceProvider<'student-knowledge'> {
  return {
    protocol: 'student-knowledge',
    async *open(address, { signal }) {
      try {
        signal.throwIfAborted()
        const input = TYPERT_REMOTE.methods['student/knowledge'].input({ strict: true }).create().parse(parseSessionAddress(address, 'student-knowledge'))
        const result = await remote.knowledge(input.sessionId, input.request, signal)
        signal.throwIfAborted()
        yield result
        if (result.ok && result.value.kind === 'page') {
          const value = result.value, images: Record<string, string> = {}
          for (const [index, asset] of (value.page.content?.assets ?? []).entries()) {
            signal.throwIfAborted()
            const picture = await remote.knowledge(input.sessionId, { kind: 'image', bookId: value.page.bookId, pageId: value.page.id, revision: value.page.revision, image: 'asset', index }, signal)
            signal.throwIfAborted()
            if (!picture.ok) { yield picture; return }
            if (picture.value.kind !== 'image') throw new Error('Unexpected image response.')
            const dataUrl = `data:${picture.value.mediaType};base64,${picture.value.data}`
            images[asset.path] = images[`../assets/${asset.path.split('/').at(-1)}`] = dataUrl
            yield { ok: true, value: { ...value, images: { ...images } } }
          }
        }
      } catch (error) {
        if (!signal.aborted) yield { ok: false, error: new RemoteError('student/unavailable', error instanceof Error ? error.message : 'Knowledge library unavailable.', {}) }
      }
    },
  }
}

/** Own every active reconnect-supervised stream until cancellation or Client plugin disposal settles. */
export function createStreamResourceOwner<K extends keyof ResourceProtocolMap, Input, Frame>(
  streamFactory: { $stream<T>(options: RemoteStreamOptions<T>): RemoteStream<T> },
  options: {
    protocol: K; name: string; disconnectedMessage: string; unavailableMessage: string; continueOnFrameAbort?: boolean
    parseAddress: (address: string) => { ok: true; input: Input } | { ok: false; result: RemoteResult<ResourceProtocolMap[K]> }
    openStream: (input: Input, signal: AbortSignal) => RemoteStreamHandle<Frame, never>
    mapFrame: (frame: Frame) => RemoteResult<ResourceProtocolMap[K]>
  },
): { provider: ResourceProvider<K>; dispose(): Promise<void> } {
  const streams = new Set<RemoteStream<Frame>>()
  let disposed = false
  return {
    provider: {
      protocol: options.protocol,
      async *open(address, { signal }): AsyncIterable<RemoteResult<ResourceProtocolMap[K]>> {
        if (signal.aborted || disposed) return
        const parsed = options.parseAddress(address)
        if (!parsed.ok) { yield parsed.result; return }
        let carrier = Promise.withResolvers<Error>()
        const stream = streamFactory.$stream<Frame>({
          name: options.name,
          open: generationSignal => options.openStream(parsed.input, AbortSignal.any([signal, generationSignal])),
          ended: () => new RemoteStreamCarrierError(options.disconnectedMessage),
          carrierFailed: error => carrier.resolve(error),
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
            if (item.signal.aborted) { if (options.continueOnFrameAbort) continue; return }
            item.accept()
            yield options.mapFrame(item.value)
          }
        } catch (error) {
          if (!signal.aborted && !disposed) yield { ok: false, error: error instanceof RemoteError ? error : new RemoteError('student/unavailable', error instanceof Error ? error.message : options.unavailableMessage, {}) }
        } finally { signal.removeEventListener('abort', abort); await stream.dispose(); await pending.catch(() => {}); streams.delete(stream) }
      },
    },
    async dispose() { disposed = true; await Promise.all([...streams].map(stream => stream.dispose())) },
  }
}

/** Follow generated Host snapshots through the native reconnect supervisor. */
export function createStudentResourceOwner(remote: StudentResourceRemote): StudentResourceOwner {
  return createStreamResourceOwner(remote, {
    protocol: 'student', name: 'Student resource',
    disconnectedMessage: 'Student resource stream ended before cancellation.',
    unavailableMessage: 'Student resource disconnected.',
    parseAddress(address) {
      try { return { ok: true, input: TYPERT_REMOTE.methods['student/query'].input({ strict: true }).create().parse(parseSessionAddress(address, 'student')) } }
      catch { return { ok: false, result: { ok: false, error: new RemoteError('student/invalid-address', 'Invalid Student resource address.', {}) } } }
    },
    openStream: (input, signal) => remote.student.watch(input.sessionId, input.request, signal),
    mapFrame(frame: StudentWatchFrame) {
      if (frame.kind === 'failure') return { ok: false, error: new RemoteError(frame.reason === 'main-session-required' ? 'student/main-session-required' : 'student/unavailable', frame.message, {}) }
      const { value } = frame
      if (value.status !== 'valid' && value.status !== 'missing') return { ok: false, error: new RemoteError(value.status === 'invalid' ? 'student/invalid-records' : 'student/unavailable', value.issues?.[0]?.correction ?? 'Current Student files are unavailable.', {}) }
      return { ok: true, value }
    },
  })
}

/** Mount the generated namespace and register its providers under one awaited Client lifetime. */
export async function mountStudentResource(ctx: Context, contribution: TypertRemoteContribution = TYPERT_REMOTE): Promise<void> {
  const remoteDispose = await ctx.remote.$mount(contribution)
  ctx.effect(() => remoteDispose, 'student: remote namespace')
  ctx.inject(['remote.student', 'remote.studentProfile'], scope => {
    const mountOwned = <K extends keyof ResourceProtocolMap>(owner: { provider: ResourceProvider<K>; dispose(): Promise<void> }, label: string) => {
      const release = scope.resources.register(owner.provider)
      scope.effect(() => async () => { release(); await owner.dispose() }, label)
    }
    mountOwned(createProfileResourceOwner(scope.remote), 'student: learning profile resource')
    scope.effect(() => scope.resources.register(examProvider(scope.remote.student)), 'student: exam resources')
    scope.effect(() => scope.resources.register(mistakeProvider(scope.remote.student)), 'student: mistakes resource')
    scope.effect(() => scope.resources.register(knowledgeProvider(scope.remote.student)), 'student: knowledge resource')
    mountOwned(createStudentResourceOwner({ student: scope.remote.student, $stream: options => scope.remote.$stream(options) }), 'student: resource transport')
  })
}
