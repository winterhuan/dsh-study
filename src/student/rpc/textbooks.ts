/** Textbook library, device pairing, uploads, audio attachments, and page image RPC handlers. */
import { createHash } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { z as jsonSchema } from 'zod'
import { isStudentTaskSession } from '../task-session.ts'
import type { TextbookReply } from '../textbooks/schema.ts'
import type { TextbookDevice, TextbookPairing } from '../textbooks/service.ts'
import { selectedKnowledgeLesson } from '../knowledge/read.ts'
import { audioUploadSchema, type AudioUpload, type LessonAudio } from '../knowledge/audio-schema.ts'
import type { StudentJsonValue, StudentSessionId } from '../types.ts'
import type { StudentRpcContext } from './context.ts'

export async function handleTextbooks(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: StudentJsonValue,
  signal: AbortSignal,
): Promise<TextbookReply> {
  return rpc.ctx.studentTextbooks.command(await rpc.textbookAgent(sessionId, signal), request)
}

export async function handleTextbookTaskSessions(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  signal: AbortSignal,
): Promise<{ id: string; title: string; createdAt: number }[]> {
  const header = await rpc.resolveMainSessionHeader(sessionId, '请选择一个学习工作区')
  const directory = join(rpc.ctx.studentRecords.root, 'student-imports', createHash('sha256').update(header.cwd!).digest('hex'))
  let cwd: string
  try { cwd = await realpath(directory) }
  catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return []
    throw error
  }
  const records = (await rpc.ctx.sessionQuery.listSessions(signal))
    .filter(record => record.header.cwd === cwd && isStudentTaskSession(record.header.id) && !record.header.parentSession && record.header.origin !== 'subagent')
    .sort((left, right) => right.header.createdAt - left.header.createdAt)
    .slice(0, 100)
  const titles = await rpc.ctx.sessionQuery.readTitleSnapshots(records.map(record => record.header.id), signal)
  return rpc.wire(records.map(({ header: task }, index) => ({
    id: task.id,
    title: titles[index]?.status === 'fulfilled' ? titles[index].value.title?.title ?? '' : '',
    createdAt: task.createdAt,
  })))
}

export async function handleTextbookPair(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  signal: AbortSignal,
): Promise<TextbookPairing> {
  return rpc.ctx.studentTextbooks.pair(await rpc.textbookAgent(sessionId, signal))
}

export async function handleTextbookDevices(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  revoke: string | undefined,
  signal: AbortSignal,
): Promise<TextbookDevice[]> {
  return rpc.ctx.studentTextbooks.devices(await rpc.textbookAgent(sessionId, signal), revoke)
}

export async function handleTextbookUpload(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: { bookId: string; pageId: string; position: number; printedPage: string; requestId?: string; data: string },
  signal: AbortSignal,
): Promise<TextbookReply> {
  const { data, ...metadata } = jsonSchema.object({
    bookId: jsonSchema.string(),
    pageId: jsonSchema.string(),
    position: jsonSchema.number(),
    printedPage: jsonSchema.string(),
    requestId: jsonSchema.string().optional(),
    data: jsonSchema.string().min(1).max(27962028).regex(/^[A-Za-z0-9+/]*={0,2}$/u),
  }).strict().parse(request)
  return { page: await rpc.ctx.studentTextbooks.upload(await rpc.textbookAgent(sessionId, signal), metadata, Buffer.from(data, 'base64')) }
}

export async function handleTextbookAudioUpload(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: AudioUpload,
  signal: AbortSignal,
): Promise<LessonAudio> {
  const input = audioUploadSchema.parse(request)
  const { lesson } = selectedKnowledgeLesson((await rpc.readCatalog(sessionId, signal, 'Read the textbook catalog before importing audio.', false)).books, input)
  return rpc.withRecords(sessionId, signal, ({ store }) => store.audio.upload(input, lesson, signal))
}

export async function handleTextbookAudioRemove(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  bookId: string,
  audioId: string,
  signal: AbortSignal,
): Promise<void> {
  await rpc.withRecords(sessionId, signal, ({ store }) => { store.audio.remove(bookId, audioId) })
}

export async function handleTextbookImage(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  bookId: string,
  pageId: string,
  kind: 'original' | 'asset',
  index: number,
  candidate: boolean,
  revision: number,
  signal: AbortSignal,
): Promise<{ data: string; mediaType: string }> {
  const result = await rpc.ctx.studentTextbooks.file(await rpc.textbookAgent(sessionId, signal), bookId, pageId, kind, index, candidate, revision)
  return { data: result.bytes.toString('base64'), mediaType: result.mediaType }
}
