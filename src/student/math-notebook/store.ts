/** Protected math formula and method notebook entries stored separately from language wordbooks. */
import type { DatabaseSync } from 'node:sqlite'
import { BaseNotebookStore } from '../notebook-core.ts'
import { TextbookError } from '../textbooks/schema.ts'
import {
  mathNotebookCommandSchema,
  mathNotebookEntrySchema,
  normalizeMathNotebookTitle,
  validMathNotebookTitle,
  type MathNotebookCommand,
  type MathNotebookEntry,
  type MathNotebookReply,
  type MathNotebookSource,
} from './schema.ts'

const json = JSON.stringify

/** One current math notebook entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export class MathNotebookStore extends BaseNotebookStore<MathNotebookEntry, MathNotebookReply> {
  constructor(db: DatabaseSync) {
    super(db, {
      entriesTable: 'math_notebook_entries',
      receiptsTable: 'math_notebook_receipts',
      hasCategory: true,
      parseEntry: raw => mathNotebookEntrySchema.parse(raw),
      messages: {
        extractHint: '请从数学教材读取候选公式与方法',
        receiptConflict: '同一请求编号不能用于不同的数学方法本操作',
        maxEntries: '数学公式与方法本最多保存 2000 个条目',
        missing: '条目已移除，请刷新后重试',
        revisionConflict: '条目已更新，请刷新后核对',
        categoryCollision: '该分类下已有相同条目',
      },
    })
  }

  /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
  command(owner: string, input: MathNotebookCommand, now: number): MathNotebookReply {
    const request = mathNotebookCommandSchema.parse(input)
    if (request.action === 'list') return { entries: this.list(owner, request.bookId, request.lessonId, request.category) }
    if (request.action === 'extract') throw new TextbookError('invalid', this.cfg.messages.extractHint)
    return this.withReceipt(owner, request.requestId, request, () => {
      if (request.action === 'add-batch') {
        const before = this.count(owner)
        const ids = request.items.map(item => this.add(owner, { ...item, action: 'add', requestId: request.requestId }, now).entry!.id)
        return { entries: this.byIds(owner, [...new Set(ids)]), addedCount: this.count(owner) - before }
      }
      if (request.action === 'add') return this.add(owner, request, now)
      if (request.action === 'update') return this.update(owner, request, now)
      return this.removeEntry(owner, request.id, request.revision)
    })
  }

  private add(owner: string, request: Extract<MathNotebookCommand, { action: 'add' }>, now: number): MathNotebookReply {
    const title = request.title.trim()
    if (!validMathNotebookTitle(title)) throw new TextbookError('invalid', '数学条目标题须为 1–80 个有效字符')
    const normalized = normalizeMathNotebookTitle(title)
    const entry = this.findByNormalized(owner, normalized, request.category)
    if (entry) {
      const sources = this.mergeSource(entry.sources, request.source)
      const changed = json(sources) !== json(entry.sources)
        || Boolean(request.expression && !entry.expression)
        || Boolean(request.example && !entry.example)
        || Boolean(request.note && !entry.note)
      const next = mathNotebookEntrySchema.parse({
        ...entry,
        ...(request.expression && !entry.expression ? { expression: request.expression } : {}),
        ...(request.example && !entry.example ? { example: request.example } : {}),
        ...(request.note && !entry.note ? { note: request.note } : {}),
        sources,
        ...(changed ? { revision: entry.revision + 1, updatedAt: now } : {}),
      })
      if (next.revision !== entry.revision) this.saveEntry(owner, next)
      return { entry: next }
    }
    this.assertBelowLimit(owner)
    const created = mathNotebookEntrySchema.parse({
      id: BaseNotebookStore.entryId([owner, request.category, normalized]), revision: 1, title, normalized,
      category: request.category, expression: request.expression ?? '', example: request.example ?? '', note: request.note ?? '',
      sources: [request.source], createdAt: now, updatedAt: now,
    })
    this.insertEntry(owner, created)
    return { entry: created }
  }

  private update(owner: string, request: Extract<MathNotebookCommand, { action: 'update' }>, now: number): MathNotebookReply {
    const entry = this.loadForCas(owner, request.id, request.revision)
    const nextCategory = request.category ?? entry.category
    if (nextCategory !== entry.category) this.assertCategoryAvailable(owner, nextCategory, entry.normalized, entry.id)
    const next = mathNotebookEntrySchema.parse({
      ...entry,
      category: nextCategory,
      ...(request.expression !== undefined ? { expression: request.expression } : {}),
      ...(request.example !== undefined ? { example: request.example } : {}),
      ...(request.note !== undefined ? { note: request.note } : {}),
      revision: entry.revision + 1, updatedAt: now,
    })
    this.saveEntry(owner, next)
    return { entry: next }
  }

  private mergeSource(sources: MathNotebookSource[], incoming: MathNotebookSource): MathNotebookSource[] {
    const same = (a: MathNotebookSource, b: MathNotebookSource) => a.bookId === b.bookId && a.pageId === b.pageId && a.lessonId === b.lessonId && a.contentSha256 === b.contentSha256 && (a.indexSha256 ?? '') === (b.indexSha256 ?? '') && (a.excerpt ?? '') === (b.excerpt ?? '')
    if (sources.some(item => same(item, incoming))) return sources
    return [...sources, incoming].slice(-20)
  }
}
