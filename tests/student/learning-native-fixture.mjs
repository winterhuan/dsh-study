/** Deterministic model for isolated real-client acceptance, with synthetic materials only. */
import { createRequire } from 'node:module'
import { randomUUID, createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { TextbookStore } from '../../lib/types/student/textbooks/store.js'
import { applicationStudyFiles } from '../../lib/types/student/files/application.js'
const runtime = createRequire(process.env.STUDENT_TEST_DSH_BIN)
const { LlmAdapter } = await import(pathToFileURL(runtime.resolve('@deepseek-ai/dsh-llm')))
const hash = value => createHash('sha256').update(value).digest('hex')
export const inject = ['llm', 'studentRecords', 'studentMistakes', 'sessions', 'agents']
export function apply(ctx) {
  ctx.on('agent/created', async ({ agent }) => {
    if (!agent.session.header.cwd || agent.session.header.origin === 'subagent') return
    const store = ctx.studentRecords.current(agent.session.header.cwd), exec = { agent, signal: new AbortController().signal }
    if (store.read('.study/textbooks/learning-book/book.json')) return
    const books = new TextbookStore(agent.session.header.cwd, applicationStudyFiles(exec)), model = { provider: 'textbook-fixture', model: 'textbook-fixture' }
    await books.command({ action: 'create', id: 'learning-book', title: '英语 · 隔离验收材料', subject: 'english', expectedPages: 1 }, model)
    const photo = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="white"/><text x="60" y="100" font-size="36">Hello, Lily. How are you?</text><text x="60" y="170" font-size="36">I am fine. Thank you.</text></svg>')).png().toBuffer()
    let page = await books.upload({ bookId: 'learning-book', pageId: 'page-one', position: 1, printedPage: '1' }, photo)
    page = await books.savePage({ ...page, status: 'parsing', job: { id: 'fixture', model } }, page.revision)
    const markdown = '# Unit 8 · Greetings\n\nHello, Lily. How are you?\n\nI am fine. Thank you.'
    page = await books.parsed(page, markdown, [], [])
    page = (await books.command({ action: 'edit', bookId: page.bookId, pageId: page.id, revision: page.revision, markdown, position: 1, printedPage: '1', confirm: true, useCandidate: false }, model)).page
    const content = { bookId: page.bookId, pages: [{ id: page.id, sha256: page.sha256, contentSha256: hash(markdown), contentPath: page.content.path, position: 1 }], lessons: [{ id: 'greetings', unit: 'Unit 8', title: 'Greetings', pageIds: [page.id], supplemental: false }], concepts: [] }
    const index = { format: 1, ...content, review: { model: 'jev-fixture', candidateSha256: hash(JSON.stringify(content)), at: new Date().toISOString(), requests: ['a'.repeat(64)], minimumScore: 1, threshold: 0.7 } }
    await books.saveRecord('.study/textbooks/learning-book/knowledge.json', index, undefined)
    const audio = await readFile(new URL('./fixtures/learning-example.wav', import.meta.url))
    const recording = await store.audio.upload({ bookId: page.bookId, lessonId: 'greetings', indexSha256: index.review.candidateSha256, title: 'Unit 8 示例音频（合成配音）', description: '隔离验收素材', filename: 'example.wav', data: audio.toString('base64') }, content.lessons[0], exec.signal)
    await ctx.studentMistakes.command(agent, { action: 'create', id: 'learning-intake', operationId: 'capture', revision: 0, title: '数学 · 隔离验收原题', subject: 'math', date: '2026-12-08' })
    await ctx.studentMistakes.upload(agent, 'learning-intake', 'photo', photo)
    await ctx.studentMistakes.command(agent, { action: 'save', operationId: 'question', revision: 0, question: { id: 'learning-mistake', batchId: 'learning-intake', number: '1', stem: '27 + 8 = ?', answer: '34', reference: '35', note: '先凑整十', judgment: 'wrong', grading: 'parent', confirmed: true, links: [], regions: [{ pageId: 'photo', x: 0, y: 0, width: 1, height: 1 }] } })
    await writeFile(join(agent.session.header.cwd, 'learning-fixture.json'), JSON.stringify({ sessionId: agent.session.id, recording, index }))
  })
  class Fixture extends LlmAdapter {
    async listModels(provider) { return [{ provider, id: 'textbook-fixture', name: 'Learning acceptance fixture', inputModalities: ['text', 'image'], contextWindow: 128000, maxTokens: 8000 }] }
    async *stream(options) {
      const agent = ctx.agents.get(options.sessionId), store = ctx.studentRecords.current(agent.session.header.cwd)
      const last = [...options.messages].reverse().find(m => m.role === 'user' && m.content.some(p => p.type === 'text' && /学习活动 [a-zA-Z0-9_-]+/u.test(p.text)))
      const text = last?.content.filter(p => p.type === 'text').map(p => p.text).join('\n') ?? ''
      const match = /学习活动 ([a-zA-Z0-9_-]+)/u.exec(text)
      let call, reply = '欢迎。这是隔离验收会话，请从右侧选择材料开始。'
      if (match) {
        const activity = store.learning.get(store.courseOwner(), match[1], agent.session.id)
        const attempt = activity.attempts.at(-1)
        if (text.includes('本次学习已结束')) reply = '本次学习已结束。回答和使用提示的记录都已保存，可以随时回看。'
        else if (attempt && text.includes('已保存尝试') && !attempt.skipped && !attempt.feedback.length) call = { action: 'feedback', id: activity.id, attemptId: attempt.id, feedback: '这是辅导建议：先把已知条件说清楚，再检查自己的答案。', judgment: 'unknown' }
        else if (!activity.questions.length && activity.state === 'active') call = { action: 'question', id: activity.id, question: { prompt: '听到 How are you? 时，可以怎样回答？', type: 'single', options: [{ id: 'fine', text: 'I am fine. Thank you.' }, { id: 'bye', text: 'Goodbye.' }], hints: ['想一想对方是在问候还是告别。'], presentation: activity.source.audio ? 'card' : 'native' } }
        else reply = attempt ? '你的回答已保存。可以查看辅导建议，或者在输入框继续提问。' : '材料已准备好。请先独立尝试题卡中的问题。'
      }
      if (call) {
        const id = randomUUID(), name = 'study_activity'
        if (!options.tools?.some(t => t.name === name)) throw new Error('Missing study_activity')
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: JSON.stringify(call) }
        yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: JSON.stringify(call) } }
        yield { type: 'finish', reason: { kind: 'tool-calls' } }
      } else {
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text: reply }
        yield { type: 'block-end', index: 0, block: { type: 'text', text: reply } }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
    }
  }
  ctx.effect(() => ctx.llm.registerAdapter(['textbook-fixture'], new Fixture()))
}
