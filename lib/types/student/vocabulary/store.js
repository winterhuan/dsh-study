import { BaseNotebookStore } from "../notebook-core.js";
import { TextbookError } from "../textbooks/schema.js";
import { normalizeVocabularyTerm, validVocabularyTerm, vocabularyEntrySchema, vocabularyCommandSchema } from "./schema.js";
const json = JSON.stringify;
/** One current value per normalized term; mutations are idempotent by request identity. */
export class VocabularyStore extends BaseNotebookStore {
    constructor(db) {
        super(db, {
            entriesTable: 'vocabulary_entries',
            receiptsTable: 'vocabulary_receipts',
            hasCategory: false,
            parseEntry: raw => vocabularyEntrySchema.parse(raw),
            messages: {
                extractHint: '请从教材读取候选词',
                receiptConflict: '同一请求编号不能用于不同的生词操作',
                maxEntries: '生词本最多保存 2000 个词条',
                missing: '生词已移除，请刷新后重试',
                revisionConflict: '生词已更新，请刷新后核对',
            },
        });
    }
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner, input, now) {
        const request = vocabularyCommandSchema.parse(input);
        if (request.action === 'list')
            return { entries: this.list(owner, request.bookId, request.lessonId) };
        if (request.action === 'extract')
            throw new TextbookError('invalid', this.cfg.messages.extractHint);
        return this.withReceipt(owner, request.requestId, request, () => {
            if (request.action === 'add-batch') {
                const before = this.count(owner);
                const ids = request.items.map(item => this.add(owner, { ...item, action: 'add', requestId: request.requestId }, now).entry.id);
                return { entries: this.byIds(owner, [...new Set(ids)]), addedCount: this.count(owner) - before };
            }
            if (request.action === 'add')
                return this.add(owner, request, now);
            if (request.action === 'update')
                return this.update(owner, request, now);
            return this.removeEntry(owner, request.id, request.revision);
        });
    }
    add(owner, request, now) {
        const term = request.term.trim();
        if (!validVocabularyTerm(term))
            throw new TextbookError('invalid', '生词只能包含一到四个英文单词');
        const normalized = normalizeVocabularyTerm(term);
        const entry = this.findByNormalized(owner, normalized);
        if (entry) {
            const sources = this.mergeSource(entry.sources, request.source);
            const changed = json(sources) !== json(entry.sources)
                || Boolean(request.reading && !entry.reading)
                || Boolean(request.meaning && !entry.meaning)
                || Boolean(request.note && !entry.note);
            const next = vocabularyEntrySchema.parse({
                ...entry,
                ...(request.reading && !entry.reading ? { reading: request.reading } : {}),
                ...(request.meaning && !entry.meaning ? { meaning: request.meaning } : {}),
                ...(request.note && !entry.note ? { note: request.note } : {}),
                sources,
                ...(changed ? { revision: entry.revision + 1, updatedAt: now } : {}),
            });
            if (next.revision !== entry.revision)
                this.saveEntry(owner, next);
            return { entry: next };
        }
        this.assertBelowLimit(owner);
        const created = vocabularyEntrySchema.parse({
            id: BaseNotebookStore.entryId([owner, normalized]), revision: 1, term, normalized,
            reading: request.reading ?? '', meaning: request.meaning ?? '', note: request.note ?? '',
            sources: [request.source], createdAt: now, updatedAt: now,
        });
        this.insertEntry(owner, created);
        return { entry: created };
    }
    update(owner, request, now) {
        const entry = this.loadForCas(owner, request.id, request.revision);
        const next = vocabularyEntrySchema.parse({
            ...entry,
            ...(request.reading !== undefined ? { reading: request.reading } : {}),
            ...(request.meaning !== undefined ? { meaning: request.meaning } : {}),
            ...(request.note !== undefined ? { note: request.note } : {}),
            revision: entry.revision + 1, updatedAt: now,
        });
        this.saveEntry(owner, next);
        return { entry: next };
    }
    mergeSource(sources, source) {
        if (sources.some(item => json(item) === json(source)))
            return sources;
        if (sources.length >= 20)
            throw new TextbookError('invalid', '一个生词最多保留 20 个来源');
        return [...sources, source];
    }
}
//# sourceMappingURL=store.js.map