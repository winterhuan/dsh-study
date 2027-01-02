/** Knowledge library, graph, question bank, workbooks, and school paper RPC handlers. */
import { mainModel } from "../task-sessions.js";
import { schoolCommandSchema } from "../exams/school-schema.js";
import { transcribeSchoolPage } from "../exams/school-recognize.js";
import { commandSchema as workbookCommand } from "../workbooks/schema.js";
import { isUnassignedAssessment } from "../workbooks/intake-schema.js";
import { readKnowledge } from "../knowledge/read.js";
import { graphCommandSchema } from "../knowledge/graph-schema.js";
import { bankCommandSchema } from "../bank/schema.js";
import { badRequest, isCurrentBook } from "./context.js";
export async function handleKnowledge(rpc, sessionId, request, signal) {
    signal.throwIfAborted();
    const cwd = (await rpc.resolveMainSessionHeader(sessionId, '请选择一个学习工作区')).cwd;
    const fs = rpc.ctx.fs, root = await fs.resolve(cwd, { signal });
    const target = async (path, signal) => {
        const resolved = await fs.resolve(path, { cwd, signal });
        if (!fs.contains(root, resolved))
            throw badRequest('课本文件必须位于所选工作区');
        return resolved;
    };
    const files = {
        async stat(path, signal) { const resolved = await target(path, signal); const info = await fs.stat(resolved, signal); return info ? { ...info, targetKey: resolved.targetKey } : undefined; },
        async list(path, signal) { const resolved = await target(path, signal); return await fs.stat(resolved, signal) ? (await fs.listDir(resolved, signal)).map(({ name, type }) => ({ name, type })) : []; },
        async read(path, signal, limit) { return fs.readBytes(await target(path, signal), signal, limit); },
    };
    const records = rpc.ctx.get('studentRecords')?.current(cwd);
    if (request.kind === 'audio') {
        const recording = records?.audio.list(request.bookId).find(item => item.id === request.audioId && item.sha256 === request.sha256);
        if (!records || !recording)
            throw badRequest('音频已移除，请刷新知识库');
        return { kind: 'audio', data: (await records.audio.bytesAsync(recording)).toString('base64'), mediaType: recording.mediaType };
    }
    const value = await readKnowledge(cwd, records?.files(files) ?? files, request, signal);
    if (value.kind === 'catalog') {
        const coursesByBook = records?.chapterCoursesByBook();
        for (const book of value.books) {
            book.courses = coursesByBook?.get(book.book.id) ?? [];
            if (records)
                book.prerequisites = records.knowledgePoints.prerequisites(JSON.stringify(records.courseOwner()), book.book.id);
            book.audio = records?.audio.list(book.book.id) ?? [];
            book.transcripts = Object.fromEntries(book.audio.map(item => [item.id, records.audio.transcriptSummary(item.id, item.sha256)]));
        }
    }
    return value.kind === 'image' ? value : rpc.wire(value);
}
export async function handleSchoolPapers(rpc, sessionId, request, signal) {
    const c = schoolCommandSchema.parse(request);
    if (c.action === 'transcribe') {
        const { agent, owner, batch, image } = await rpc.withRecords(sessionId, signal, async ({ store, ownerKey, agent }) => {
            const page = store.school.page(ownerKey, c.id, c.pageId);
            if (page.reviewed || page.revision !== c.revision)
                throw badRequest('本页已有核对记录或已更新');
            return { agent, owner: ownerKey, batch: store.mistakes.batch(c.id), image: await store.mistakes.imageAsync(c.id, c.pageId) };
        });
        const questions = await rpc.trackJob(transcribeSchoolPage(rpc.ctx, agent, batch, c.pageId, image.bytes, AbortSignal.any([signal, rpc.shutdown.signal])));
        return rpc.withRecords(sessionId, signal, ({ store, ownerKey }) => {
            if (owner !== ownerKey)
                throw badRequest('学习档案已切换，请刷新');
            const page = store.school.save(owner, sessionId, { ...c, action: 'review', operationId: crypto.randomUUID(), questions }, false, rpc.config.maxWireBytes);
            return rpc.wireJson({ page, paper: store.school.paper(owner, c.id) });
        });
    }
    return rpc.withRecords(sessionId, signal, async ({ store, ownerKey }) => {
        const school = store.school;
        if (c.action === 'list')
            return rpc.wireJson({ papers: school.list(ownerKey) });
        if (c.action === 'practice')
            return rpc.wireJson({ versionId: school.practice(ownerKey, c.id) });
        if (c.action === 'create' || c.action === 'adopt')
            return rpc.wireJson({ paper: school.create(ownerKey, c) });
        if (c.action === 'upload')
            return rpc.wireJson({ paper: await school.upload(ownerKey, c.id, c.pageId, Buffer.from(c.data, 'base64')) });
        if (c.action === 'image') {
            school.paper(ownerKey, c.id);
            const image = await store.mistakes.imageAsync(c.id, c.pageId);
            // Originals have the same upload limit and digest checks as mistakeImage.
            return { image: { data: image.bytes.toString('base64'), mediaType: image.mediaType } };
        }
        const page = c.action === 'page' ? school.page(ownerKey, c.id, c.pageId) : school.save(ownerKey, sessionId, c, true, rpc.config.maxWireBytes);
        return rpc.wireJson({ page, paper: school.paper(ownerKey, c.id) });
    });
}
export async function handleKnowledgeGraph(rpc, sessionId, request, signal) {
    return rpc.withRecords(sessionId, signal, ({ store }) => rpc.wireJson(store.graph(graphCommandSchema.parse(request))));
}
export async function handleQuestionBank(rpc, sessionId, request, signal) {
    return rpc.withRecords(sessionId, signal, ({ store, ownerKey }) => rpc.wireJson(store.bank.command(ownerKey, sessionId, bankCommandSchema.parse(request))));
}
export async function handleWorkbooks(rpc, sessionId, request, signal) {
    const c = workbookCommand.parse(request), agent = await rpc.textbookAgent(sessionId, signal);
    const records = rpc.ctx.studentRecords, workspace = agent.session.header.cwd;
    const store = records.ensure({ agent, signal }), owner = JSON.stringify(store.courseOwner());
    const listWorkbooks = (books) => records.run(workspace, async () => store.workbooks.command(owner, sessionId, { action: 'list' }, books));
    if (c.action === 'plan' || c.action === 'queue') {
        const catalog = await rpc.readCatalog(sessionId, signal, '请先读取教材目录', false), listed = await listWorkbooks(catalog.books);
        const workbook = listed.books?.find(value => value.id === c.workbookId && !value.archived);
        const candidates = listed.pages?.filter(page => page.workbookId === c.workbookId) ?? [];
        if (!workbook || new Set(c.pageIds).size !== c.pageIds.length || c.pageIds.some(id => !candidates.some(page => page.id === id)))
            throw new Error('所选照片不属于当前练习册');
        const index = catalog.books.find(value => value.book.id === workbook.bookId && isCurrentBook(value, workbook.subject));
        if (!index?.index)
            throw new Error('请先确认当前教材目录');
        const plan = rpc.ctx.studentTextbooks.workbookPlan(agent, c.pageIds, c.kind);
        if (c.action === 'plan')
            return { plan };
        if (c.indexHash !== index.index.review.candidateSha256)
            throw new Error('教材目录已变化，请刷新后重新选择');
        const model = mainModel(agent);
        if (!model || !plan.configured)
            throw new Error('请先选择支持图片的主模型，并配置 Jev API Key 和可用审核预算');
        const pages = candidates.filter(page => c.pageIds.includes(page.id));
        if (pages.some(page => page.state !== 'photo' || page.total || page.done))
            throw new Error('所选页已有识别或作答内容，请只选择未处理照片');
        await records.run(workspace, async () => {
            const items = pages.map(summary => {
                const page = store.workbooks.page(owner, summary.id), intake = store.workbooks.intake.get(page), org = intake.organization;
                if (intake.pageRevision !== page.revision)
                    throw new Error('所选页已更新，请刷新');
                if (c.kind === 'organize' && !intake.preflight)
                    throw new Error('请先运行免费本地预检');
                const comprehensive = org && isUnassignedAssessment(org);
                const unresolved = [...(org?.issues ?? []).filter(issue => issue !== 'lesson' || !comprehensive), ...(intake.preflight?.warnings.length ? ['quality'] : []), ...(intake.preflight?.duplicateOf ? ['duplicate'] : [])];
                if (c.kind === 'transcribe' && (intake.approval === 'pending' || intake.pageRevision !== page.revision || !org || !['practice', 'test'].includes(org.role) || !!org.duplicateOf || (!org.lessons.length && !comprehensive) || !org.printedPage || unresolved.some(issue => !intake.acceptedIssues.includes(issue)) || intake.indexHash !== c.indexHash))
                    throw new Error('精转写前，请先完成页码、重复、异常和课文关联核对');
                return { pageId: page.id, revision: page.revision, phase: 'queued', message: '' };
            });
            const job = { id: c.requestId, workbookId: c.workbookId, owner, sessionId, kind: c.kind, state: 'queued', model, indexHash: c.indexHash, retryUncertain: c.retryUncertain, createdAt: Date.now(), message: '', items };
            const prior = store.workbooks.intake.jobs(owner).find(value => value.id === job.id);
            if (prior) {
                const identity = (v) => JSON.stringify({ workbookId: v.workbookId, owner: v.owner, sessionId: v.sessionId, kind: v.kind, model: v.model, indexHash: v.indexHash, items: v.items.map(i => [i.pageId, i.revision]) });
                if (identity(prior) !== identity(job))
                    throw new Error('处理请求编号已被使用');
                return;
            }
            store.workbooks.intake.saveJob(job);
        });
        rpc.ctx.studentTextbooks.wakeWorkbooks(agent);
        return listWorkbooks(catalog.books);
    }
    if (c.action === 'pause' || c.action === 'resume') {
        const catalog = await rpc.readCatalog(sessionId, signal, '无法读取教材目录', false);
        const job = await records.run(workspace, async () => {
            const current = store.workbooks.intake.jobs(owner).find(value => value.id === c.jobId && value.workbookId === c.workbookId);
            if (!current)
                throw new Error('找不到处理任务');
            if (c.action === 'pause')
                return store.workbooks.intake.saveJob({ ...current, state: 'paused', message: '已暂停' });
            if (!['paused', 'failed'].includes(current.state))
                throw new Error('当前任务不能恢复');
            if (current.items.some(item => ['blocked', 'running'].includes(item.phase)) && !c.retryUncertain)
                throw new Error('有未返回的模型调用；确认可能再次计费后再重试');
            return store.workbooks.intake.saveJob({ ...current, state: 'queued', retryUncertain: c.retryUncertain, message: '', items: current.items.map(item => ['blocked', 'failed', 'running'].includes(item.phase) ? { ...item, phase: 'queued', message: '' } : item) });
        });
        if (c.action === 'pause')
            rpc.ctx.studentTextbooks.pauseWorkbook(job.id);
        else
            rpc.ctx.studentTextbooks.wakeWorkbooks(agent);
        return listWorkbooks(catalog.books);
    }
    if (c.action === 'recognize')
        throw new Error('逐页转写已并入可暂停的批量任务，请先核对页面整理，再查看费用计划并启动');
    const catalog = ['image', 'page', 'archive'].includes(c.action) ? undefined : await rpc.knowledge(sessionId, { kind: 'catalog' }, signal);
    return records.run(workspace, async () => {
        signal.throwIfAborted();
        if (JSON.stringify(store.courseOwner()) !== owner)
            throw new Error('学习档案已变化，请刷新');
        if ((c.action === 'review-skills' || c.action === 'assign' || c.action === 'reconcile') && catalog?.kind === 'catalog') {
            const id = c.action === 'reconcile' ? c.workbookId : store.workbooks.page(owner, c.pageId).workbookId;
            const workbook = store.workbooks.snapshot(owner).books.find(w => w.id === id);
            const row = workbook && store.read(`.study/textbooks/${workbook.bookId}/knowledge.json`);
            if (!row || JSON.parse(row.body).review?.candidateSha256 !== c.indexHash)
                throw new Error('教材目录已变化，请刷新后重新选择');
        }
        return store.workbooks.command(owner, sessionId, c, catalog?.kind === 'catalog' ? catalog.books : []);
    });
}
//# sourceMappingURL=knowledge.js.map