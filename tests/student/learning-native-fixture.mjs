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
    const timing = { bookId: page.bookId, audioId: recording.id, sha256: recording.sha256 }
    const draft = store.audio.saveTranscript({ ...timing, action: 'save', revision: 0, requestId: 'timing', segments: [{ id: 'first', start: 0, end: 1, text: 'Hello, Lily.' }, { id: 'second', start: 1, end: 2, text: 'How are you?' }] }, recording.duration)
    store.audio.saveTranscript({ ...timing, action: 'review', revision: draft.revision, requestId: 'review-timing' }, recording.duration)
    await ctx.studentMistakes.command(agent, { action: 'create', id: 'learning-intake', operationId: 'capture', revision: 0, title: '数学 · 隔离验收原题', subject: 'math', date: '2026-12-08' })
    await ctx.studentMistakes.upload(agent, 'learning-intake', 'photo', photo)
    await ctx.studentMistakes.command(agent, { action: 'save', operationId: 'question', revision: 0, question: { id: 'learning-mistake', batchId: 'learning-intake', number: '1', stem: '27 + 8 = ?', answer: '34', reference: '35', note: '先凑整十', judgment: 'wrong', grading: 'parent', confirmed: true, links: [], regions: [{ pageId: 'photo', x: 0, y: 0, width: 1, height: 1 }] } })
    await writeFile(join(agent.session.header.cwd, 'learning-fixture.json'), JSON.stringify({ sessionId: agent.session.id, recording, index }))
  })
  class Fixture extends LlmAdapter {
    async listModels(provider) { return [{ provider, id: 'textbook-fixture', name: 'Learning acceptance fixture', inputModalities: ['text', 'image'], contextWindow: 128000, maxTokens: 8000 }] }
    async *stream(options) {
      const lastUser = options.messages.findLastIndex(message => message.role === 'user' && message.content.some(part => part.type === 'text' && /请加载 openmaic-teach|这是我的本次练习作答|开始学习/u.test(part.text)))
      const turn = options.messages.slice(lastUser)
      const prompt = turn[0]?.content.filter(part => part.type === 'text').map(part => part.text).join('\n') ?? ''
      let call
      let reply = '欢迎。这是隔离验收会话，请从右侧选择材料开始。'
      if (prompt.includes('请加载 openmaic-teach')) {
        if (options.tools?.some(tool => tool.name === 'study_activity')) throw new Error('Unexpected retired activity tool')
        if (prompt.includes('独立重做')) {
          if (!prompt.includes('27 + 8 = ?') || !turn[0].content.some(part => part.type === 'image')) throw new Error('Missing selected mistake and source image')
        } else {
          if (!prompt.includes('Hello, Lily. How are you?')) throw new Error('Missing selected textbook')
          if (prompt.includes('示范录音') && !prompt.includes('0–1s Hello, Lily.')) throw new Error('Missing reviewed audio context')
        }
        const completed = turn.filter(message => message.role === 'tool').length
        if (completed === 0) call = ['skill', { name: 'openmaic-teach' }]
        else if (completed === 1) call = ['skill', { name: 'openmaic-render' }]
        else if (completed === 2) call = ['openmaic_render', {
          title: 'OpenMAIC 练一练',
          fragment: prompt.includes('独立重做')
            ? `<div class="card"><h3>27 + 8 = ?</h3><label>我的回答 <input id="answer"></label><button class="btn" onclick="window.openmaicSubmitAnswer('27 + 8 = ?',document.querySelector('#answer').value)">提交回答</button><p id="result"></p></div>`
            : `<div class="card"><h3>How are you?</h3><label>我的回答 <input id="answer"></label><button class="btn" onclick="window.openmaicSubmitAnswer('How are you?',document.querySelector('#answer').value)">提交回答</button></div>`,
        }]
        else reply = '我们一起练习。试过后，在聊天里告诉我你的想法。'
      } else if (prompt.includes('这是我的本次练习作答')) {
        const completed = turn.filter(message => message.role === 'tool').length
        if (prompt.includes('27 + 8') && prompt.includes('我的回答：35') && completed === 0) call = ['openmaic_render', { title: '同类题再试试', fragment: `<div class="card"><p>27 加 3 到 30，再加 5 是 35。现在试试 26 + 7。</p><label>我的回答 <input id="answer"></label><button class="btn" onclick="window.openmaicSubmitAnswer('26 + 7 = ?',document.querySelector('#answer').value)">提交回答</button></div>` }]
        else reply = prompt.includes('来源：听读') ? '已收到这句的实际听辨与跟读记录。请回放对照，再继续下一句。' : prompt.includes('我的回答：34') ? '先想一想：27 还差几可以凑成 30？' : prompt.includes('我的回答：33') ? '26 加 4 到 30，再加 3 是 33。你完成了这道同类题。' : '收到你的真实回答，我们继续练习。'
      }
      if (call) {
        const id = randomUUID(), [name, args] = call
        if (!options.tools?.some(t => t.name === name)) throw new Error('Missing ' + name)
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: JSON.stringify(args) }
        yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: JSON.stringify(args) } }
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
