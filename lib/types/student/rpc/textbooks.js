/** Textbook library, device pairing, uploads, audio attachments, and page image RPC handlers. */
import { createHash } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { z as jsonSchema } from 'zod';
import { isStudentTaskSession } from "../task-session.js";
import { selectedKnowledgeLesson } from "../knowledge/read.js";
import { audioUploadSchema } from "../knowledge/audio-schema.js";
export async function handleTextbooks(rpc, sessionId, request, signal) {
    return rpc.ctx.studentTextbooks.command(await rpc.textbookAgent(sessionId, signal), request);
}
export async function handleTextbookTaskSessions(rpc, sessionId, signal) {
    const header = await rpc.resolveMainSessionHeader(sessionId, '请选择一个学习工作区');
    const directory = join(rpc.ctx.studentRecords.root, 'student-imports', createHash('sha256').update(header.cwd).digest('hex'));
    let cwd;
    try {
        cwd = await realpath(directory);
    }
    catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
            return [];
        throw error;
    }
    const records = (await rpc.ctx.sessionQuery.listSessions(signal))
        .filter(record => record.header.cwd === cwd && isStudentTaskSession(record.header.id) && !record.header.parentSession && record.header.origin !== 'subagent')
        .sort((left, right) => right.header.createdAt - left.header.createdAt)
        .slice(0, 100);
    const titles = await rpc.ctx.sessionQuery.readTitleSnapshots(records.map(record => record.header.id), signal);
    return rpc.wire(records.map(({ header: task }, index) => ({
        id: task.id,
        title: titles[index]?.status === 'fulfilled' ? titles[index].value.title?.title ?? '' : '',
        createdAt: task.createdAt,
    })));
}
export async function handleTextbookPair(rpc, sessionId, signal) {
    return rpc.ctx.studentTextbooks.pair(await rpc.textbookAgent(sessionId, signal));
}
export async function handleTextbookDevices(rpc, sessionId, revoke, signal) {
    return rpc.ctx.studentTextbooks.devices(await rpc.textbookAgent(sessionId, signal), revoke);
}
export async function handleTextbookUpload(rpc, sessionId, request, signal) {
    const { data, ...metadata } = jsonSchema.object({
        bookId: jsonSchema.string(),
        pageId: jsonSchema.string(),
        position: jsonSchema.number(),
        printedPage: jsonSchema.string(),
        requestId: jsonSchema.string().optional(),
        data: jsonSchema.string().min(1).max(27962028).regex(/^[A-Za-z0-9+/]*={0,2}$/u),
    }).strict().parse(request);
    return { page: await rpc.ctx.studentTextbooks.upload(await rpc.textbookAgent(sessionId, signal), metadata, Buffer.from(data, 'base64')) };
}
export async function handleTextbookAudioUpload(rpc, sessionId, request, signal) {
    const input = audioUploadSchema.parse(request);
    const { lesson } = selectedKnowledgeLesson((await rpc.readCatalog(sessionId, signal, 'Read the textbook catalog before importing audio.', false)).books, input);
    return rpc.withRecords(sessionId, signal, ({ store }) => store.audio.upload(input, lesson, signal));
}
export async function handleTextbookAudioRemove(rpc, sessionId, bookId, audioId, signal) {
    await rpc.withRecords(sessionId, signal, ({ store }) => { store.audio.remove(bookId, audioId); });
}
export async function handleTextbookImage(rpc, sessionId, bookId, pageId, kind, index, candidate, revision, signal) {
    const result = await rpc.ctx.studentTextbooks.file(await rpc.textbookAgent(sessionId, signal), bookId, pageId, kind, index, candidate, revision);
    return { data: result.bytes.toString('base64'), mediaType: result.mediaType };
}
//# sourceMappingURL=textbooks.js.map