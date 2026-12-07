import sharp from 'sharp'
import { setTimeout } from 'node:timers/promises'
export async function seedMistakeWeb(ctx, agent) {
  const service = ctx.studentMistakes
  const current = await service.command(agent, { action: 'changes', after: 0 })
  if (current.rows.length) return
  const bytes = await sharp(Buffer.from('<svg width="600" height="400" xmlns="http://www.w3.org/2000/svg"><rect width="600" height="400" fill="white"/><text x="40" y="80" font-size="32">12. 27 + 8 = 34</text><text x="420" y="80" font-size="32" fill="red">X</text></svg>')).png().toBuffer()
  const books = ctx.studentTextbooks
  await books.command(agent, { action: 'create', id: 'mistake-book', title: '数学示例课本', subject: 'math', expectedPages: 1 })
  const page = await books.upload(agent, { bookId: 'mistake-book', pageId: 'textbook-page', position: 1, printedPage: '2' }, bytes)
  await books.command(agent, { action: 'queue', bookId: 'mistake-book', pageId: page.id, revision: page.revision, requestId: 'seed-textbook' })
  let result
  for (let i = 0; i < 200; i++) {
    result = await books.command(agent, { action: 'page', bookId: 'mistake-book', pageId: page.id })
    if (result.page.status === 'review') break
    await setTimeout(50)
  }
  if (result.page.status !== 'review') throw new Error('Fixture textbook unavailable')
  await books.command(agent, { action: 'edit', bookId: 'mistake-book', pageId: page.id, revision: result.page.revision, markdown: '# 图书角\n\n27 + 8 = 35。拆数计算进位加法。', printedPage: '2', position: 1, confirm: true, useCandidate: false })
  await service.command(agent, { action: 'create', operationId: 'web-capture', revision: 0, id: 'web-intake', title: '数学练习 · 验收示例', subject: 'math', date: '2026-12-05' })
  let batch
  for (const pageId of ['web-photo', 'web-photo-2', 'web-photo-3', 'web-photo-4']) batch = await service.upload(agent, 'web-intake', pageId, bytes)
  await service.command(agent, { action: 'create', operationId: 'english-capture', revision: 0, id: 'english-intake', title: '英语练习 · 验收示例', subject: 'english', date: '2026-12-05' })
  await service.upload(agent, 'english-intake', 'english-photo', bytes)
  await service.command(agent, { action: 'save', operationId: 'english-confirm', revision: 0, question: { id: 'english-question', batchId: 'english-intake', number: '3', stem: 'She ___ to school every day. (go / goes)', answer: 'go', reference: 'goes', note: '', judgment: 'wrong', grading: 'parent', confirmed: true, links: [], regions: [{ pageId: 'english-photo', x: 0, y: 0, width: 1, height: 1 }] } })
  await service.command(agent, { action: 'recognize', operationId: 'web-recognize', revision: batch.saved.revision, id: 'web-intake', pageId: 'web-photo' })
}
