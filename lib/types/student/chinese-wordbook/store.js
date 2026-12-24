import { BaseNotebookStore } from "../notebook-core.js";
import { chineseWordCommandSchema, chineseWordEntrySchema, normalizeChineseTerm, validChineseTerm, } from "./schema.js";
/** One current entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export class ChineseWordbookStore extends BaseNotebookStore {
    constructor(db) {
        super(db, {
            entriesTable: 'chinese_wordbook_entries',
            receiptsTable: 'chinese_wordbook_receipts',
            hasCategory: true,
            keyField: 'term',
            editableFields: ['pinyin', 'meaning', 'note'],
            parseEntry: raw => chineseWordEntrySchema.parse(raw),
            parseCommand: raw => chineseWordCommandSchema.parse(raw),
            validKey: validChineseTerm,
            normalizeKey: normalizeChineseTerm,
            maxSourcesMessage: '一个字词最多保留 20 个来源',
            messages: {
                extractHint: '请从语文教材读取候选字词',
                invalidKey: '语文字词须为 1–60 个包含汉字的有效内容',
                receiptConflict: '同一请求编号不能用于不同的语文字词操作',
                maxEntries: '语文字词本最多保存 2000 个词条',
                missing: '字词已移除，请刷新后重试',
                revisionConflict: '字词已更新，请刷新后核对',
                categoryCollision: '该分类下已有相同词条',
            },
        });
    }
}
//# sourceMappingURL=store.js.map