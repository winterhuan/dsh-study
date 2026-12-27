/** Bounded Jev reviews with a workspace-wide cumulative reservation ledger. */
import { createHash } from 'node:crypto'
import { z } from 'zod'
import sharp from 'sharp'
import { fromMarkdown } from 'mdast-util-from-markdown'
import type { TextbookStore } from './store.ts'
import { reviewTransport } from './review-network.ts'

export const REVIEW_MODEL = 'jev-1.14.0'
export const REVIEW_THRESHOLD = 0.7
const price = 0.042 / 1_000_000
export const REVIEW_RESERVE = 65_536 * price
export const digest = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')
const responseSchema = z.object({ model: z.literal(REVIEW_MODEL), usage: z.object({ input_tokens: z.number().int().min(0).max(65_536) }), answers: z.record(z.string(), z.object({ type: z.literal('noul'), noul: z.number().min(0).max(1) })) })
const ledgerSchema = z.object({ spent: z.number().nonnegative(), requests: z.record(z.string(), z.object({ job: z.string(), state: z.enum(['pending', 'done']), response: responseSchema.optional() })) })
export type ReviewRequest = { model: typeof REVIEW_MODEL; state: unknown; questions: Record<string, { type: 'noul'; instructions: unknown; criteria: { true: string; false: string } }>; assets?: Record<string, { type: 'image'; format: 'jpg'; data_base64: string }> }
export const question = (instructions: unknown) => ({ type: 'noul' as const, instructions, criteria: { true: 'The supplied source supports the statement completely.', false: 'The source contradicts the statement or is insufficient to verify it.' } })
export class ProcessingError extends Error {
  constructor(readonly state: 'budget' | 'uncertain' | 'needs-correction' | 'stale' | 'failed', message: string, readonly feedback?: string) { super(message) }
}

/** Source text blocks for literal comparison; the full draft remains in completeness and uncertainty reviews.
 * @param markdown - saved transcription, including retained image references and proofreading markers.
 * @param images - saved image URLs mapped to review asset references for inline symbols.
 * @returns bounded text blocks with inline images retained and layout-only nodes excluded.
 */
export function transcriptionBlocks(markdown: string, images: Record<string, string> = {}): string[] {
  const excluded: { start: number; end: number; replacement: string }[] = []
  function visit(node: ReturnType<typeof fromMarkdown>['children'][number]) {
    if (node.type === 'image' || node.type === 'thematicBreak') excluded.push({ start: node.position!.start.offset!, end: node.position!.end.offset!, replacement: node.type === 'image' && images[node.url] ? ` ${images[node.url]} ` : '' })
    if ('children' in node) for (const child of node.children) visit(child)
  }
  for (const node of fromMarkdown(markdown).children) visit(node)
  for (const span of excluded.reverse()) markdown = markdown.slice(0, span.start) + span.replacement + markdown.slice(span.end)
  return markdown.replaceAll('[待核对]', '').split(/\n+/u)
    .filter(line => {
      for (const image of Object.values(images)) line = line.replaceAll(image, '')
      return line.trim() && !/^\s*(?:\|\s*){2,}$/u.test(line) && !/^\s*(?:>\s*)+$/u.test(line) && !/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/u.test(line)
    })
    .flatMap(line => line.match(/.{1,599}(?:\s|$)|.{1,600}/gu) ?? [])
}

/** Normalize defect questions to acceptance scores; missing answers can never pass a review. */
export function reviewScores(request: ReviewRequest, input: unknown) {
  const response = responseSchema.parse(input)
  const values = Object.fromEntries(Object.keys(request.questions).map(key => {
    const answer = response.answers[key]
    if (!answer) throw new Error(`Missing review answer: ${key}`)
    return [key, key.startsWith('missing_') ? 1 - answer.noul : answer.noul]
  }))
  if (!Object.keys(values).length) throw new Error('Empty review')
  return { response, values }
}

function trimLedger(ledger: z.infer<typeof ledgerSchema>, keepId: string): void {
  const limit = 1_500_000
  let total = Buffer.byteLength(JSON.stringify(ledger))
  if (total <= limit) return
  for (const [key, entry] of Object.entries(ledger.requests)) {
    if (key === keepId || entry.state !== 'done') continue
    const entryBytes = Buffer.byteLength(JSON.stringify(entry)) + key.length + 6
    delete ledger.requests[key]
    total -= entryBytes
    if (total <= limit) break
  }
}

/** Reserve before dispatch; retry attempts retain uncertain charges and reuse completed reviews. */
export function createTextbookReviewer(store: TextbookStore, options: { budget: number; job: string; retryUncertain: boolean; signal: AbortSignal; apiKey: string; baseUrl?: string | undefined; proxyUrl?: string | undefined; fetch?: typeof fetch }) {
  const endpoint = `${(options.baseUrl ?? 'https://api.typesafe.ai').replace(/\/+$/u, '')}/v1/systemone`
  return async (request: ReviewRequest) => {
    options.signal.throwIfAborted()
    const body = JSON.stringify(request), id = digest(body), path = '.study/textbooks/.review/ledger.json'
    if (Buffer.byteLength(body) > 32 * 1024 * 1024) throw new ProcessingError('failed', '审核请求超过大小限制，请减少配图或正文。')
    const old = await store.record(path, ledgerSchema.parse)
    const ledger = old.value ?? { spent: 0, requests: {} }
    const cached = ledger.requests[id]
    if (cached?.state === 'done' && cached.response) return { id, scores: reviewScores(request, cached.response).values }
    if (cached && (!options.retryUncertain || cached.job === options.job)) throw new ProcessingError('uncertain', '上次审核请求可能已计费。请明确选择重试未返回的请求。')
    if (!options.apiKey) throw new ProcessingError('failed', '请在 Study 插件配置中填写 Jev API Key，或设置服务端 TYPESAFE_API_KEY。')
    if (!Number.isFinite(options.budget) || ledger.spent + REVIEW_RESERVE > options.budget) throw new ProcessingError('budget', '工作区累计审核预算不足，请调整 reviewBudgetUsd 后重试。')
    let send
    try { send = options.fetch ?? reviewTransport(endpoint, options.proxyUrl) }
    catch { throw new ProcessingError('failed', '请检查 Jev 服务地址和代理地址（jevProxyUrl），代理须为不含凭据的 HTTP(S) 根地址。') }
    ledger.spent += REVIEW_RESERVE
    ledger.requests[id] = { state: 'pending', job: options.job }
    trimLedger(ledger, id)
    await store.saveRecord(path, ledger, old.observed)
    try {
      const reply = await send(endpoint, {
        method: 'POST', headers: { Authorization: `Bearer ${options.apiKey}`, 'Content-Type': 'application/json', 'TypeSafe-Danger-Zone-Images': 'true' },
        body, signal: AbortSignal.any([options.signal, AbortSignal.timeout(120_000)]), redirect: 'error',
      })
      if (!reply.ok) {
        const hint = reply.status === 401 ? 'Jev API Key（jevApiKey 或 TYPESAFE_API_KEY）' : '服务网络与代理配置（jevProxyUrl）'
        throw new ProcessingError('uncertain', `审核服务返回 HTTP ${reply.status}，请检查${hint}；已保留费用预留。`)
      }
      const { response, values } = reviewScores(request, await reply.json())
      const latest = await store.record(path, ledgerSchema.parse)
      if (latest.value?.requests[id]?.job !== options.job || latest.value.requests[id]?.state !== 'pending') throw new Error('Review reservation changed')
      latest.value.spent = Math.max(0, latest.value.spent + response.usage.input_tokens * price - REVIEW_RESERVE)
      latest.value.requests[id] = { state: 'done', job: options.job, response }
      trimLedger(latest.value, id)
      await store.saveRecord(path, latest.value, latest.observed)
      return { id, scores: values }
    } catch (error) {
      if (error instanceof ProcessingError) throw error
      throw new ProcessingError('uncertain', '审核没有返回可验证的完整结果，已保留费用预留；重试可能再次计费。')
    }
  }
}

/** Upright baseline JPEG within the review API's image bounds, including narrow crops. */
export async function reviewImage(bytes: Buffer) {
  const resized = await sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().resize({ width: 1568, height: 1568, fit: 'inside', withoutEnlargement: true }).toBuffer({ resolveWithObject: true })
  return sharp(resized.data).extend({ top: 0, left: 0, bottom: Math.max(0, 280 - resized.info.height), right: Math.max(0, 280 - resized.info.width), background: '#fff' }).jpeg({ quality: 92, progressive: false }).toBuffer()
}
