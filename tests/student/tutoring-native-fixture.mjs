/** Deterministic tutoring UI fixture; loaded only by textbook-web's isolated profile. */
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const runtime = createRequire(process.env.STUDENT_TEST_DSH_BIN)
const { LlmAdapter } = await import(pathToFileURL(runtime.resolve('@deepseek-ai/dsh-llm')))
export const inject = ['llm', 'studentRecords', 'studentOpenmaic']
const hash = text => createHash('sha256').update(text).digest('hex')

export function apply(ctx) {
  ctx.on('agent/created', ({ agent }) => {
    if (agent.session.header.origin === 'subagent') return
    const store = ctx.studentRecords.current(agent.session.header.cwd)
    const id = 'tutoring-preview'
    if (store.interactive(id)) return
    const now = new Date().toISOString()
    const owner = { learnerId: 'fixture-child', termId: 'fixture-term' }
    store.commit([{ path: '.study/settings.json', expected: null, body: JSON.stringify({ format: 2, kind: 'term-settings', ...owner, revision: 1, updatedAt: Date.now(), profile: { nickname: '体验学生', schoolAlias: '测试学校', region: '上海市', grade: 2, term: 'first', schoolYear: '2026–2027', schoolSystem: 'five-four', parentConfirmation: '隔离验收档案' }, materials: [], courses: [] }) }])
    const title = '我是什么（隔离验收）'
    const source = '水变成汽，升到天空，变成极小极小的点儿，连成一片。雨落下来，冰雹打下来，雪花飘下来。'
    store.admitInteractive(id, { id, requestId: id, hash: hash(id), sessionId: agent.session.id, ...owner, selection: { bookId: 'fixture-book', indexSha256: hash(source), mode: 'course', target: { lessonId: 'water' } }, title, subject: 'chinese', sourcePath: 'fixture-book', sourceHash: hash(source), createdAt: Date.now() }, source, { id, blockId: id, title, ...owner, createdAt: now, updatedAt: now, base: 'https://fixture.invalid', learnerKey: 'fixture-key', classroomId: 'fixture-stage', requirement: '理解水的变化和课文动词', status: 'ready' }, [])
    store.saveInteractive(id, 'result', [{ id: 'snow', question: '课文用哪个词写雪花落下来的样子？\nA. 落\nB. 打\nC. 飘', answer: ['B'], grade: 0, feedback: '请比较雨、冰雹、雪的动作。' }])
  })
  ctx.effect(() => {
    const original = ctx.studentOpenmaic.feedback
    ctx.studentOpenmaic.feedback = () => ({ prepare: async () => ({ binding: {} }), read: async () => ({ observations: [] }) })
    return () => { ctx.studentOpenmaic.feedback = original }
  })
  class Fixture extends LlmAdapter {
    index = 0
    async listModels(provider) { return [{ provider, id: 'textbook-fixture', name: 'Tutoring fixture', inputModalities: ['text', 'image'], contextWindow: 128000, maxTokens: 8000 }] }
    async *stream(options) {
      const step = this.index++
      let call
      if (step === 0) call = ['study_course', { action: 'read', id: 'tutoring-preview' }]
      else if (step === 1) call = ['openmaic_widget', { title: '试试看：雪花怎样落下', widgetType: 'simulation', html: '<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width"><style>body{font:18px/1.6 sans-serif;background:#fff;color:#202020;padding:20px}button{font:inherit;padding:10px 24px}p{white-space:normal}</style></head><body><h2>雪花怎样落下？</h2><p>试着用手做一做雪花飘落的动作。</p><button onclick="this.nextElementSibling.textContent=\'你发现了什么？回到聊天里告诉我。\'">试一试</button><p role="status"></p></body></html>' }]
      else if (step === 2) call = ['openmaic_render', { title: '想一想', fragment: '<h2>雪花和冰雹</h2><p>哪个动作更轻？用自己的话说一说。</p>' }]
      else if (step === 3) call = ['openmaic_slide', { title: '回到课文', slide: { background: { type: 'solid', color: '#ffffff' }, elements: [{ id: 'title', type: 'text', left: 80, top: 80, width: 1080, height: 150, content: '<p>雨落下来，冰雹打下来，雪花飘下来。</p>', defaultFontName: '', defaultColor: '#333333' }] } }]
      if (call) {
        const [name, args] = call, id = randomUUID()
        assert.ok(options.tools.some(tool => tool.name === name), `Missing ${name}`)
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: JSON.stringify(args) }
        yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: JSON.stringify(args) } }
        yield { type: 'finish', reason: { kind: 'tool-calls' } }
      } else {
        const reply = '看一看下方的小练习，再用自己的话告诉我雪花的动作。'
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text: reply }
        yield { type: 'block-end', index: 0, block: { type: 'text', text: reply } }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
    }
  }
  ctx.effect(() => ctx.llm.registerAdapter(['textbook-fixture'], new Fixture()))
}
