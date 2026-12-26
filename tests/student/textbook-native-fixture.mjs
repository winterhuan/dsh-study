/** Deterministic native Harness + HTTPS acceptance fixture, loaded only by the isolated test. */
import assert from 'node:assert/strict'
import { seedMistakeWeb } from './mistake-web-seed.mjs'
import { verifyMistakes } from './mistake-native-check.mjs'
import { createRequire } from 'node:module'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { request } from 'node:https'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const runtime = createRequire(process.env.STUDENT_TEST_DSH_BIN)
const { LlmAdapter, createUserMessage } = await import(pathToFileURL(runtime.resolve('@deepseek-ai/dsh-llm')))
const { defineTool } = await import(pathToFileURL(runtime.resolve('@deepseek-ai/dsh-tools')))
const controllerRoot = pathToFileURL(runtime.resolve('@deepseek-ai/dsh-api-session-controller'))
const { ApiSessionAgentController } = await import(new URL('./types/agent.js', controllerRoot))
const { HistoryController } = await import(new URL('./types/history/controller.js', controllerRoot))
const { WebController } = await import(new URL('./types/web/controller.js', controllerRoot))
export const inject = ['llm', 'tools', 'studentTextbooks', 'studentMistakes', 'agents', 'sessionTitle', 'sessionQuery', 'sessions', 'agentDefaultModel', 'agentPresets']

export function apply(ctx, config) {
  if (config.review) ctx.effect(() => {
    const original = globalThis.fetch
    globalThis.fetch = async (url, options) => {
      if (String(url) !== 'https://api.typesafe.ai/v1/systemone') return original(url, options)
      assert.equal(options.headers.Authorization, 'Bearer textbook-fixture-only')
      const body = JSON.parse(options.body)
      const answers = Object.fromEntries(Object.keys(body.questions).map(key => {
        const score = key === 'unsupported' || key === 'missing_text' && body.state.transcription?.includes('DRAFT-NEEDS-REPAIR') || key === 'definition' && body.state.concept?.definition === 'UNSUPPORTED' ? 0.05 : key === 'missing_illustration' ? 0.65 : 0.95
        return [key, { type: 'noul', noul: key.startsWith('missing_') ? 1 - score : score }]
      }))
      return Response.json({ model: 'jev-1.14.0', usage: { input_tokens: 100 }, answers })
    }
    return () => { globalThis.fetch = original }
  })
  const calls = []
  let failParse = false, autoFailures = 0
  const activeBatch = new Set(), batchSessions = new Set()
  ctx.on('agent/disposed', ({ agent }) => { activeBatch.delete(agent.id) })
  let maxBatch = 0
  const batchGate = Promise.withResolvers()
  class Fixture extends LlmAdapter {
    async listModels(provider) { return [await this.resolveModel(provider, provider)] }
    async resolveModel(provider, model) { return { provider, id: model, name: 'Textbook fixture', inputModalities: ['text', 'image'], context: { contextWindow: 128000 } } }
    async *stream(options) {
      if (options.system?.startsWith('Read this photographed exercise')) {
        const output = JSON.stringify({ questions: [{ number: '12', stem: '27 + 8 = ?', answer: '34', judgment: 'wrong', region: { x: 0.1, y: 0.1, width: 0.8, height: 0.6 } }] })
        assert.equal(options.tools, undefined)
        yield { type: 'text-delta', index: 0, text: output }
        yield { type: 'finish', reason: { kind: 'stop' } }
        return
      }
      const names = (options.tools ?? []).map(tool => tool.name)
      const parser = names.includes('textbook_submit')
      const generator = names.includes('textbook_knowledge_submit')
      const adjudicator = names.includes('textbook_review_submit')
      const organizer = names.includes('textbook_organization_submit')
      const recognizer = names.includes('mistake_submit')
      const workbookAssist = names.includes('study_assist_submit')
      if (workbookAssist) {
        assert.deepEqual(names, ['study_assist_submit'])
        if (options.messages.at(-1)?.role === 'tool') { yield { type: 'finish', reason: { kind: 'stop' } }; return }
        const parts = options.messages.filter(message => message.role === 'user').flatMap(message => message.content)
        const input = JSON.parse(parts.find(part => part.type === 'text' && part.text.startsWith('{')).text)
        const images = parts.filter(part => part.type === 'image')
        assert.ok(images.length >= 1, 'Workbook transcription must receive at least one photo')
        const hasKey = images.length > 1
        const questions = input.printedQuestions?.length
          ? input.printedQuestions.map((q, i) => ({ number: q.number, prompt: q.prompt, response: i === 0 ? '34' : '37', reference: hasKey ? (i === 0 ? '35' : '37') : '', visibility: 'readable', teacher: i === 0 ? 'wrong' : 'none' }))
          : [
              { number: '1', prompt: '计算：27 + 8 = （ ）', response: '34', reference: hasKey ? '35' : '', visibility: 'readable', teacher: 'wrong' },
              { number: '2', prompt: '计算：46 - 9 = （ ）', response: '', reference: hasKey ? '37' : '', visibility: 'blank', teacher: 'none' },
            ]
        const args = { json: JSON.stringify({ title: `同步练习 · 第 ${input.page} 页`, lessons: input.lessons?.[0]?.id ? [input.lessons[0].id] : [], questions }) }
        const id = randomUUID()
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index: 0, id, name: 'study_assist_submit', argumentsDelta: JSON.stringify(args) }
        yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name: 'study_assist_submit', arguments: JSON.stringify(args) } }
        yield { type: 'finish', reason: { kind: 'tool-calls' } }
        return
      }
      if (parser || generator || recognizer || adjudicator || organizer) {
        const active = ctx.agents.get(options.sessionId)
        assert.match(active.session.header.cwd, /student-imports/u, 'Import workers must use a separate background directory')
        if (config.ui) assert.equal(await ctx.get('workspaceRegistry').resolveByPath(active.session.header.cwd), undefined)
        assert.match(ctx.sessionTitle.get(active.session).title, /^(?:(课本解析|课本知识|课本复核) · .+ · 第 \d+ 张|(?:课本整理|错题识别) · .+)$/u)
      }
      if (recognizer) assert.deepEqual(names, ['mistake_submit'])
      if (generator) { assert.deepEqual(names, ['textbook_knowledge_submit']); assert.match(JSON.stringify(options.messages.filter(message => message.role === 'system')), /Ignore reward stickers and illegible handwriting/u) }
      if (!parser && !generator && !recognizer && !adjudicator && !organizer && !config.ui) assert.ok(names.includes('verify_textbooks'), `Missing verification tool; service ready: ${!!ctx.studentTextbooks}; tools: ${names.join(',')}`)
      calls.push({ parser, generator, recognizer, adjudicator, organizer, sessionId: options.sessionId, provider: options.provider, model: options.model, tools: names })
      if (organizer) {
        assert.deepEqual(names, ['textbook_organization_submit', 'textbook_photos'])
        const input = JSON.parse(options.messages.filter(message => message.role === 'user').flatMap(message => message.content).find(part => part.type === 'text' && part.text.startsWith('{"title":')).text)
        const tools = options.messages.filter(message => message.role === 'tool')
        if (tools.length >= 2) { yield { type: 'finish', reason: { kind: 'stop' } }; return }
        const name = tools.length ? 'textbook_organization_submit' : 'textbook_photos'
        if (tools.length) assert.ok(tools.flatMap(message => message.content).some(part => part.type === 'image'), 'Photo inspection must deliver durable images to the model')
        const sorting = input.title === '乱序课本' && input.photos.length === 3
        const good = sorting ? input.photos.find(page => page.position === 3).id : '', bad = sorting ? input.photos.find(page => page.position === 2).id : '', second = sorting ? input.photos.find(page => page.position === 1).id : ''
        const ordered = sorting ? [good, second, bad].map(id => input.photos.find(page => page.id === id)) : input.photos
        const args = tools.length ? { json: JSON.stringify({ pages: ordered.map(page => ({ id: page.id, printedPage: page.id === second ? '2' : sorting ? '1' : page.printedPage, action: page.id === bad ? 'duplicate' : 'keep', replacementId: page.id === bad ? good : null, reason: page.id === bad ? '同页的局部照片，完整拍摄保留全部图文' : '完整教材页，按印刷页码保留' })), issues: [] }) } : { ids: input.photos.map(page => page.id), detail: true }
        const id = randomUUID()
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: JSON.stringify(args) }
        yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: JSON.stringify(args) } }
        yield { type: 'finish', reason: { kind: 'tool-calls' } }
        return
      }
      if (parser) {
        assert.deepEqual(names, ['textbook_submit'], 'Parsing must not receive shell, general file or admin tools')
        assert.match(JSON.stringify(options.messages.filter(message => message.role === 'system')), /Omit reward stickers and illegible handwriting/u)
        assert.match(JSON.stringify(options.messages.filter(message => message.role === 'system')), /Ignore partial neighboring pages visible along photo edges/u)
        if (failParse) throw new Error('Deterministic provider offline')
        if (ctx.sessionTitle.get(ctx.agents.get(options.sessionId).session).title.includes('自动完成课本') && autoFailures++ === 0) throw new Error('Temporary provider overload')
      }
      if (parser && ctx.sessionTitle.get(ctx.agents.get(options.sessionId).session).title.includes('并发课本')) {
        batchSessions.add(options.sessionId); activeBatch.add(options.sessionId); maxBatch = Math.max(maxBatch, activeBatch.size)
        if (batchSessions.size === 3) batchGate.resolve()
        await batchGate.promise
        if (ctx.sessionTitle.get(ctx.agents.get(options.sessionId).session).title.endsWith('第 2 张')) throw new Error('One failed photo')
      }
      if (config.ui && !parser && !generator && !recognizer && !adjudicator && options.sessionId) { const agent = ctx.agents.get(options.sessionId); if (agent && !agent.session.header.parentSession) await seedMistakeWeb(ctx, agent) }
      if (options.messages.some(message => message.role === 'tool') || config.ui && !parser && !generator && !recognizer && !adjudicator) {
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text: 'Saved.' }
        yield { type: 'block-end', index: 0, block: { type: 'text', text: 'Saved.' } }
        yield { type: 'finish', reason: { kind: 'stop' } }
        return
      }
      const name = parser ? 'textbook_submit' : generator ? 'textbook_knowledge_submit' : recognizer ? 'mistake_submit' : adjudicator ? 'textbook_review_submit' : 'verify_textbooks'
      const args = parser ? { markdown: ['# 完整课文', '$a < b$', '|字|音|\n|---|---|\n|学|xué|', '![插图](asset:1)'].join('\n\n'), issues: config.review ? [] : ['请核对原图中的小字'], crops: [{ left: 10, top: 10, width: 40, height: 30 }] } : generator ? { json: JSON.stringify({ unit: '测试单元', title: '完整课文', supplemental: false, concepts: [{ name: '比较大小', definition: '小于表示数值比较关系', example: 'a < b', foundation: '数的顺序', relatedNames: [] }] }) } : {}
      if (adjudicator) {
        assert.deepEqual(names, ['textbook_review_submit'])
        const input = JSON.parse(options.messages.filter(message => message.role === 'user').flatMap(message => message.content).find(part => part.type === 'text' && part.text.startsWith('{"page":')).text)
        args.json = JSON.stringify({ checks: input.checks.map(check => ({ check: check.check, verdict: check.check === 'missing_text' && input.transcription.includes('DRAFT-NEEDS-REPAIR') ? 'needs-correction' : 'accepted', originalEvidence: 'The original has a complete teaching illustration in the central rectangle.', transcriptionEvidence: 'The retained crop preserves the teaching illustration.', reason: 'Compare the full original and crop; the draft marker requires correction when present.' })) })
      }
      if (recognizer) {
        const parts = options.messages.filter(message => message.role === 'user').flatMap(message => message.content)
        const checks = parts.filter(part => part.type === 'text' && part.text.startsWith('{"id":')).map(part => ({ id: JSON.parse(part.text).id, matches: true }))
        if (checks.length) args.json = JSON.stringify({ checks })
        else {
          const input = JSON.parse(parts.find(part => part.type === 'text' && part.text.startsWith('{"title":')).text)
          assert.equal(parts.filter(part => part.type === 'image').length, input.pages.length)
          if (input.title.includes('数学练习')) assert.equal(input.pages.length, 4, 'A whole paper reaches one model request')
          calls.at(-1).paperPageIds = input.pages.map(page => page.pageId)
          args.json = JSON.stringify({ questions: [{ number: '12', stem: '27 + 8 = ?', answer: '34', judgment: 'wrong', regions: input.pages.map(page => ({ pageId: page.pageId, x: 0.1, y: 0.1, width: 0.8, height: 0.6 })) }] })
          const title = ctx.sessionTitle.get(ctx.agents.get(options.sessionId).session).title
          if (title.includes('Interrupted')) { yield { type: 'finish', reason: { kind: 'max-tokens' } }; return }
          if (title.includes('Malformed')) args.json = '{"questions":[{}]}'
        }
      }
      if (parser && ctx.sessionTitle.get(ctx.agents.get(options.sessionId).session).title.includes('自动完成课本')) {
        const correcting = options.messages.some(message => JSON.stringify(message.content).includes('Recheck this draft'))
        if (!correcting) args.markdown += '\n\nDRAFT-NEEDS-REPAIR'
      }
      if (generator) {
        const input = options.messages.findLast(message => message.role === 'user' && JSON.stringify(message.content).includes('自动完成课本'))
        if (input && !JSON.stringify(input.content).includes('failedReview')) {
          const candidate = JSON.parse(args.json); candidate.concepts[0].definition = 'UNSUPPORTED'; args.json = JSON.stringify(candidate)
        }
      }
      const id = randomUUID()
      yield { type: 'block-start', index: 0, blockType: 'tool-call' }
      yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: JSON.stringify(args) }
      yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: JSON.stringify(args) } }
      yield { type: 'finish', reason: { kind: 'tool-calls' } }
    }
  }
  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'verify_textbooks', description: 'Run deterministic isolated textbook acceptance.', parameters: {},
    output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    async execute(_args, exec) {
      const agent = exec.agent
      const service = ctx.studentTextbooks
      const pair = service.pair(agent)
      const cert = await readFile(config.cert)
      const device = { code: pair.code, id: randomUUID(), name: 'Test phone', token: randomBytes(32).toString('base64url') }
      const token = `Bearer ${device.id}.${device.token}`
      async function http(path, body, authorization = token, headers = {}) {
        const bytes = body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))
        return new Promise((resolve, reject) => {
          const req = request(pair.url + path, { ca: cert, method: bytes ? 'POST' : 'GET', headers: { ...(authorization ? { authorization } : {}), ...(bytes ? { 'content-length': bytes.length, 'content-type': 'application/json' } : {}), ...headers } }, res => {
            const chunks = []; res.on('data', bytes => chunks.push(bytes)); res.on('error', reject); res.on('end', () => { const bytes = Buffer.concat(chunks); resolve({ status: res.statusCode, bytes, json: res.headers['content-type']?.includes('json') ? JSON.parse(bytes) : undefined }) })
          })
          req.on('error', reject); req.end(bytes)
        })
      }
      assert.equal((await http('/command', { action: 'list' }, '')).status, 401)
      assert.equal((await http('/pair', device, '')).status, 200)
      assert.equal((await http('/pair', device, '')).status, 200, 'Pairing retries are idempotent')
      assert.equal((await http('/pair', { ...device, id: randomUUID() }, '')).status, 401)
      const firstDevice = (await service.devices(agent)).find(item => item.id === device.id)
      const renewedPair = service.pair(agent)
      assert.equal((await http('/pair', { ...device, code: renewedPair.code }, '')).status, 200)
      const renewedDevices = await service.devices(agent)
      assert.equal(renewedDevices.length, 1, 'A fresh QR for the same phone must reuse its device record')
      assert.equal(renewedDevices[0].createdAt, firstDevice.createdAt, 'Re-pairing preserves the first registration time')
      assert.equal((await http('/command', { action: 'list' }, token, { origin: 'https://evil.invalid' })).status, 401)
      assert.equal((await http('/command', { action: 'list', workspace: '/tmp' })).status, 400)
      assert.equal((await http('/command', { action: 'create', id: 'book', title: '测试课本', subject: 'math', expectedPages: null })).status, 200)
      const photo = await readFile(config.photo)
      const uploadPath = '/upload?bookId=book&pageId=page-1&position=1&printedPage=1&requestId=parse-first'
      let page = (await http(uploadPath, photo)).json.page
      assert.equal(page.job.id, 'parse-first')
      assert.equal((await http(uploadPath, photo)).json.page.job.id, 'parse-first')
      assert.equal((await http('/file?bookId=book&pageId=page-1&kind=original')).bytes.compare(photo), 0)
      const command = body => service.command(agent, body)
      const job = { action: 'queue', bookId: 'book', pageId: page.id, revision: page.revision, requestId: 'parse-first' }
      async function waitFor(status, ready = () => true) {
        const deadline = Date.now() + 30000
        do { const reply = await command({ action: 'page', bookId: 'book', pageId: 'page-1' }); if (reply.page.status === status && ready(reply.page)) return reply; if (reply.page.status === 'failed') throw new Error(JSON.stringify({ page: reply.page, calls })); await setTimeout(100) } while (Date.now() < deadline)
        throw new Error(`Page never reached ${status}`)
      }
      let result = await waitFor('review')
      const organizedBy = Date.now() + 30000
      while ((await command({ action: 'book', bookId: 'book' })).book.organization?.state !== 'ready' && Date.now() < organizedBy) await setTimeout(50)
      assert.equal((await command({ action: 'book', bookId: 'book' })).book.organization?.state, 'ready')
      result = await command({ action: 'page', bookId: 'book', pageId: 'page-1' })
      assert.match(result.page.job.sessionId, /^textbook-/u)
      assert.ok(calls.some(call => call.parser && call.sessionId === result.page.job.sessionId))
      assert.ok(result.page.job.startedAt > 0)
      const firstSession = result.page.job.sessionId
      const disposedBy = Date.now() + 10000
      while (ctx.agents.get(firstSession) && Date.now() < disposedBy) await setTimeout(20)
      assert.equal(ctx.agents.get(firstSession), undefined)
      const restored = await new ApiSessionAgentController(ctx).resolveAgent(firstSession)
      if (restored.error) throw restored.error
      assert.deepEqual(ctx.tools.getAll(restored.agent).map(tool => tool.name), [], 'Restored import records have no tools')
      const callsBefore = calls.length
      restored.agent.followup(createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'Continue processing' }] }))
      await restored.agent.whenIdle()
      assert.equal(calls.length, callsBefore, 'A restored import record must not call the model')
      let activated = false
      const history = new HistoryController(ctx)
      const web = new WebController(ctx, history, () => { activated = true })
      const cancel = new AbortController()
      const follow = web.follow({ address: { kind: 'session', sessionId: firstSession }, activate: true, assistantStream: true }, cancel.signal)
      try {
        const frame = (await follow.next()).value
        assert.equal(frame.type, 'snapshot')
        assert.ok(frame.records.length > 0, 'Native read-only history retains the original and result')
        assert.equal(activated, false)
        assert.equal(ctx.agents.get(firstSession), restored.agent)
      } finally { cancel.abort(); await follow.return() }

      assert.match(result.markdown, /完整课文/u)
      assert.match(result.markdown, /\.\.\/assets\//u)
      assert.equal((await command(job)).page.revision, result.page.revision, 'Lost queue acknowledgments must not run the model twice')
      assert.equal((await http('/file?bookId=book&pageId=page-1&kind=asset&index=0&revision=0')).status, 409)
      const asset = await http(`/file?bookId=book&pageId=page-1&kind=asset&index=0&revision=${result.page.revision}`)
      assert.equal(asset.status, 200)
      assert.ok(asset.bytes.length > 50)
      const revision = result.page.revision
      result = await command({ action: 'edit', bookId: 'book', pageId: 'page-1', revision, markdown: '# 人工校对后的完整课文', position: 1, printedPage: '1', confirm: true, useCandidate: false })
      assert.equal((await http('/command', { action: 'edit', bookId: 'book', pageId: 'page-1', revision, markdown: 'stale', position: 1, printedPage: '1', confirm: true, useCandidate: false })).status, 409)
      let book = (await command({ action: 'book', bookId: 'book' })).book
      book = (await command({ action: 'configure', bookId: book.id, revision: book.revision, title: book.title, expectedPages: 1 })).book
      assert.ok((await command({ action: 'complete', bookId: 'book', revision: book.revision })).book.confirmedAt)
      const selected = { provider: 'textbook-alternate', model: 'textbook-alternate' }
      agent.model.select(selected)
      await verifyMistakes(ctx, agent, http, photo, calls)
      await command({ action: 'queue', bookId: 'book', pageId: 'page-1', revision: result.page.revision, requestId: 'parse-again' })
      result = await waitFor('review')
      assert.equal(result.markdown, '# 人工校对后的完整课文')
      assert.match(result.candidateMarkdown, /完整课文/u)
      assert.notEqual(result.page.job.sessionId, firstSession)
      assert.deepEqual(result.page.job.model, selected)
      for (const call of [calls.find(item => item.recognizer), calls.find(item => item.sessionId === result.page.job.sessionId)]) {
        assert.equal(call.provider, selected.provider)
        assert.equal(call.model, selected.model)
      }
      failParse = true
      await command({ action: 'queue', bookId: 'book', pageId: 'page-1', revision: result.page.revision, requestId: 'parse-offline' })
      result = await waitFor('queued', page => !!page.job.retryAt)
      assert.ok(calls.some(call => call.parser && call.sessionId === result.page.job.sessionId))
      assert.equal(result.markdown, '# 人工校对后的完整课文')
      assert.equal((await http('/file?bookId=book&pageId=page-1&kind=original')).bytes.compare(photo), 0)
      failParse = false
      await command({ action: 'create', id: 'parallel', title: '并发课本', subject: 'math', expectedPages: 5 })
      const uploaded = await Promise.all(Array.from({ length: 5 }, (_, i) => http(`/upload?bookId=parallel&pageId=parallel-${i + 1}&position=${i + 1}&printedPage=&requestId=parallel-${i + 1}`, photo)))
      assert.ok(uploaded.every(reply => reply.status === 200 && reply.json.page.job))
      const batchDeadline = Date.now() + 30000
      let parallel
      do {
        parallel = await command({ action: 'book', bookId: 'parallel' })
        if (parallel.pages.every(page => page.status === 'review' || page.status === 'queued' && page.job.retryAt)) break
        await setTimeout(50)
      } while (Date.now() < batchDeadline)
      assert.equal(parallel.pages.filter(page => page.status === 'review').length, 4, 'Upload alone must finish all remaining pages after one failure')
      assert.equal(parallel.pages.filter(page => page.status === 'queued' && page.job.retryAt).length, 1)
      assert.equal(maxBatch, 3, 'At most three page Agents run together, and more than one must run')
      assert.equal(batchSessions.size, 5)
      for (const page of parallel.pages) {
        const retry = (await http(`/upload?bookId=parallel&pageId=${page.id}&position=${page.position}&printedPage=&requestId=${page.id}`, photo)).json.page
        assert.equal(retry.job.sessionId, page.job.sessionId)
        const receipt = await command({ action: 'queue', bookId: 'parallel', pageId: page.id, revision: 1, requestId: page.id })
        assert.equal(receipt.page.job.sessionId, page.job.sessionId, 'Offline retry must acknowledge the completed upload request')
      }
      await command({ action: 'create', id: 'automatic', title: '自动完成课本', subject: 'english', expectedPages: 1 })
      await http('/upload?bookId=automatic&pageId=auto-page&position=1&printedPage=1&requestId=auto-upload', photo)
      const automaticDeadline = Date.now() + 90000
      let automatic
      do {
        automatic = await command({ action: 'book', bookId: 'automatic' })
        if (automatic.processing?.state === 'ready') break
        if (['failed', 'needs-correction', 'budget'].includes(automatic.processing?.state)) throw new Error(JSON.stringify(automatic.processing))
        await setTimeout(100)
      } while (Date.now() < automaticDeadline)
      assert.equal(automatic.processing?.state, 'ready', JSON.stringify(automatic))
      assert.ok(automatic.book.confirmedAt)
      assert.equal(automatic.pages[0].status, 'confirmed')
      assert.equal(automatic.pages[0].job.correction.attempt, 1)
      assert.ok(calls.some(call => call.adjudicator), 'Rejected checks must receive independent review')
      assert.ok(autoFailures >= 3, 'Transient failure and rejected draft must both recover')
      assert.equal((await http('/file?bookId=automatic&pageId=auto-page&kind=original')).bytes.compare(photo), 0)
      await command({ action: 'create', id: 'ordering', title: '乱序课本', subject: 'math', expectedPages: null })
      const sharp = (await import('sharp')).default
      const orderPhotos = new Map()
      for (const [i, id] of ['order-two', 'order-bad', 'order-good'].entries()) {
        const image = await sharp({ create: { width: 120, height: 160, channels: 3, background: { r: i * 70, g: 120, b: 200 } } }).png().toBuffer()
        orderPhotos.set(id, image)
        await http(`/upload?bookId=ordering&pageId=${id}&position=${i + 1}&printedPage=&requestId=${id}`, image)
      }
      const orderDeadline = Date.now() + 30000
      let ordering
      do { ordering = await command({ action: 'book', bookId: 'ordering' }); if (ordering.book.organization?.state === 'ready') break; await setTimeout(50) } while (Date.now() < orderDeadline)
      assert.equal(ordering.book.organization?.state, 'ready', JSON.stringify(ordering.book))
      assert.deepEqual(ordering.pages.filter(page => !page.excluded).map(page => [page.id, page.position, page.printedPage]), [['order-good', 1, '1'], ['order-two', 2, '2']])
      const replay = (await http('/upload?bookId=ordering&pageId=order-bad&position=2&printedPage=&requestId=order-bad', orderPhotos.get('order-bad'))).json.page
      assert.equal(replay.excluded, true)
      assert.equal(replay.selection.replacementId, 'order-good')
      assert.equal((await http('/file?bookId=ordering&pageId=order-bad&kind=original')).bytes.compare(orderPhotos.get('order-bad')), 0)
      await service.devices(agent, device.id)
      assert.equal((await http('/command', { action: 'list' })).status, 401)
      const evidence = { ok: true, parsingCalls: calls.filter(call => call.parser).length, parserTools: calls.find(call => call.parser).tools, assertions: ['TLS authentication', 'one-time pairing and retry', 'origin rejection', 'workspace isolation', 'durable image upload and parsing intent', 'three concurrent pages', 'one page failure does not block the book', 'offline upload and queue retries do not rerun', 'native restricted parsing', 'separate background parsing and recognition records', 'native read-only history without model calls', 'restored records have no tools and reject model steps', 'failed attempt session retained', 'Markdown and crops', 'idempotent jobs', 'revision conflicts', 'human correction preservation', 'provider failure with durable retry', 'automatic source repair', 'automatic candidate repair', 'upload to confirmed book without extra commands', 'device revocation', 'mistake permission isolation', 'native mistake recognition', 'human mistake confirmation', 'current textbook links', 'intake cleanup without history'] }
      evidence.organizationCalls = calls.filter(call => call.organizer).length
      evidence.assertions.push('mistake and textbook workers follow a main model switch', 'native visual page organization', 'whole selection committed atomically', 'out-of-order pages and partial duplicate selection', 'excluded originals retained', 'phone upload replay preserves exclusions')
      await writeFile(config.result, JSON.stringify(evidence, null, 2))
      return evidence
    },
  })))
  ctx.effect(() => ctx.llm.registerAdapter(['textbook-fixture', 'textbook-alternate'], new Fixture()))
  ctx.provide('textbookAcceptanceReady', true)
}
