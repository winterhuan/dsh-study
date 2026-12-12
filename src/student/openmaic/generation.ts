/** Durable generation transport identity is separate from agent-authored learning files. */
import sharp from 'sharp'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { COURSE_REQUIREMENT_LIMIT } from '../openmaic.ts'
export { COURSE_REQUIREMENT_LIMIT } from '../openmaic.ts'
import { boundedOpenmaicOperation, OpenmaicConnection, OpenmaicError } from './connection.ts'
const id = z.string().min(1).max(200)
/** Generation and continuation input with stable Student activity ownership. */
export const generationRequestSchema = z.object({ learnerId: id, termId: id, blockId: id, material: z.object({ filename: z.string().min(1).max(200), text: z.string().min(1), images: z.array(z.object({ filename: z.string().min(1).max(200), data: z.string().min(1) })).max(20).optional(), audio: z.array(z.object({ filename: z.string().min(1).max(200), mediaType: z.enum(['audio/mp4', 'audio/mpeg', 'audio/wav']), data: z.string().min(1) })).max(3).optional() }).optional(), jobId: id.optional(), requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT).optional(), retry: z.object({ elementId: id.optional() }).strict().optional() }).strict()
/** Generation input; a continuation does not need to resend the requirement. */
export type OpenmaicGenerationRequest = z.infer<typeof generationRequestSchema>
const jobSchema = z.object({ learnerId: id, termId: id, blockId: id, learnerKey: id, baseUrl: z.string(), requirementHash: z.string(), status: z.enum(['starting', 'generating', 'ready', 'failed']), jobId: id.optional(), pollUrl: z.string().optional(), classroomId: id.optional(), url: z.string().optional(), warning: z.string().optional(), error: z.string().optional(), retryable: z.boolean().optional(), pendingRetry: z.object({ commandId: id, elementId: id.optional() }).optional() }).strict()
/** Protected Host transport storage; values never count as learning evidence. */
export interface OpenmaicJobStore { load(owner: OpenmaicGenerationRequest): Promise<unknown>; save(owner: OpenmaicGenerationRequest, value: unknown): Promise<void> }
/** Safe generation metadata ready for native tool logging and agent-authored lesson files. */
export interface OpenmaicGenerationResult { status: 'generating' | 'ready' | 'failed'; jobId: string; pollUrl: string; base: string; learnerId: string; termId: string; blockId: string; learnerKey: string; classroomId?: string; url?: string; warning?: string; error?: string; retryable: boolean }
function object(value: unknown): Record<string, unknown> { const parsed = z.record(z.string(), z.unknown()).safeParse(value); if (!parsed.success) throw new OpenmaicError('invalid-response'); return parsed.data }
function pollingUrl(value: string, jobId: string, base: string): string {
  let poll: URL
  try { poll = new URL(value, base) } catch { throw new OpenmaicError('unsafe-origin') }
  if (!['http:', 'https:'].includes(poll.protocol) || poll.origin !== new URL(base).origin || poll.pathname !== `/api/generate-classroom/${encodeURIComponent(jobId)}` || poll.search || poll.hash || poll.username || poll.password) throw new OpenmaicError('unsafe-origin')
  return poll.href
}
/** Submit once per activity; subsequent calls poll the durably retained official job. */
export class OpenmaicGeneration {
  private readonly running = new Map<string, Promise<OpenmaicGenerationResult>>()
  constructor(private readonly connection: OpenmaicConnection, private readonly jobs: OpenmaicJobStore) {}
  /**
   * Return structured job identity promptly; a missing result never causes a new submission.
   * @param input - Stable Student ownership and initial requirement or original job identity.
   * @param signal - Cancel local waiting; an accepted job remains durable and is not canceled remotely.
   * @returns Safe generation state from the same durable official job.
   */
  async run(input: OpenmaicGenerationRequest, signal: AbortSignal): Promise<OpenmaicGenerationResult> {
    const request = generationRequestSchema.parse(input)
    return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, signal => this.resume(request, signal))
  }
  /** Poll only a previously retained job; this entry can never submit a classroom.
   * @param input - Original academic owner and optional job ID.
   * @param signal - Cancels the status read.
   * @returns Existing generation metadata or a recoverable unknown/missing error.
   */
  async poll(input: Pick<OpenmaicGenerationRequest, 'learnerId' | 'termId' | 'blockId' | 'jobId'>, signal: AbortSignal): Promise<OpenmaicGenerationResult> {
    const saved = jobSchema.safeParse(await this.jobs.load(input))
    if (!saved.success || !saved.data.jobId) throw new OpenmaicError('generation-unknown')
    return this.run({ ...input, jobId: input.jobId ?? saved.data.jobId }, signal)
  }
  private async resume(request: OpenmaicGenerationRequest, signal: AbortSignal): Promise<OpenmaicGenerationResult> {
    const key = JSON.stringify([request.learnerId, request.termId, request.blockId])
    const existing = this.running.get(key)
    if (existing) return existing
    const work = this.perform(request, signal)
    this.running.set(key, work)
    try { return await work } finally { if (this.running.get(key) === work) this.running.delete(key) }
  }
  /**
   * Verify the protected original job without polling or creating another classroom.
   * @param owner - Explicit original Student learner, term and block.
   * @param classroomId - Saved official classroom identity.
   * @param signal - Cancellation for same-account verification.
   * @returns Whether the protected ready job owns this exact classroom.
   */
  async verify(owner: Pick<OpenmaicGenerationRequest, 'learnerId' | 'termId' | 'blockId'>, classroomId: string, signal: AbortSignal): Promise<boolean> {
    const identity = await this.connection.identity(signal)
    const job = jobSchema.safeParse(await this.jobs.load(owner))
    return job.success && job.data.status === 'ready' && job.data.classroomId === classroomId && job.data.baseUrl === identity.baseUrl && job.data.learnerKey === identity.learnerKey && job.data.learnerId === owner.learnerId && job.data.termId === owner.termId && job.data.blockId === owner.blockId
  }
  private async perform(request: OpenmaicGenerationRequest, signal: AbortSignal): Promise<OpenmaicGenerationResult> {
    const identity = await this.connection.identity(signal)
    const saved = await this.jobs.load(request)
    let job: z.infer<typeof jobSchema>
    const failed = jobSchema.safeParse(saved)
    const retryRefusedSubmission = request.material && request.requirement && failed.success && failed.data.status === 'failed' && !failed.data.jobId && failed.data.learnerId === request.learnerId && failed.data.termId === request.termId && failed.data.blockId === request.blockId && failed.data.learnerKey === identity.learnerKey && failed.data.baseUrl === identity.baseUrl
    if (saved !== undefined && !retryRefusedSubmission) {
      const parsed = jobSchema.safeParse(saved)
      if (!parsed.success) throw new OpenmaicError('invalid-response')
      job = parsed.data
      if (job.baseUrl !== identity.baseUrl || job.learnerKey !== identity.learnerKey || job.learnerId !== request.learnerId || job.termId !== request.termId || job.blockId !== request.blockId || request.jobId && request.jobId !== job.jobId) throw new OpenmaicError('identity-changed')
      if (request.requirement && createHash('sha256').update(request.requirement).digest('hex') !== job.requirementHash) throw new OpenmaicError('identity-changed')
      if (!job.jobId || !job.pollUrl) throw new OpenmaicError('generation-unknown')
      job.pollUrl = pollingUrl(job.pollUrl, job.jobId, identity.baseUrl)
    } else {
      if (request.jobId || request.retry) throw new OpenmaicError('identity-changed')
      if (!request.requirement) throw new OpenmaicError('invalid-response')
      job = { learnerId: request.learnerId, termId: request.termId, blockId: request.blockId, learnerKey: identity.learnerKey, baseUrl: identity.baseUrl, requirementHash: createHash('sha256').update(request.requirement).digest('hex'), status: 'starting' }
      await this.connection.prepareGeneration(signal)
      const material = request.material
      const attachment = material && z.object({ materialId: id }).parse(await this.connection.request('/api/materials', { method: 'POST', headers: { 'content-type': 'text/markdown', 'x-material-filename': encodeURIComponent(material.filename), 'x-request-id': request.blockId }, body: material.text }, signal))
      const materialIds = attachment ? [attachment.materialId] : []
      const audio = material?.audio ?? []
      for (const recording of audio) {
        const uploaded = z.object({ materialId: id }).parse(await this.connection.request('/api/materials', { method: 'POST', headers: { 'content-type': recording.mediaType, 'x-material-filename': encodeURIComponent(recording.filename), 'x-request-id': request.blockId }, body: Buffer.from(recording.data, 'base64') }, signal))
        materialIds.push(uploaded.materialId)
      }
      const images = material?.images ?? []
      // The provider accepts five materials, including the text and original recordings.
      const groupSize = Math.max(1, Math.ceil(images.length / Math.max(1, 5 - materialIds.length)))
      for (let first = 0; first < images.length; first += groupSize) {
        const pages = images.slice(first, first + groupSize)
        const buffers = pages.map(page => Buffer.from(page.data, 'base64'))
        const image = pages[0]!
        const filename = pages.length === 1 ? image.filename : pages.map(page => page.filename.replace(/\.webp$/u, '')).join('_') + '.webp'
        let bytes: Buffer<ArrayBuffer>
        if (pages.length === 1) {
          const single = buffers[0]!
          const meta = await sharp(single).rotate().metadata().catch(() => undefined)
          const w = meta?.width ?? 0, h = meta?.height ?? 0
          bytes = w > 16000 || h > 16000
            ? Buffer.from(await sharp(single).rotate().resize({ width: 16000, height: 16000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 }).toBuffer())
            : single
        } else {
          // WebP dimensions cap at 16,383 px in both axes; orient and scale oversized groups before joining.
          const upright = await Promise.all(buffers.map(async buf => {
            const { data, info } = await sharp(buf).rotate().toBuffer({ resolveWithObject: true })
            return { data, width: info.width, height: info.height }
          }))
          const totalHeight = upright.reduce((sum, item) => sum + item.height, 0)
          const maxWidth = upright.reduce((max, item) => Math.max(max, item.width), 0)
          const scale = Math.min(1, totalHeight > 16000 ? 16000 / totalHeight : 1, maxWidth > 16000 ? 16000 / maxWidth : 1)
          const joined = scale < 1
            ? await Promise.all(upright.map(item => sharp(item.data).resize({ width: Math.max(1, Math.floor(item.width * scale)), height: Math.max(1, Math.floor(item.height * scale)), fit: 'inside', withoutEnlargement: true }).toBuffer()))
            : upright.map(item => item.data)
          bytes = Buffer.from(await sharp(joined, { join: { across: 1, background: 'white' } }).webp({ quality: 90 }).toBuffer())
        }
        const uploaded = z.object({ materialId: id }).parse(await this.connection.request('/api/materials', { method: 'POST', headers: { 'content-type': 'image/webp', 'x-material-filename': encodeURIComponent(filename), 'x-request-id': request.blockId }, body: bytes }, signal))
        materialIds.push(uploaded.materialId)
      }
      await this.jobs.save(request, job)
      const submitted = object(await this.connection.request('/api/generate-classroom', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requirement: request.requirement, ...(materialIds.length ? { materialIds } : {}) }) }, signal).catch(async error => {
        // A definite refusal can be retried; a lost response may already have created a classroom.
        if (error instanceof OpenmaicError && [400, 401, 403, 404, 413, 415, 422, 429].includes(error.status ?? 0)) await this.jobs.save(request, { ...job, status: 'failed' })
        throw error
      }))
      if (typeof submitted.jobId !== 'string' || !submitted.jobId || typeof submitted.pollUrl !== 'string') throw new OpenmaicError('invalid-response')
      const poll = pollingUrl(submitted.pollUrl, submitted.jobId, identity.baseUrl)
      job = { ...job, status: 'generating', jobId: submitted.jobId, pollUrl: poll }
      await this.jobs.save(request, job)
      return this.result(job)
    }
    if (request.retry) {
      const { elementId } = request.retry
      const previous = job.pendingRetry
      if (previous && previous.elementId !== elementId) throw new Error('Resume the pending retry before choosing another element.')
      const commandId = previous?.commandId ?? randomUUID()
      job.pendingRetry = { elementId, commandId }
      await this.jobs.save(request, job)
      try {
        await this.connection.request(`/api/generation-runs/${encodeURIComponent(job.jobId!)}/retry`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ commandId, ...(elementId ? { media: { elementId } } : {}) }),
        }, signal)
      } catch (error) {
        if (error instanceof OpenmaicError && error.status && error.status < 500) {
          delete job.pendingRetry
          await this.jobs.save(request, job)
        }
        throw error
      }
      delete job.pendingRetry
      await this.jobs.save(request, job)
    }
    let response: Record<string, unknown>
    try {
      response = object(await this.connection.request(job.pollUrl!, {}, signal))
    } catch (error) {
      if (!(error instanceof OpenmaicError) || error.status !== 404) throw error
      response = { status: 'failed', error: `Job ${job.jobId} was not found for this account (404).` }
    }
    if (response.jobId !== undefined && response.jobId !== job.jobId) throw new OpenmaicError('identity-changed')
    if (response.status === 'succeeded') {
      const result = object(response.result)
      if (typeof result.classroomId !== 'string' || !result.classroomId) throw new OpenmaicError('invalid-response')
      const expected = new URL(`/classroom/${encodeURIComponent(result.classroomId)}`, identity.baseUrl)
      const url = typeof result.url === 'string' ? new URL(result.url, identity.baseUrl) : expected
      if (url.origin !== expected.origin || url.pathname !== expected.pathname || url.username || url.password || url.search || url.hash) throw new OpenmaicError('unsafe-origin')
      job = { ...job, status: 'ready', classroomId: result.classroomId, url: url.href, warning: typeof result.warning === 'string' ? result.warning : undefined, error: undefined, retryable: false }
    } else if (response.status === 'failed') {
      job = { ...job, status: 'failed', error: typeof response.error === 'string' ? response.error : 'OpenMAIC generation failed.', retryable: response.runState === 'paused' && response.retryable === true }
    } else if (!['queued', 'running', 'pending', 'generating', 'awaiting_outline_confirmation'].includes(String(response.status))) throw new OpenmaicError('invalid-response')
    else job = { ...job, status: 'generating', warning: undefined, error: undefined, retryable: false }
    await this.jobs.save(request, job)
    return this.result(job)
  }
  private result(job: z.infer<typeof jobSchema>): OpenmaicGenerationResult {
    if (!job.jobId || !job.pollUrl || job.status === 'starting') throw new OpenmaicError('generation-unknown')
    return { status: job.status, jobId: job.jobId, pollUrl: job.pollUrl, base: job.baseUrl, learnerId: job.learnerId, termId: job.termId, blockId: job.blockId, learnerKey: job.learnerKey, ...(job.classroomId ? { classroomId: job.classroomId } : {}), ...(job.url ? { url: job.url } : {}), ...(job.warning ? { warning: job.warning } : {}), ...(job.error ? { error: job.error } : {}), retryable: job.retryable === true }
  }
}
