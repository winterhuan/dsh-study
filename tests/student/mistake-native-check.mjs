/** Shared assertions for the isolated native fixture; no daily workspace is opened. */
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'
export async function verifyMistakes(ctx, agent, http, photo, calls) {
  assert.equal((await http('/mistakes/command', { action: 'changes', after: 0 })).status, 401, 'Old textbook grants cannot access mistakes')
  const pair = ctx.studentTextbooks.pair(agent, { mistakes: true })
  const device = { code: pair.code, id: randomUUID(), name: 'Mistake test', token: randomBytes(32).toString('base64url') }
  assert.equal((await http('/pair', device, '')).status, 200)
  const token = `Bearer ${device.id}.${device.token}`
  const call = (path, body) => http('/mistakes/' + path, body, token)
  const command = async input => { const result = await call('command', input); assert.equal(result.status, 200, JSON.stringify(result.json)); return result.json }
  let batch = (await command({ action: 'create', operationId: 'create-mistakes', revision: 0, id: 'mistakes', title: '数学练习', subject: 'math', date: '2026-12-05' })).saved
  const pageIds = ['source', 'second', 'third', 'fourth']
  for (const pageId of pageIds) {
    const upload = await call(`upload?batchId=mistakes&pageId=${pageId}`, photo)
    assert.equal(upload.status, 200); batch = upload.json.saved
  }
  assert.equal((await call('command', { action: 'recognize-paper', operationId: 'incomplete', revision: batch.revision, id: 'mistakes', pageIds: ['source'] })).status, 409)
  const recognize = { action: 'recognize-paper', operationId: 'recognize-mistakes', revision: batch.revision, id: 'mistakes', pageIds }
  await command(recognize)
  let question
  const deadline = Date.now() + 10000
  while (Date.now() < deadline) {
    const result = await command({ action: 'changes', after: 0 })
    batch = result.rows.find(r => r.key === 'batch/mistakes')
    if (batch.value.pages[0].state === 'failed') throw new Error(batch.value.pages[0].error)
    question = result.rows.find(r => r.key.startsWith('question/'))
    if (question && batch.value.pages[0].state === 'ready') break
    await setTimeout(25)
  }
  assert.ok(question, 'The actual runtime must submit recognition')
  assert.equal(question.value.confirmed, false)
  assert.deepEqual(question.value.regions.map(region => region.pageId), pageIds)
  assert.equal(new Set(batch.value.pages.map(page => page.sessionId)).size, 1)
  assert.ok(batch.value.pages.every(page => page.state === 'ready'))
  assert.deepEqual(calls.find(call => call.recognizer && call.sessionId === batch.value.pages[0].sessionId).paperPageIds, pageIds)
  assert.match(batch.value.pages[0].sessionId, /^mistake-/u)
  assert.ok(batch.value.pages[0].startedAt > 0)
  assert.ok(calls.some(call => call.recognizer && call.sessionId === batch.value.pages[0].sessionId))
  await command(recognize)
  const link = (await command({ action: 'links', after: 0 })).links[0]
  assert.ok(link, 'Confirmed textbook page can be linked')
  const save = { action: 'save', operationId: 'confirm-mistake', revision: question.revision, question: { ...question.value, confirmed: true, reference: '35', links: [link] } }
  const saved = (await command(save)).saved
  assert.deepEqual((await command(save)).saved, saved)
  assert.equal((await call('command', { ...save, operationId: 'unconfirm', revision: saved.revision, question: { ...save.question, confirmed: false } })).status, 400)
  assert.equal((await call('command', { action: 'create', operationId: 'replace-intake', revision: batch.revision, id: 'mistakes', title: 'overwrite', subject: 'math', date: '2026-12-05' })).status, 409)
  assert.equal((await call('command', { ...save, operationId: 'old-edit' })).status, 409)
  assert.equal((await call('command', { ...save, operationId: 'bad-link', revision: saved.revision, question: { ...save.question, links: [{ ...link, pageId: 'missing' }] } })).status, 409)
  batch = (await command({ action: 'changes', after: 0 })).rows.find(r => r.key === 'batch/mistakes')
  const finish = { action: 'finish', id: 'mistakes', revision: batch.revision, operationId: 'finish-mistakes' }
  await command(finish); await command(finish)
  assert.equal((await call('image?batchId=mistakes&pageId=source')).status, 200)
  const deletion = { action: 'delete', id: question.value.id, revision: saved.revision, operationId: 'delete-mistake' }
  await command(deletion); await command(deletion)
  assert.equal((await call('image?batchId=mistakes&pageId=source')).status, 404)
  for (const title of ['Interrupted', 'Malformed']) {
    await command({ action: 'create', operationId: `create-${title}`, revision: 0, id: title, title, subject: 'math', date: '2026-12-05' })
    const uploaded = await call(`upload?batchId=${title}&pageId=source`, photo)
    await command({ action: 'recognize', operationId: `recognize-${title}`, revision: uploaded.json.saved.revision, id: title, pageId: 'source' })
    let failed = false
    const deadline = Date.now() + 10000
    while (Date.now() < deadline) {
      const state = await command({ action: 'changes', after: 0 })
      const page = state.rows.find(r => r.key === `batch/${title}`).value.pages[0]
      if (page.state === 'failed') {
        assert.ok(page.sessionId)
        assert.ok(!state.rows.some(r => r.key.startsWith('question/') && r.value?.batchId === title), 'Incomplete recognition never saves candidates')
        failed = true; break
      }
      await setTimeout(25)
    }
    assert.ok(failed, `${title} recognition must fail`)
  }
  await ctx.studentTextbooks.devices(agent, device.id)
  assert.equal((await call('command', { action: 'changes', after: 0 })).status, 401)
}
