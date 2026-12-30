import { WorkbookRows } from '../../src/student/workbooks/rows.ts'
import { pageSchema } from '../../src/student/workbooks/schema.ts'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { captureSchema, mistakeSchema } from '../../src/student/mistakes/schema.ts'
import { examAddress, examProvider } from '../../src/student/client/exams-resource.ts'
import { pollWhileVisible } from '../../src/student/client/polling-resource.ts'

async function createStore() {
  const root = await mkdtemp(join(tmpdir(), 'student-perf-guardrails-'))
  const dbPath = join(root, 'records.sqlite')
  const store = new StudentRecordStore(dbPath, root)
  onTestFinished(async () => {
    store.close()
    await rm(root, { recursive: true, force: true })
  })
  return { root, dbPath, store }
}

it('enforces read-only queries under PRAGMA query_only = ON without triggering write transactions', async () => {
  const { dbPath, store } = await createStore()
  const owner = JSON.stringify(store.courseOwner())

  const batch = captureSchema.parse({ id: 'b1', title: 'Math', subject: 'math', date: '2026-12-23', closed: true, pages: [] })
  store.mistakes.write('batch/b1', 0, 'op-b1', batch, () => batch)
  const q = mistakeSchema.parse({
    id: 'q1', batchId: 'b1', number: '1', stem: '2 + 3 = ?', answer: '6', reference: '5', note: '',
    judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: [],
    regions: [], links: [],
  })
  store.mistakes.write('question/q1', 0, 'op-q1', q, () => q)
  store.reading.importPassages(owner, 'story', [{ title: 'T1', content: 'A'.repeat(2000), chars: 2000 }])

  // Seed a workbook + page via a second connection, then run one-time migration while writable
  const seedDb = new DatabaseSync(dbPath)
  try {
    seedDb.exec("INSERT INTO textbooks(book_id,title,subject_id,created_at) VALUES('book1','Math','math',1)")
    const rows = new WorkbookRows(seedDb, value => { throw new Error(value) })
    rows.insert(owner, { id: 'wb1', bookId: 'book1', title: 'WB', subject: 'math', archived: false })
    const pageBody = {
      id: 'wp1', workbookId: 'wb1', number: 1, title: 'P1', date: '2026-12-23', revision: 1, state: 'ready',
      sourceId: 'ph1', photos: [{ id: 'ph1', sha256: 'a'.repeat(64), mediaType: 'image/png', width: 100, height: 100, state: 'ready', error: '', requestId: '' }],
      lessons: [], indexHash: '', questions: [], round: 1, submitted: 0, archived: false, results: [],
    }
    rows.save(pageSchema.parse({ ...pageBody, attributions: [] }))
  } finally {
    seedDb.close()
  }
  await store.workbooks.command(owner, 'sess-1', { action: 'list' }, [])

  // Lock SQLite into strict read-only mode: any write or BEGIN IMMEDIATE write throws SQLITE_READONLY
  store.setQueryOnly(true)
  try {
    const wbList = await store.workbooks.command(owner, 'sess-1', { action: 'list' }, [])
    expect(wbList.books).toHaveLength(1)
    expect(wbList.pages).toHaveLength(1)
    expect(store.mistakes.changes(0).rows.length).toBeGreaterThanOrEqual(2)
    expect(store.exams.list(owner).papers).toEqual([])
    expect(store.exams.confirmed(owner)).toEqual([])
    expect(store.vocabulary.list(owner)).toEqual([])
    expect(store.chineseWordbook.list(owner)).toEqual([])
    expect(store.mathNotebook.list(owner)).toEqual([])
    const meta = store.reading.listPassageMeta(owner)
    expect(meta).toHaveLength(1)
    expect(meta[0]?.genre).toBe('story')
    expect('content' in meta[0]!).toBe(false)
    expect(store.rows('.study/')).toEqual([])
  } finally {
    store.setQueryOnly(false)
  }
})

it('uses SQLite indexes instead of full-table scans + temp sorts on hot list queries', async () => {
  const { dbPath } = await createStore()
  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    const explain = (sql: string, ...params: Array<string | number>) =>
      db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params).map(r => String(r.detail)).join(' | ')

    const checks: Array<{ name: string; sql: string; params: Array<string | number>; forbidTempSort?: boolean }> = [
      { name: 'mistake_current.changes', sql: 'SELECT * FROM mistake_current WHERE revision>? ORDER BY revision LIMIT 201', params: [0], forbidTempSort: true },
      { name: 'workbooks.owner', sql: 'SELECT id FROM workbooks WHERE owner=?', params: ['o'] },
      { name: 'workbook_assets.workbook', sql: 'SELECT rowid, id FROM workbook_assets WHERE workbook=? ORDER BY rowid ASC', params: ['w'], forbidTempSort: true },
      { name: 'workbook_jobs.owner', sql: 'SELECT id FROM workbook_jobs WHERE owner=? ORDER BY rowid DESC', params: ['o'], forbidTempSort: true },
      { name: 'workbook_recaptures.owner_workbook', sql: 'SELECT id FROM workbook_recaptures WHERE owner=? AND workbook=?', params: ['o', 'w'] },
      { name: 'papers.owner_updated', sql: "SELECT * FROM papers WHERE owner=? AND source='generated' ORDER BY updated_at DESC", params: ['o'], forbidTempSort: true },
      { name: 'attempts.owner_started', sql: "SELECT * FROM attempts WHERE owner=? AND source='generated' ORDER BY started_at DESC LIMIT 100", params: ['o'], forbidTempSort: true },
      { name: 'attempts.owner_state_started', sql: "SELECT * FROM attempts WHERE owner=? AND source='generated' AND status='confirmed' ORDER BY started_at DESC", params: ['o'], forbidTempSort: true },
      { name: 'paper_hints.attempt_question', sql: 'SELECT question_id,COUNT(*) FROM paper_hints WHERE attempt_id=? GROUP BY question_id', params: ['a'], forbidTempSort: true },
      { name: 'paper_transcriptions.attempt_state', sql: "SELECT 1 FROM paper_transcriptions WHERE attempt_id=? AND state='complete' LIMIT 1", params: ['a'] },
      { name: 'textbook_audio.book', sql: 'SELECT audio_id FROM textbook_audio WHERE book_id=? ORDER BY rowid', params: ['b'], forbidTempSort: true },
      { name: 'textbook_jobs.book_kind_created', sql: "SELECT * FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC LIMIT 1", params: ['b'], forbidTempSort: true },
      { name: 'vocabulary.owner_updated', sql: 'SELECT * FROM vocabulary_entries WHERE term_id=? ORDER BY updated_at DESC', params: ['o'], forbidTempSort: true },
      { name: 'chinese_wordbook.owner_updated', sql: 'SELECT * FROM chinese_wordbook_entries WHERE term_id=? ORDER BY updated_at DESC', params: ['o'], forbidTempSort: true },
      { name: 'math_notebook.owner_updated', sql: 'SELECT * FROM math_notebook_entries WHERE term_id=? ORDER BY updated_at DESC', params: ['o'], forbidTempSort: true },
      { name: 'record_revisions.prefix_range', sql: 'SELECT path FROM record_revisions WHERE path >= ? AND path < ? ORDER BY path', params: ['.study/', '.study0'], forbidTempSort: true },
    ]

    for (const check of checks) {
      const plan = explain(check.sql, ...check.params)
      expect(plan, `${check.name}: expected index SEARCH, got ${plan}`).toMatch(/SEARCH .* USING (COVERING )?INDEX/)
      if (check.forbidTempSort) {
        expect(plan, `${check.name}: unexpected TEMP B-TREE in ${plan}`).not.toContain('USE TEMP B-TREE')
      }
    }
  } finally {
    db.close()
  }
})

it('skips duplicate poll yields in pollWhileVisible and examProvider while caching immutable exam versions', async () => {
  vi.useFakeTimers()
  try {
    let tick = 0
    const controller1 = new AbortController()
    const gen = pollWhileVisible({
      intervalMs: 3000,
      signal: controller1.signal,
      poll: async () => {
        tick++
        return { ok: true as const, value: { v: tick < 3 ? 1 : 2 } }
      },
    })
    try {
      expect((await gen.next()).value).toEqual({ ok: true, value: { v: 1 } })
      const nextPromise = gen.next()
      await vi.advanceTimersByTimeAsync(3000)
      expect(tick).toBe(2)
      await vi.advanceTimersByTimeAsync(3000)
      expect(tick).toBe(3)
      expect((await nextPromise).value).toEqual({ ok: true, value: { v: 2 } })
    } finally {
      controller1.abort()
      await gen.return(undefined)
    }

    let attemptPoll = 0
    let versionCalls = 0
    const remote = {
      exams: vi.fn(async (_session, cmd: { action: string }) => {
        if (cmd.action === 'get-version') {
          versionCalls++
          return { ok: true as const, value: { paperId: 'p1', versionId: 'v1', versionNumber: 1, sealed: true, revision: 1, version: { title: 'T' } } as never }
        }
        attemptPoll++
        return { ok: true as const, value: { id: 'a1', versionId: 'v1', answers: [], rowRevision: attemptPoll < 3 ? 1 : 2 } as never }
      }),
      examImage: vi.fn(),
    }
    const controller2 = new AbortController()
    const iter = examProvider(remote).open(examAddress(SessionId('s1'), { kind: 'attempt', id: 'a1' }), { signal: controller2.signal })[Symbol.asyncIterator]()
    try {
      const first = await iter.next()
      expect(first.value).toMatchObject({ ok: true, value: { attempt: { id: 'a1', rowRevision: 1 } } })
      expect(versionCalls).toBe(1)
      const secondPromise = iter.next()
      await vi.advanceTimersByTimeAsync(3000)
      expect(attemptPoll).toBe(2)
      expect(versionCalls).toBe(1)
      await vi.advanceTimersByTimeAsync(3000)
      const second = await secondPromise
      expect(attemptPoll).toBe(3)
      expect(versionCalls).toBe(1)
      expect(second.value).toMatchObject({ ok: true, value: { attempt: { id: 'a1', rowRevision: 2 } } })
    } finally {
      controller2.abort()
      await iter.return?.()
    }
  } finally {
    vi.useRealTimers()
  }
})
