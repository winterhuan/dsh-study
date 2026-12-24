import { BaseNotebookStore } from "../notebook-core.js";
import { normalizeVocabularyTerm, validVocabularyTerm, vocabularyCommandSchema, vocabularyEntrySchema, } from "./schema.js";
/** One current value per normalized term; mutations are idempotent by request identity. */
export class VocabularyStore extends BaseNotebookStore {
    constructor(db) {
        super(db, {
            entriesTable: 'vocabulary_entries',
            receiptsTable: 'vocabulary_receipts',
            hasCategory: false,
            keyField: 'term',
            editableFields: ['reading', 'meaning', 'note'],
            parseEntry: raw => vocabularyEntrySchema.parse(raw),
            parseCommand: raw => vocabularyCommandSchema.parse(raw),
            validKey: validVocabularyTerm,
            normalizeKey: normalizeVocabularyTerm,
            maxSourcesMessage: '一个生词最多保留 20 个来源',
            messages: {
                extractHint: '请从教材读取候选词',
                invalidKey: '生词只能包含一到四个英文单词',
                receiptConflict: '同一请求编号不能用于不同的生词操作',
                maxEntries: '生词本最多保存 2000 个词条',
                missing: '生词已移除，请刷新后重试',
                revisionConflict: '生词已更新，请刷新后核对',
            },
        });
    }
}
//# sourceMappingURL=store.js.map