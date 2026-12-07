/** Shared phone and desktop owner of current paper mistakes. */
import { createHash, randomUUID } from 'node:crypto';
import { Service } from '@deepseek-ai/cordis';
import { applicationStudyFiles } from "../files/application.js";
import { readKnowledge } from "../knowledge/read.js";
import { TextbookStore } from "../textbooks/store.js";
import { TextbookError, textbookId } from "../textbooks/schema.js";
import { mistakeCommandSchema, mistakeLinkKey, mistakeSchema, captureSchema, missing } from "./schema.js";
import { recognizeMistakes } from "./parser.js";
const hash = (value) => createHash('sha256').update(value).digest('hex');
export class StudentMistakes extends Service {
    static inject = ['studentRecords', 'llm', 'attachments', 'agents', 'sessionTitle'];
    jobs = new Map();
    shutdown = new AbortController();
    constructor(ctx) {
        super(ctx, 'studentMistakes');
        ctx.effect(() => async () => { this.shutdown.abort(); await Promise.allSettled(this.jobs.values()); }, 'student: mistake recognition');
    }
    store(agent) { return this.ctx.studentRecords.ensure({ agent, signal: this.shutdown.signal }).mistakes; }
    reply(store, after = 0) { return { workspaceId: hash(store.workspace), ...store.changes(after) }; }
    /** Reviewed catalogue entries are suggestions; only a human save attaches them. */
    async links(agent) {
        const workspace = agent.session.header.cwd, files = applicationStudyFiles({ agent, signal: this.shutdown.signal });
        const catalog = await readKnowledge(workspace, files, { kind: 'catalog' }, this.shutdown.signal);
        if (catalog.kind !== 'catalog')
            return [];
        const result = [], textbooks = new TextbookStore(workspace, files);
        for (const book of catalog.books)
            for (const page of book.pages.filter(p => p.status === 'confirmed' && p.hasContent)) {
                const source = await textbooks.page(book.book.id, page.id);
                const contentSha256 = hash(await textbooks.bytes(source.content.path));
                const base = { bookId: book.book.id, pageId: page.id, contentSha256 };
                const label = `${book.book.title} · ${page.printedPage || page.position}`;
                result.push({ ...base, label });
                if (book.indexState !== 'current' || !book.index)
                    continue;
                const index = book.index, lesson = index.lessons.find(l => l.pageIds.includes(page.id));
                if (!lesson)
                    continue;
                const entry = { ...base, indexSha256: index.review.candidateSha256, lessonId: lesson.id };
                result.push({ ...entry, label: `${label} · ${lesson.title}`.slice(0, 300) });
                for (const concept of index.concepts.filter(c => c.sources.some(s => s.pageId === page.id && s.lessonId === lesson.id)))
                    result.push({ ...entry, conceptId: concept.id, label: `${label} · ${lesson.title} · ${concept.name}`.slice(0, 300) });
            }
        return result;
    }
    async command(agent, input) {
        const command = mistakeCommandSchema.parse(input), store = this.store(agent);
        if (command.action === 'links') {
            const links = await this.links(agent);
            return { workspaceId: hash(store.workspace), rows: [], cursor: 0, more: false, links: links.slice(command.after, command.after + 100), linksCursor: Math.min(links.length, command.after + 100), linksMore: links.length > command.after + 100 };
        }
        const result = await this.ctx.studentRecords.run(store.workspace, async () => {
            store.recover();
            for (const batch of store.batches())
                for (const page of batch.pages)
                    if (page.state === 'running' && !this.jobs.has(store.workspace + '/' + page.requestId)) {
                        page.state = 'failed';
                        page.error = '识别已中断，请重试或手动录入';
                        const row = store.row('batch/' + batch.id);
                        store.write(row.key, row.revision, randomUUID(), {}, () => batch);
                    }
            if (command.action === 'changes')
                return this.reply(store, command.after);
            if (command.action === 'create') {
                const old = store.row('batch/' + command.id);
                if (old && old.operationId !== command.operationId)
                    throw new TextbookError('conflict', '这次录入已存在，请继续核对');
                store.write('batch/' + command.id, command.revision, command.operationId, command, () => captureSchema.parse({ id: command.id, title: command.title, subject: command.subject, date: command.date, closed: false, pages: [] }));
            }
            if (command.action === 'save') {
                const q = command.question, old = store.row('question/' + q.id), batch = store.batch(q.batchId);
                if (old?.operationId !== command.operationId) {
                    if (old?.value && mistakeSchema.parse(old.value).batchId !== q.batchId)
                        throw new TextbookError('invalid', '不能更换原题出处');
                    if (old?.value && mistakeSchema.parse(old.value).confirmed && !q.confirmed)
                        throw new TextbookError('invalid', '已确认的错题不能退回候选');
                    if (batch.closed && (!old?.value || !q.confirmed))
                        throw new TextbookError('invalid', '录入已完成，请新建录入');
                    if (q.regions.some(r => !batch.pages.some(p => p.id === r.pageId)))
                        throw new TextbookError('invalid', '题目必须引用同次录入的照片');
                    const priorLinks = old?.value ? mistakeSchema.parse(old.value).links : [];
                    const added = q.links.filter(l => !priorLinks.some(p => mistakeLinkKey(p) === mistakeLinkKey(l)));
                    if (added.length) {
                        const current = await this.links(agent);
                        if (added.some(l => !current.some(p => mistakeLinkKey(p) === mistakeLinkKey(l))))
                            throw new TextbookError('conflict', '课本目录已更新，请重新选择关联');
                    }
                }
                store.write('question/' + q.id, command.revision, command.operationId, command, () => q);
                store.cleanup(q.batchId);
            }
            if (command.action === 'delete') {
                const row = store.row('question/' + command.id);
                const q = row?.value ? mistakeSchema.parse(row.value) : null;
                store.write('question/' + command.id, command.revision, command.operationId, command, () => null);
                if (q)
                    store.cleanup(q.batchId);
            }
            if (command.action === 'finish') {
                const key = 'batch/' + command.id;
                store.write(key, command.revision, command.operationId, command, () => ({ ...store.batch(command.id), closed: true }));
                store.cleanup(command.id);
            }
            if (command.action === 'recognize' || command.action === 'recognize-paper') {
                const batch = store.batch(command.id);
                if (command.action === 'recognize' && !batch.pages.some(page => page.id === command.pageId))
                    missing();
                if (!batch.pages.length)
                    throw new TextbookError('invalid', '请先上传整份试卷的照片');
                const pageIds = command.action === 'recognize-paper' ? command.pageIds : batch.pages.map(page => page.id);
                if (new Set(pageIds).size !== pageIds.length || pageIds.length !== batch.pages.length || pageIds.some(id => !batch.pages.some(page => page.id === id)))
                    throw new TextbookError('conflict', '照片尚未全部同步，请同步后再识别整份试卷');
                if (!batch.pages.every(page => page.requestId === command.operationId)) {
                    if (batch.closed || batch.pages.some(page => page.state === 'running'))
                        throw new TextbookError('conflict', '整份试卷正在识别或录入已结束，请刷新后核对');
                    const previous = store.recognitionCandidates(batch.id);
                    const route = agent.model.current() ?? { provider: agent.options.provider ?? '', model: agent.options.model ?? '' };
                    if (!route.provider || !route.model)
                        throw new TextbookError('unavailable', '请先在 Student 选择视觉模型');
                    const sessionId = `mistake-${randomUUID()}`, startedAt = Date.now();
                    batch.pages = pageIds.map(id => ({ ...batch.pages.find(page => page.id === id), state: 'running', error: '', requestId: command.operationId, sessionId, startedAt, model: route }));
                    store.write('batch/' + batch.id, command.revision, command.operationId, command, () => batch);
                    const key = store.workspace + '/' + command.operationId;
                    const work = this.parse(store, batch.id, command.operationId, route, sessionId, `错题识别 · ${batch.title} · 整份试卷（${batch.pages.length} 张）`, previous).finally(() => this.jobs.delete(key));
                    this.jobs.set(key, work);
                }
            }
            const key = command.action === 'save' ? 'question/' + command.question.id : command.action === 'delete' ? 'question/' + command.id : 'batch/' + command.id;
            return { ...this.reply(store), saved: store.row(key) };
        });
        return result;
    }
    async parse(store, batchId, requestId, route, sessionId, title, previous) {
        try {
            const photos = store.batch(batchId).pages.map(page => ({ id: page.id, bytes: store.image(batchId, page.id).bytes }));
            const candidates = await recognizeMistakes(this.ctx, store.workspace, sessionId, title, photos, route, AbortSignal.any([this.shutdown.signal, AbortSignal.timeout(600000)]));
            const questions = candidates.map((candidate, i) => mistakeSchema.parse({ ...candidate, id: hash(`${requestId}/${i}`).slice(0, 40), batchId, reference: '', note: '', grading: 'teacher', confirmed: false, links: [] }));
            await this.ctx.studentRecords.run(store.workspace, async () => { store.completeRecognition(batchId, requestId, questions, previous); });
        }
        catch (error) {
            this.ctx.logger.warn('Mistake paper recognition %s failed: %s', sessionId, error);
            await this.ctx.studentRecords.run(store.workspace, async () => {
                const row = store.row('batch/' + batchId);
                if (!row?.value)
                    return;
                const batch = captureSchema.parse(row.value);
                if (!batch.closed && batch.pages.some(page => page.requestId === requestId)) {
                    for (const page of batch.pages.filter(page => page.requestId === requestId)) {
                        page.state = 'failed';
                        page.error = error instanceof TextbookError ? error.message : '整份试卷识别未完成，原图和已有候选已保留；请重试或查看解析记录';
                    }
                    store.write(row.key, row.revision, randomUUID(), {}, () => batch);
                }
            }).catch(() => this.ctx.logger.warn('Mistake recognition interrupted; retry after restart.'));
        }
    }
    async upload(agent, batchId, pageId, bytes) {
        const store = this.store(agent);
        return this.ctx.studentRecords.run(store.workspace, async () => { await store.upload(textbookId.parse(batchId), textbookId.parse(pageId), bytes); return { ...this.reply(store), saved: store.row('batch/' + batchId) }; });
    }
    image(agent, batchId, pageId) { return this.store(agent).image(textbookId.parse(batchId), textbookId.parse(pageId)); }
}
//# sourceMappingURL=service.js.map