/** Bounded in-memory background prefetcher for mistake transfer variants using the optional fast model. */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { z } from 'zod'
import { resolveFastOrMainModel } from '../fast-model/service.ts'
import type { Mistake } from '../mistakes/schema.ts'
import { assist } from '../tutoring/assist.ts'
import { practiceCheckKindSchema, prefetchedVariantSchema, type PrefetchedVariant } from './schema.ts'
import { mathDiagramSchema } from '../exams/schema.ts'

const MAX_CACHE_ENTRIES = 32
const CACHE_TTL_MS = 15 * 60 * 1000

interface CacheEntry {
  variant: PrefetchedVariant
  expiresAt: number
}

interface InflightEntry {
  controller: AbortController
  promise: Promise<PrefetchedVariant | null>
  waiters: number
  settled: boolean
}

type MistakePracticeSource = Pick<Mistake, 'id' | 'number' | 'stem' | 'reference' | 'errorTags' | 'note'>

interface PrefetchInput {
  workspace: string
  mistake: MistakePracticeSource
  revision: number
  subject: 'chinese' | 'math' | 'english' | 'other'
  learnerGrade?: string
  timeoutMs: number
}

function cacheKey(workspace: string, mistakeId: string, revision: number): string {
  return JSON.stringify([workspace, mistakeId, revision])
}

const variantOutputSchema = z.object({
  prompt: z.string().trim().min(1).max(2000),
  checkKind: practiceCheckKindSchema.default('self-check'),
  acceptedAnswers: z.array(z.string().trim().min(1).max(400)).max(8).optional(),
  displayAnswer: z.string().trim().max(1000).optional(),
  hints: z.array(z.string().trim().min(1).max(400)).min(1).max(3),
  explanation: z.string().trim().max(1200).optional(),
  options: z.array(z.string().trim().min(1).max(400)).max(6).optional(),
  mathDiagram: mathDiagramSchema.optional(),
}).strict()

/** Bounded per-host prefetch cache; variants are never persisted until a learner submits a real attempt. */
export class PracticeVariantPrefetcher {
  private readonly cache = new Map<string, CacheEntry>()
  private readonly inflight = new Map<string, InflightEntry>()

  /** Retrieve a cached variant or generate one in an isolated session (fast model preferred).
   * @param signal - Cancels this caller's wait; shared generation continues while another caller is waiting.
   */
  async getOrGenerate(
    ctx: Context,
    agent: Agent,
    input: PrefetchInput,
    signal: AbortSignal,
  ): Promise<{ variant: PrefetchedVariant | null; cached: boolean }> {
    signal.throwIfAborted()
    const key = cacheKey(input.workspace, input.mistake.id, input.revision)
    this.prune()
    const cached = this.cache.get(key)
    if (cached && cached.expiresAt > Date.now()
      && cached.variant.sourceMistakeId === input.mistake.id
      && cached.variant.sourceRevision === input.revision) {
      return { variant: cached.variant, cached: true }
    }
    if (cached) this.cache.delete(key)
    let entry = this.inflight.get(key)
    if (!entry || entry.controller.signal.aborted) {
      const route = resolveFastOrMainModel(ctx, agent)
      if (!route) return { variant: null, cached: false }
      entry = this.start(key, ctx, agent, input, route)
    }
    return { variant: await this.waitFor(entry, signal), cached: false }
  }

  /** Return a cached variant only while its TTL and source/generated identity are valid.
   * @param workspace - Workspace that owns the mistake.
   * @param mistakeId - Current mistake identity.
   * @param revision - Current mistake revision.
   * @param variantId - Expected generated variant identity.
   * @returns The exact cached variant, or undefined when missing, expired, or mismatched.
   */
  cached(workspace: string, mistakeId: string, revision: number, variantId: string): PrefetchedVariant | undefined {
    const key = cacheKey(workspace, mistakeId, revision)
    const entry = this.cache.get(key)
    if (!entry) return undefined
    if (entry.expiresAt <= Date.now()) {
      this.cache.delete(key)
      return undefined
    }
    const variant = entry.variant
    if (variant.id !== variantId || variant.sourceMistakeId !== mistakeId || variant.sourceRevision !== revision) return undefined
    return variant
  }

  private start(
    key: string,
    ctx: Context,
    agent: Agent,
    input: PrefetchInput,
    route: { provider: string; model: string },
  ): InflightEntry {
    const entry: InflightEntry = {
      controller: new AbortController(),
      promise: Promise.resolve(null),
      waiters: 0,
      settled: false,
    }
    this.inflight.set(key, entry)
    entry.promise = this.generate(key, entry, ctx, agent, input, route).finally(() => {
      entry.settled = true
      if (this.inflight.get(key) === entry) this.inflight.delete(key)
    })
    return entry
  }

  private async generate(
    key: string,
    entry: InflightEntry,
    ctx: Context,
    agent: Agent,
    input: PrefetchInput,
    route: { provider: string; model: string },
  ): Promise<PrefetchedVariant | null> {
    try {
      const subjectName = input.subject === 'math' ? '小学数学' : input.subject === 'english' ? '小学英语' : input.subject === 'chinese' ? '小学语文' : '小学练习'
      const instructions = [
        `你正在为${subjectName}${input.learnerGrade ? `（${input.learnerGrade}）` : ''}生成 1 道用于错题巩固的【同类变式题】。`,
        '要求：',
        '1. 保留原错题的核心知识点、数量关系或易错点，但必须更换数值、词语或生活情境，不能照抄原题。',
        '2. 返回 JSON 对象，字段如下：',
        '   - prompt: 清晰完整的变式题干（不含答案）',
        '   - checkKind: 若是唯一简短客观答案，数学用 "math-expr"，英语拼写用 "english-spell"，语文听写/填空用 "chinese-dictate"，选择题用 "exact"；开放题用 "self-check"',
        '   - acceptedAnswers: 客观题的标准答案数组（开放题省略）；数学应用题若带单位，同时列出纯数值和带单位形式（如 ["38", "38页"]），无需穷举括号或算式变体',
        '   - displayAnswer: 简明标准答案或参考要点',
        '   - hints: 2 到 3 条由浅入深的最小提示，绝不能在提示里直接泄露最终答案',
        '   - explanation: 1-2 句简短核对解析（等作答后才展示）',
        '   - options: 仅选择题提供选项数组，否则省略',
        '3. 数值合理，保证小学阶段可计算且答案 100% 准确。',
      ].join('\n')
      const raw = await assist(ctx, agent, {
        title: `同类变式预取 · ${input.mistake.number || input.mistake.id.slice(0, 8)}`,
        instructions,
        content: [{
          type: 'text',
          text: `原错题题干：\n${input.mistake.stem}\n${input.mistake.reference ? `\n原题参考答案：${input.mistake.reference}` : ''}${input.mistake.errorTags.length ? `\n错因标签：${input.mistake.errorTags.join('、')}` : ''}${input.mistake.note ? `\n错题备注：${input.mistake.note}` : ''}`,
        }],
        timeoutMs: Math.min(input.timeoutMs, 45_000),
        route,
        parse: value => variantOutputSchema.parse(value),
      }, entry.controller.signal)
      entry.controller.signal.throwIfAborted()
      const variant = prefetchedVariantSchema.parse({
        id: `variant-${randomUUID().slice(0, 12)}`,
        sourceMistakeId: input.mistake.id,
        sourceRevision: input.revision,
        prompt: raw.prompt,
        checkKind: raw.checkKind,
        ...(raw.acceptedAnswers?.length ? { acceptedAnswers: raw.acceptedAnswers } : {}),
        ...(raw.displayAnswer ? { displayAnswer: raw.displayAnswer } : {}),
        hints: raw.hints,
        ...(raw.explanation ? { explanation: raw.explanation } : {}),
        ...(raw.options?.length ? { options: raw.options } : {}),
        ...(raw.mathDiagram ? { mathDiagram: raw.mathDiagram } : {}),
      })
      if (this.inflight.get(key) === entry && !entry.controller.signal.aborted) {
        this.remember(key, variant)
      }
      return variant
    } catch {
      return null
    }
  }

  private waitFor(entry: InflightEntry, signal: AbortSignal): Promise<PrefetchedVariant | null> {
    signal.throwIfAborted()
    entry.waiters++
    return new Promise((resolve, reject) => {
      let released = false
      const release = () => {
        if (released) return
        released = true
        entry.waiters--
        if (entry.waiters === 0 && !entry.settled) entry.controller.abort()
      }
      const onAbort = () => {
        signal.removeEventListener('abort', onAbort)
        release()
        reject(signal.reason)
      }
      signal.addEventListener('abort', onAbort, { once: true })
      entry.promise.then(
        variant => {
          signal.removeEventListener('abort', onAbort)
          release()
          if (signal.aborted) reject(signal.reason)
          else resolve(variant)
        },
        error => {
          signal.removeEventListener('abort', onAbort)
          release()
          reject(error)
        },
      )
      if (signal.aborted) onAbort()
    })
  }

  private remember(key: string, variant: PrefetchedVariant) {
    this.cache.delete(key)
    this.cache.set(key, { variant, expiresAt: Date.now() + CACHE_TTL_MS })
    while (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value
      if (!oldest) break
      this.cache.delete(oldest)
    }
  }

  private prune() {
    const now = Date.now()
    for (const [key, entry] of this.cache) {
      if (entry.expiresAt <= now) this.cache.delete(key)
    }
  }

  /** Clear cached variants and cancel all in-flight generation. */
  clear() {
    this.cache.clear()
    const entries = [...this.inflight.values()]
    this.inflight.clear()
    for (const entry of entries) entry.controller.abort()
  }

  /** Abort all in-flight generation and wait for its cleanup to settle. */
  async dispose(): Promise<void> {
    const entries = [...this.inflight.values()]
    this.clear()
    await Promise.allSettled(entries.map(entry => entry.promise))
  }
}
