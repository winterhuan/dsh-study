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
    if (!agent.session.header.cwd || agent.session.header.origin === 'subagent' || agent.session.id.startsWith('textbook-')) return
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
    const draft = store.audio.saveTranscript({ ...timing, action: 'save', revision: 0, requestId: 'timing', segments: [{ id: 'first', start: 0, end: 1, text: 'Hello, Lily.' }, { id: 'second', start: 1, end: 2, text: 'How are you?' }, { id: 'third', start: 2, end: 3, text: 'I am fine.' }] }, recording.duration)
    store.audio.saveTranscript({ ...timing, action: 'review', revision: draft.revision, requestId: 'review-timing' }, recording.duration)
    await ctx.studentMistakes.command(agent, { action: 'create', id: 'learning-intake', operationId: 'capture', revision: 0, title: '数学 · 隔离验收原题', subject: 'math', date: '2026-12-08' })
    await ctx.studentMistakes.upload(agent, 'learning-intake', 'photo', photo)
    await ctx.studentMistakes.command(agent, { action: 'save', operationId: 'question', revision: 0, question: { id: 'learning-mistake', batchId: 'learning-intake', number: '1', stem: '27 + 8 = ?', answer: '34', reference: '35', note: '先凑整十', judgment: 'wrong', grading: 'parent', confirmed: true, links: [], regions: [{ pageId: 'photo', x: 0, y: 0, width: 1, height: 1 }] } })
    await books.command({ action: 'create', id: 'math-book', title: '数学 · 加法', subject: 'math', expectedPages: 1 }, model)
    let mathPage = await books.upload({ bookId: 'math-book', pageId: 'addition', position: 1, printedPage: '1' }, photo)
    mathPage = await books.savePage({ ...mathPage, status: 'parsing', job: { id: 'math-fixture', model } }, mathPage.revision)
    const mathText = '# 进位加法\n\n先凑成整十，再加剩下的数。\n\n27 + 8：27 加 3 到 30，再加 5 得 35。'
    mathPage = await books.parsed(mathPage, mathText, [], [])
    mathPage = (await books.command({ action: 'edit', bookId: mathPage.bookId, pageId: mathPage.id, revision: mathPage.revision, markdown: mathText, position: 1, printedPage: '1', confirm: true, useCandidate: false }, model)).page
    const mathContent = { bookId: mathPage.bookId, pages: [{ id: mathPage.id, sha256: mathPage.sha256, contentSha256: hash(mathText), contentPath: mathPage.content.path, position: 1 }], lessons: [{ id: 'addition', unit: '加法', title: '进位加法', pageIds: [mathPage.id], supplemental: false }], concepts: [] }
    const mathIndex = { format: 1, ...mathContent, review: { model: 'jev-fixture', candidateSha256: hash(JSON.stringify(mathContent)), at: new Date().toISOString(), requests: ['b'.repeat(64)], minimumScore: 1, threshold: 0.7 } }
    await books.saveRecord('.study/textbooks/math-book/knowledge.json', mathIndex, undefined)
    await ctx.studentMistakes.command(agent, { action: 'save', operationId: 'question-two', revision: 0, question: { id: 'learning-mistake-two', batchId: 'learning-intake', number: '2', stem: '26 + 7 = ?', answer: '32', reference: '33', note: '练习凑十', judgment: 'wrong', grading: 'parent', confirmed: true, links: [{ bookId: 'math-book', pageId: 'addition', contentSha256: hash(mathText), indexSha256: mathIndex.review.candidateSha256, lessonId: 'addition', label: '数学 · 加法 · 1 · 进位加法' }], regions: [{ pageId: 'photo', x: 0, y: 0, width: 1, height: 1 }] } })
    await writeFile(join(agent.session.header.cwd, 'learning-fixture.json'), JSON.stringify({ sessionId: agent.session.id, recording, index }))
  })
  class Fixture extends LlmAdapter {
    async listModels(provider) { return [{ provider, id: 'textbook-fixture', name: 'Learning acceptance fixture', inputModalities: ['text', 'image'], contextWindow: 128000, maxTokens: 8000 }] }
    async *stream(options) {
      const lastUser = options.messages.findLastIndex(message => message.role === 'user' && message.content.some(part => part.type === 'text' && /请加载 openmaic-teach|直接按 openmaic-teach 原则辅导我|按下列顺序(?:练习|辅导)同组错题|这是我的本次练习作答|开始学习/u.test(part.text)))
      const turn = options.messages.slice(lastUser)
      const prompt = turn[0]?.content.filter(part => part.type === 'text').map(part => part.text).join('\n') ?? ''
      const groupMessage = options.messages.findLast(message => message.role === 'user' && message.content.some(part => part.type === 'text' && /按下列顺序(?:练习|辅导)同组错题/u.test(part.text)))
      const order = groupMessage?.content.flatMap(part => part.type === 'text' ? part.text.split('\n\n').filter(text => ['27 + 8 = ?', '26 + 7 = ?'].includes(text)) : []) ?? []
      const card = question => '<div class="card"><h3>' + question + '</h3><label>我的回答 <input id="answer"></label><button class="btn" onclick="window.openmaicSubmitAnswer(this.parentNode.querySelector(&quot;h3&quot;).textContent,this.parentNode.querySelector(&quot;input&quot;).value)">提交回答</button></div>'
      let call
      let reply = '欢迎。这是隔离验收会话，请从右侧选择材料开始。'
      if (options.tools?.some(tool => tool.name === 'study_assist_submit')) {
        const input = JSON.parse(options.messages.findLast(message => message.role === 'user' && message.content.some(part => part.type === 'text' && part.text.startsWith('{"question":'))).content.find(part => part.type === 'text').text)
        if (!options.messages.some(message => message.role === 'tool')) call = ['study_assist_submit', { json: JSON.stringify({ suggestions: [{ candidate: 0, quote: '先凑成整十，再加剩下的数。', reason: '这道题需要将个位相加并进位，课页提供凑十方法。' }] }) }]
        else reply = '关联建议已返回，等待人工核对。'
        if (!input.candidates[0].text.includes('先凑成整十')) throw new Error('Missing matching textbook evidence')
      } else if (prompt.includes('请加载 openmaic-teach') || prompt.includes('直接按 openmaic-teach 原则辅导我') || /按下列顺序(?:练习|辅导)同组错题/u.test(prompt)) {
        if (options.tools?.some(tool => tool.name === 'study_activity')) throw new Error('Unexpected retired activity tool')
        if (prompt.includes('独立重做')) {
          if (!prompt.includes('27 + 8 = ?') || !turn[0].content.some(part => part.type === 'image')) throw new Error('Missing selected mistake and source image')
        } else {
          if (!prompt.includes('Hello, Lily. How are you?') && !prompt.includes('先凑成整十')) throw new Error('Missing selected textbook')
          if (prompt.includes('示范录音') && !prompt.includes('0–1s Hello, Lily.')) throw new Error('Missing reviewed audio context')
        }
        const completed = turn.filter(message => message.role === 'tool').length
        if (completed === 0) call = ['skill', { name: 'openmaic-teach' }]
        else if (completed === 1) call = ['skill', { name: 'openmaic-render' }]
        else if (completed === 2) call = ['openmaic_render', {
          title: 'OpenMAIC 练一练',
          fragment: prompt.includes('新的独立练习') ? card('26 + 7 = ?') : prompt.includes('先凑成整十') ? card('27 + 8 = ?') : prompt.includes('按下列顺序练习同组错题') ? card(order[0]) : prompt.includes('独立重做')
            ? `<div class="card"><h3>27 + 8 = ?</h3><label>我的回答 <input id="answer"></label><button class="btn" onclick="window.openmaicSubmitAnswer('27 + 8 = ?',document.querySelector('#answer').value)">提交回答</button><p id="result"></p></div>`
            : `<div class="card"><h3>How are you?</h3><label>我的回答 <input id="answer"></label><button class="btn" onclick="window.openmaicSubmitAnswer('How are you?',document.querySelector('#answer').value)">提交回答</button></div>`,
        }]
        else reply = '我们一起练习。试过后，在聊天里告诉我你的想法。'
      } else if (prompt.includes('这是我的本次练习作答')) {
        const completed = turn.filter(message => message.role === 'tool' && message.name !== 'study_learning_feedback').length
        const position = order.findIndex(question => prompt.includes(question))
        const expected = order[position] === '26 + 7 = ?' ? '33' : '35'
        if (position >= 0 && prompt.includes('我的回答：' + expected)) {
          if (position + 1 < order.length && completed === 0) call = ['openmaic_render', { title: '下一道所选题目', fragment: card(order[position + 1]) }]
          else reply = position + 1 < order.length ? '已收到本题作答，请继续下一道所选题目。' : '两道所选题目的实际作答均已收到。'
        } else if (prompt.includes('27 + 8') && prompt.includes('我的回答：35') && completed === 0) call = ['openmaic_render', { title: '同类题再试试', fragment: `<div class="card"><p>27 加 3 到 30，再加 5 是 35。现在试试 26 + 7。</p><label>我的回答 <input id="answer"></label><button class="btn" onclick="window.openmaicSubmitAnswer('26 + 7 = ?',document.querySelector('#answer').value)">提交回答</button></div>` }]
        else reply = prompt.includes('来源：听读') ? '已收到这句的实际听辨与跟读记录。请回放对照，再继续下一句。' : prompt.includes('我的回答：34') ? '先想一想：27 还差几可以凑成 30？' : prompt.includes('我的回答：33') ? '26 加 4 到 30，再加 3 是 33。你完成了这道同类题。' : '收到你的真实回答，我们继续练习。'
      }
      if (prompt.includes('这是我的本次练习作答') && !turn.some(message => message.role === 'assistant' && message.content.some(part => part.type === 'tool-call' && part.name === 'study_learning_feedback'))) {
        const attemptId = prompt.match(/本次作答身份：([^。]+)/u)?.[1]
        if (!attemptId) throw new Error('Missing actual attempt identity')
        call = ['study_learning_feedback', { attemptId, outcome: prompt.includes('我的回答：34') ? 'incorrect' : 'unknown', hint: 'unknown', reason: prompt.includes('我的回答：34') ? '27 加 8 应为 35，本次回答为 34，需要再练习进位。' : '已收到真实作答；此验收模型不推断未验证的正确性与提示情况。' }]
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
