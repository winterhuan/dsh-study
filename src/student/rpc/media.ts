/** Speech synthesis, explainer MP4 rendering, and audio transcript RPC handlers. */
import type { Agent } from '@deepseek-ai/dsh-agent'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { speechConfig, speechLanguage } from '../knowledge/speech-config.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../video/schema.ts'
import { renderExplainerMp4 } from '../video/service.ts'
import { transcribe } from '../knowledge/transcribe.ts'
import { transcriptCommandSchema, type AudioTranscript, type TranscriptCommand } from '../knowledge/transcript.ts'
import { canonical } from '../learning/shared.ts'
import type { StudentSessionId } from '../types.ts'
import { badRequest, type StudentRpcContext } from './context.ts'

export async function handleSynthesizeSpeech(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: TtsRequest,
  signal: AbortSignal,
): Promise<TtsReply> {
  signal.throwIfAborted()
  await rpc.resolveMainSessionHeader(sessionId, '请选择一个学习会话', false)
  return rpc.synthesizeSpeechInternal(request, AbortSignal.any([signal, rpc.shutdown.signal]))
}

export async function handleRenderExplainerMp4(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: RenderExplainerMp4Request,
  signal: AbortSignal,
): Promise<RenderExplainerMp4Reply> {
  signal.throwIfAborted()
  const header = await rpc.resolveMainSessionHeader(sessionId, '请选择一个学习工作区后再导出视频')
  try {
    return await rpc.trackJob(renderExplainerMp4({
      request,
      workspaceDir: header.cwd!,
      ffmpegPath: rpc.config.speech?.ffmpegPath ?? 'ffmpeg',
      signal: AbortSignal.any([signal, rpc.shutdown.signal]),
      synthesizeSpeech: (ttsReq, ttsSignal) => rpc.synthesizeSpeechInternal(ttsReq, ttsSignal),
    }))
  } catch (error) {
    if (error instanceof RemoteError) throw error
    throw badRequest(error instanceof Error ? error.message : '本地导出 MP4 失败')
  }
}

async function generateTranscript(
  rpc: StudentRpcContext,
  agent: Agent,
  sessionId: StudentSessionId,
  request: Extract<TranscriptCommand, { action: 'generate' }>,
  signal: AbortSignal,
): Promise<AudioTranscript> {
  const records = agent.ctx.get('studentRecords')!, workspace = agent.session.header.cwd!, store = records.ensure({ agent, signal })
  const audio = store.audio.list(request.bookId).find(item => item.id === request.audioId && item.sha256 === request.sha256)
  if (!audio) throw new Error('音频已变化，请重新打开')
  const bytes = await store.audio.bytesAsync(audio), prior = store.audio.transcriptReceipt(request)
  if (prior) return prior
  if ((store.audio.transcript(audio.id, audio.sha256)?.revision ?? 0) !== request.revision) throw new Error('分句已更新，请重新打开')
  const catalog = await rpc.knowledge(sessionId, { kind: 'catalog' }, signal)
  const book = catalog.kind === 'catalog' ? catalog.books.find(item => item.book.id === audio.bookId) : undefined
  const reference: string[] = []
  for (const pageId of audio.pageIds.slice(0, 20)) {
    const page = book?.pages.find(item => item.id === pageId && item.status === 'confirmed')
    if (!page) continue
    const result = await rpc.knowledge(sessionId, { kind: 'page', bookId: audio.bookId, pageId, revision: page.revision }, signal)
    if (result.kind === 'page') reference.push(result.markdown.slice(0, 4000))
  }
  const speech = rpc.config.speech ?? speechConfig({})
  const segments = await transcribe(
    rpc.ctx,
    agent,
    audio,
    bytes,
    reference.join('\n').slice(0, 16000),
    { ...speech, language: speechLanguage(speech, book?.book.subject) },
    AbortSignal.any([signal, AbortSignal.timeout(rpc.assistanceTimeoutMs)]),
  )
  return records.run(workspace, async () => {
    signal.throwIfAborted()
    if (!store.audio.list(request.bookId).some(item => item.id === audio.id && item.sha256 === audio.sha256)) throw new Error('音频已移除，请重新打开')
    await store.audio.bytesAsync(audio)
    return store.audio.saveTranscript(request, audio.duration, segments)
  })
}

export async function handleLearningTranscript(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  command: TranscriptCommand,
  signal: AbortSignal,
): Promise<AudioTranscript | null> {
  const request = transcriptCommandSchema.parse(command)
  const agent = await rpc.textbookAgent(sessionId, signal)
  const records = agent.ctx.get('studentRecords')!
  if (request.action === 'generate') {
    const key = canonical([agent.session.header.cwd, request.requestId]), hash = canonical(request)
    const existing = rpc.assistance.get(key)
    if (existing) { if (existing.hash !== hash) throw new Error('请求身份已用于其他分句参数'); return existing.task }
    const task = generateTranscript(rpc, agent, sessionId, request, AbortSignal.any([signal, rpc.shutdown.signal]))
    rpc.assistance.set(key, { hash, task })
    try { return await rpc.trackJob(task) } finally { rpc.assistance.delete(key) }
  }
  return records.run(agent.session.header.cwd!, async () => {
    signal.throwIfAborted()
    const store = request.action === 'read' ? records.current(agent.session.header.cwd!) : records.ensure({ agent, signal })
    const audio = store.audio.list(request.bookId).find(item => item.id === request.audioId && item.sha256 === request.sha256)
    if (!audio) throw new Error('音频已变更，请重新打开音频详情')
    await store.audio.bytesAsync(audio)
    return rpc.wire(request.action === 'read'
      ? store.audio.transcript(audio.id, audio.sha256) ?? null
      : store.audio.saveTranscript(request, audio.duration))
  })
}
