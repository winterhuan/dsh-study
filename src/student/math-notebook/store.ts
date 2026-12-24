/** Protected math formula and method notebook entries stored separately from language wordbooks. */
import type { DatabaseSync } from 'node:sqlite'
import { BaseNotebookStore } from '../notebook-core.ts'
import {
  mathNotebookCommandSchema,
  mathNotebookEntrySchema,
  normalizeMathNotebookTitle,
  validMathNotebookTitle,
  type MathNotebookCommand,
  type MathNotebookEntry,
  type MathNotebookReply,
} from './schema.ts'

/** One current math notebook entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export class MathNotebookStore extends BaseNotebookStore<MathNotebookEntry, MathNotebookCommand, MathNotebookReply> {
  constructor(db: DatabaseSync) {
    super(db, {
      entriesTable: 'math_notebook_entries',
      receiptsTable: 'math_notebook_receipts',
      hasCategory: true,
      keyField: 'title',
      editableFields: ['expression', 'example', 'note'],
      parseEntry: raw => mathNotebookEntrySchema.parse(raw),
      parseCommand: raw => mathNotebookCommandSchema.parse(raw),
      validKey: validMathNotebookTitle,
      normalizeKey: normalizeMathNotebookTitle,
      messages: {
        extractHint: '请从数学教材读取候选公式与方法',
        invalidKey: '数学条目标题须为 1–80 个有效字符',
        receiptConflict: '同一请求编号不能用于不同的数学方法本操作',
        maxEntries: '数学公式与方法本最多保存 2000 个条目',
        missing: '条目已移除，请刷新后重试',
        revisionConflict: '条目已更新，请刷新后核对',
        categoryCollision: '该分类下已有相同条目',
      },
    })
  }
}
