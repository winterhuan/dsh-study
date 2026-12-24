/** Protected Chinese wordbook entries and retry receipts stored separately from English vocabulary. */
import type { DatabaseSync } from 'node:sqlite'
import { BaseNotebookStore } from '../notebook-core.ts'
import { TextbookError } from '../textbooks/schema.ts'
import {
  chineseWordCommandSchema,
  chineseWordEntrySchema,
  normalizeChineseTerm,
  validChineseTerm,
  type ChineseWordCommand,
  type ChineseWordEntry,
  type ChineseWordReply,
  type ChineseWordSource,
} from './schema.ts'

const json = JSON.stringify

/** One current entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export class ChineseWordbookStore extends BaseNotebookStore<ChineseWordEntry, ChineseWordReply> {
  constructor(db: DatabaseSync) {
    super(db, {
      entriesTable: 'chinese_wordbook_entries',
      receiptsTable: 'chinese_wordbook_receipts',
      hasCategory: true,
      parseEntry: raw => chineseWordEntrySchema.parse(raw),
      messages: {
        extractHint: '请从语文教材读取候选字词',
        receiptConflict: '同一请求编号不能用于不同的语文字词操作',
        maxEntries: '语文字词本最多保存 2000 个词条',
        missing: '字词已移除，请刷新后重试',
        revisionConflict: '字词已更新，请刷新后核对',
        categoryCollision: '该分类下已有相同词条',
      },
    })
  }

  /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
  command(owner: string, input: ChineseWordCommand, now: number): ChineseWordReply {
    const request = chineseWordCommandSchema.parse(input)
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

  private add(owner: string, request: Extract<ChineseWordCommand, { action: 'add' }>, now: number): ChineseWordReply {
    const term = request.term.trim()
    if (!validChineseTerm(term)) throw new TextbookError('invalid', '语文字词须为 1–60 个包含汉字的有效内容')
    const normalized = normalizeChineseTerm(term)
    const entry = this.findByNormalized(owner, normalized, request.category)
    if (entry) {
      const sources = this.mergeSource(entry.sources, request.source)
      const changed = json(sources) !== json(entry.sources)
        || Boolean(request.pinyin && !entry.pinyin)
        || Boolean(request.meaning && !entry.meaning)
        || Boolean(request.note && !entry.note)
      const next = chineseWordEntrySchema.parse({
        ...entry,
        ...(request.pinyin && !entry.pinyin ? { pinyin: request.pinyin } : {}),
        ...(request.meaning && !entry.meaning ? { meaning: request.meaning } : {}),
        ...(request.note && !entry.note ? { note: request.note } : {}),
        sources,
        ...(changed ? { revision: entry.revision + 1, updatedAt: now } : {}),
      })
      if (next.revision !== entry.revision) this.saveEntry(owner, next)
      return { entry: next }
    }
    this.assertBelowLimit(owner)
    const created = chineseWordEntrySchema.parse({
      id: BaseNotebookStore.entryId([owner, request.category, normalized]), revision: 1, term, normalized,
      category: request.category, pinyin: request.pinyin ?? '', meaning: request.meaning ?? '', note: request.note ?? '',
      sources: [request.source], createdAt: now, updatedAt: now,
    })
    this.insertEntry(owner, created)
    return { entry: created }
  }

  private update(owner: string, request: Extract<ChineseWordCommand, { action: 'update' }>, now: number): ChineseWordReply {
    const entry = this.loadForCas(owner, request.id, request.revision)
    const nextCategory = request.category ?? entry.category
    if (nextCategory !== entry.category) this.assertCategoryAvailable(owner, nextCategory, entry.normalized, entry.id)
    const next = chineseWordEntrySchema.parse({
      ...entry,
      category: nextCategory,
      ...(request.pinyin !== undefined ? { pinyin: request.pinyin } : {}),
      ...(request.meaning !== undefined ? { meaning: request.meaning } : {}),
      ...(request.note !== undefined ? { note: request.note } : {}),
      revision: entry.revision + 1, updatedAt: now,
    })
    this.saveEntry(owner, next)
    return { entry: next }
  }

  private mergeSource(sources: ChineseWordSource[], source: ChineseWordSource): ChineseWordSource[] {
    if (sources.some(item => json(item) === json(source))) return sources
    if (sources.length >= 20) throw new TextbookError('invalid', '一个字词最多保留 20 个来源')
    return [...sources, source]
  }
}
