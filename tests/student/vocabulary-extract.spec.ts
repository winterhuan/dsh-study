import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import TypertRegistry from '@deepseek-ai/dsh-typert-registry'
import RemoteAccessService from '@deepseek-ai/dsh-api-remote-access'
import type { Agent } from '@deepseek-ai/dsh-agent'
import StudentRemote from '../../src/student/remote-service.ts'
import { StudentRecords } from '../../src/student/records/service.ts'
import { extractVocabularyFromMarkdown } from '../../src/student/vocabulary/extract.ts'
import { VocabularyStore } from '../../src/student/vocabulary/store.ts'
import { vocabularyCommandSchema } from '../../src/student/vocabulary/schema.ts'
import { vocabularyReviewStates, selectDailyReviewBatch } from '../../src/student/vocabulary/review-state.ts'
import { source, entry, evidence, book } from './english-p1-fixtures.ts'
import { createSessionFixture, mountSessionFixture } from './session-fixtures.ts'

it.each(['词汇', '单词表', 'Vocabulary', 'Word list'])('extracts lists, tables and parenthesized meanings below %s', heading => {
  const markdown = '## ' + heading + '\n- apple 苹果\n| pear | /peə/ | 梨 |\norange（橙子）\ngrape - 葡萄\nAPPLE\n'
  const candidates = extractVocabularyFromMarkdown(markdown, source)
  expect(candidates.map(item => item.term)).toEqual(['apple', 'pear', 'orange', 'grape'])
  expect(candidates[0]?.meaning).toBe('苹果')
  expect(candidates[1]).toMatchObject({ reading: 'peə', meaning: '梨' })
  expect(candidates.every(item => markdown.includes(item.source.sentence!))).toBe(true)
})
it('extracts early-reader isolated words and filters structural headings, images and prose', () => {
  const text = '# Unit 1\nbanana\napple\npear\norange\ngrape\nUnit 1\nPage\nLook\nListen\nSong time\nTalking time\nSmall task\nThink and speak\nStory time\nReview\nStarter\nLetters\n![apple](apple.png)\nThis is a long sentence.\n123\n中文\n'
  expect(extractVocabularyFromMarkdown(text, source).map(item => item.term)).toEqual(['banana', 'apple', 'pear', 'orange', 'grape'])
})
it('drops handwriting labels from glosses and skips all-caps signage outside word lists', () => {
  const candidates = extractVocabularyFromMarkdown('apple（手写：苹果）\nsun（手写注：太阳）\nUNDERGROUND\nEXIT\nbus\n', source)
  expect(candidates.map(item => [item.term, item.meaning])).toEqual([['apple', '苹果'], ['sun', '太阳'], ['bus', undefined]])
  expect(extractVocabularyFromMarkdown('## Word list\nEXIT\n', source).map(item => item.term)).toEqual(['EXIT'])
})
it('deduplicates normalized terms, fills missing glosses and bounds candidates', () => {
  const text = "## Vocabulary\nIce-cream\nice-cream（冰淇淋）\n" + Array.from({ length: 130 }, (_, i) => 'word' + String.fromCharCode(97 + Math.floor(i / 26)) + String.fromCharCode(97 + i % 26)).join('\n')
  const candidates = extractVocabularyFromMarkdown(text, source)
  expect(candidates).toHaveLength(100)
  expect(candidates[0]).toMatchObject({ term: 'Ice-cream', meaning: '冰淇淋' })
})
function store() {
  const db = new DatabaseSync(':memory:')
  onTestFinished(() => db.close())
  return { db, vocabulary: new VocabularyStore(db) }
}
it('adds a batch atomically with deduplication, retry receipts and owner isolation', () => {
  const { vocabulary } = store()
  const command = vocabularyCommandSchema.parse({ action: 'add-batch', requestId: 'batch', items: [{ term: 'apple', source }, { term: 'APPLE', meaning: '苹果', source }, { term: 'pear', source }] })
  const first = vocabulary.command('owner', command, 100)
  expect(first.addedCount).toBe(2); expect(first.entries).toHaveLength(2)
  expect(first.entries?.[0]?.meaning).toBe('苹果')
  expect(vocabulary.command('owner', command, 200)).toEqual(first)
  expect(vocabulary.command('other', command, 200).addedCount).toBe(2)
  expect(vocabulary.list('owner')).toHaveLength(2)
  expect(() => vocabulary.command('owner', { ...command, items: [{ term: 'banana', source }] } as typeof command, 300)).toThrow(/请求编号/)
  expect(() => vocabulary.command('owner', { action: 'add-batch', requestId: 'invalid', items: [{ term: 'banana', source }, { term: '123', source }] }, 300)).toThrow()
  expect(vocabulary.list('owner').some(item => item.term === 'banana')).toBe(false)
  expect(vocabularyCommandSchema.safeParse({ action: 'add-batch', requestId: 'empty', items: [] }).success).toBe(false)
  expect(vocabularyCommandSchema.safeParse({ action: 'add-batch', requestId: 'large', items: Array(51).fill({ term: 'apple', source }) }).success).toBe(false)
})
it('rolls back a whole batch at the 2000-entry cap while permitting existing words', () => {
  const { db, vocabulary } = store()
  const insert = db.prepare("INSERT INTO vocabulary_entries(term_id,id,revision,normalized,term,reading,meaning,note,created_at,updated_at) VALUES(?,?,1,?,?,'','','',1,1)")
  for (let i = 0; i < 1999; i++) { const item = entry('id' + i); insert.run('owner', item.id, item.normalized, item.term) }
  expect(() => vocabulary.command('owner', { action: 'add-batch', requestId: 'limit', items: [{ term: 'apple', source }, { term: 'pear', source }] }, 10)).toThrow(/2000/)
  expect(vocabulary.count('owner')).toBe(1999)
  expect(vocabulary.command('owner', { action: 'add-batch', requestId: 'one', items: [{ term: 'apple', source }, { term: 'APPLE', source }] }, 10).addedCount).toBe(1)
})
it('uses only matching vocabulary evidence and the shared honest state rules', () => {
  const now = 10 * 86_400_000
  const entries = ['unknown', 'weak', 'assisted', 'uncertain', 'review', 'progress', 'stable'].map(id => entry(id))
  const rows = [evidence('weak', { outcome: 'incorrect' }), evidence('assisted', { hint: 'assisted', at: now }), evidence('uncertain', { hint: 'unknown' }), evidence('review'), evidence('progress', { at: now }), ...[0, 1, 2].map(i => evidence('stable', { id: 'stable-' + i, question: 'question-' + i, at: now - i * 86_400_000 })), evidence('unknown', { selection: { kind: 'passage', bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256! } })]
  const states = vocabularyReviewStates(entries, rows, now)
  expect(Object.values(states)).toEqual(['unknown', 'weak', 'assisted', 'uncertain', 'review', 'progress', 'stable'])
  expect(selectDailyReviewBatch(entries, states, () => true)?.entryIds).toEqual(['weak', 'assisted', 'review', 'uncertain', 'unknown', 'progress'])
  expect(selectDailyReviewBatch(entries, states, () => false)).toBeUndefined()
  expect(selectDailyReviewBatch([entry('stable')], states, () => true)).toBeUndefined()
})
it('selects one exact lesson and revision, skips stale sources and caps at eight', () => {
  const entries = [entry('stale', [{ ...source, contentSha256: 'c'.repeat(64) }]), entry('other', [{ ...source, lessonId: 'other' }]), ...Array.from({ length: 12 }, (_, i) => entry('word' + i))]
  const states = { stale: 'weak', word0: 'assisted' } as const
  const batch = selectDailyReviewBatch(entries, states, item => item.contentSha256 === source.contentSha256)
  expect(batch).toMatchObject({ bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256 })
  expect(batch?.entryIds).toHaveLength(8); expect(batch?.entryIds[0]).toBe('word0'); expect(batch?.entryIds).not.toContain('other')
  expect(selectDailyReviewBatch(entries, states, () => true, 0)).toBeUndefined()
})

async function remoteFixture() {
  const root = await mkdtemp(join(tmpdir(), 'english-p1-')), cwd = join(root, 'workspace')
  await mkdir(cwd)
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  await mountSessionFixture(ctx); await ctx.plugin(TypertRegistry); await ctx.plugin(RemoteAccessService)
  await ctx.plugin(StudentRecords, { root: join(root, 'private') })
  const session = await createSessionFixture(ctx, 'main', { cwd })
  const agent = { session, ctx } as Agent
  ctx.provide('agents', { get: id => id === session.id ? agent : undefined } as Context['agents'])
  const remote = new StudentRemote(ctx, { refreshIntervalMs: 3000, maxWireBytes: 1_048_576 })
  const current = book(), markdown = '## Vocabulary\n- apple 苹果\npear\n'
  const knowledge = vi.spyOn(remote, 'knowledge').mockImplementation(async (_id, request) => request.kind === 'catalog' ? { kind: 'catalog', books: [current] } : { kind: 'page', markdown, bookId: source.bookId, pageId: source.pageId } as never)
  // Temporary databases deliberately bypass the production protection assertion in this fixture.
  vi.spyOn(ctx.studentRecords, 'assertProtected').mockReturnValue(cwd)
  return { ctx, cwd, session, remote, current, knowledge, signal: new AbortController().signal }
}
it('extract is read-only, annotates only this owner’s saved terms and supports lesson selection', async () => {
  const f = await remoteFixture(), store = f.ctx.studentRecords.current(f.cwd), owner = JSON.stringify(store.courseOwner())
  store.vocabulary.command(JSON.stringify({learnerId:'other',termId:'other-term'}), { action: 'add', requestId: 'other', term: 'pear', source }, 1)
  store.vocabulary.command(owner, { action: 'add', requestId: 'saved', term: 'apple', source }, 1)
  const before = store.db.prepare('SELECT COUNT(*) AS n FROM vocabulary_receipts').get()
  const result = await f.remote.vocabulary(f.session.id, { action: 'extract', bookId: source.bookId, lessonId: source.lessonId }, f.signal)
  expect(result.candidates?.map(item => [item.term, item.alreadySaved])).toEqual([['apple', true], ['pear', false]])
  expect(store.db.prepare('SELECT COUNT(*) AS n FROM vocabulary_receipts').get()).toEqual(before)
  await expect(f.remote.vocabulary(f.session.id, { action: 'extract', bookId: source.bookId, lessonId: 'absent' }, f.signal)).rejects.toThrow()
  f.current.book.enabled = false
  await expect(f.remote.vocabulary(f.session.id, { action: 'extract', bookId: source.bookId }, f.signal)).rejects.toThrow()
})
it('remote batch validates every source before writing and returns an idempotent receipt', async () => {
  const f = await remoteFixture()
  const candidates = (await f.remote.vocabulary(f.session.id, { action: 'extract', bookId: source.bookId }, f.signal)).candidates!
  const command = { action: 'add-batch' as const, requestId: 'batch', items: candidates.map(({ term, source }) => ({ term, source })) }
  const result = await f.remote.vocabulary(f.session.id, command, f.signal)
  expect(result.addedCount).toBe(2)
  expect(await f.remote.vocabulary(f.session.id, command, f.signal)).toEqual(result)
  await expect(f.remote.vocabulary(f.session.id, { ...command, requestId: 'invalid', items: [{ term: 'banana', source }, { term: 'grape', source: { ...source, contentSha256: 'f'.repeat(64) } }] }, f.signal)).rejects.toThrow()
  const listed = await f.remote.vocabulary(f.session.id, { action: 'list' }, f.signal)
  expect(listed.entries).toHaveLength(2)
  f.current.indexState = 'stale'
  await expect(f.remote.vocabulary(f.session.id, { action: 'extract', bookId: source.bookId }, f.signal)).rejects.toThrow()
})
it('isolates remote notebook reads across workspaces and rejects unconfirmed or non-English books', async () => {
  const first = await remoteFixture(), second = await remoteFixture()
  await first.remote.vocabulary(first.session.id, { action: 'add-batch', requestId: 'batch', items: [{ term: 'apple', source }] }, first.signal)
  expect((await second.remote.vocabulary(second.session.id, { action: 'list' }, second.signal)).entries).toEqual([])
  expect((await second.remote.vocabulary(second.session.id, { action: 'extract', bookId: source.bookId }, second.signal)).candidates?.every(candidate => !candidate.alreadySaved)).toBe(true)
  second.current.pages[0]!.status = 'review'
  await expect(second.remote.vocabulary(second.session.id, { action: 'extract', bookId: source.bookId }, second.signal)).rejects.toThrow()
  second.current.pages[0]!.status = 'confirmed'; second.current.book.subject = 'chinese'
  await expect(second.remote.vocabulary(second.session.id, { action: 'extract', bookId: source.bookId }, second.signal)).rejects.toThrow()
  await expect(second.remote.vocabulary(second.session.id, { action: 'add-batch', requestId: 'batch', items: [{ term: 'apple', source }] }, second.signal)).rejects.toThrow()
})

it('attributes multi-word tutoring evidence only to a whole-word mention', () => {
  const entries = ['apple', 'banana', 'cat'].map(id => entry(id))
  const selection = { kind: 'vocabulary' as const, bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256!, entryIds: entries.map(item => item.id) }
  const row = evidence('attempt', { selection, question: 'Spell APPLE.', answer: 'apple', at: 100 })
  expect(vocabularyReviewStates(entries, [row], 100)).toEqual({ apple: 'progress', banana: 'unknown', cat: 'unknown' })
  expect(vocabularyReviewStates(entries, [{ ...row, question: 'application category', answer: 'yes' }], 100)).toEqual({ apple: 'unknown', banana: 'unknown', cat: 'unknown' })
  expect(vocabularyReviewStates(entries, [{ ...row, question: 'What is it?', answer: 'BANANA!' }], 100).banana).toBe('progress')
  expect(vocabularyReviewStates(entries, [{ ...row, question: 'What is it?', answer: 'yes', selection: { ...selection, entryIds: ['cat'] } }], 100).cat).toBe('progress')
  expect(vocabularyReviewStates([entry('a+b')], [{ ...row, question: 'a+b', selection: { ...selection, entryIds: ['a+b', 'cat'] } }], 100)['a+b']).toBe('progress')
})
