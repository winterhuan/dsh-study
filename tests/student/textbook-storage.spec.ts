import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { expect, it, onTestFinished, vi } from 'vitest'
import { nodeStudyFiles } from '../../src/student/files/node.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { processTextbook, textbookSnapshot } from '../../src/student/textbooks/processing.ts'
import { createTextbookReviewer, digest, question, REVIEW_MODEL, REVIEW_RESERVE } from '../../src/student/textbooks/reviewer.ts'
import { TextbookStore } from '../../src/student/textbooks/store.ts'

const book = '.study/textbooks/book', processing = `${book}/processing.json`, ledger = '.study/textbooks/.review/ledger.json'
const model = { provider: 'local', model: 'catalog' }
const checkpoint = {
  format: 1, id: 'second', bookId: 'book', model, state: 'checking', updatedAt: 12, completedPages: 2, totalPages: 5,
  sessionId: 'session', pagePosition: 3, sourceKey: 'pages-v2', message: 'checking page', retryUncertain: true,
  attempts: 2, automatic: false, retryAt: 33,
}
const request = { model: REVIEW_MODEL, state: 'page', questions: { supported: question('check') } } as const
const response = { model: REVIEW_MODEL, usage: { input_tokens: 3 }, answers: { supported: { type: 'noul', noul: 0.81 } } }
const oldLedger = { spent: 1.002752512, requests: {
  [digest('pending')]: { job: 'uncertain', state: 'pending' },
  [digest(JSON.stringify(request))]: { job: 'completed', state: 'done', response },
} }

function fixture(expectedPages = 5) {
  const root = mkdtempSync(join(tmpdir(), 'textbook-storage-')), path = join(root, 'records.sqlite')
  const open = () => new StudentRecordStore(path, root)
  const store = open()
  store.commit([{ path: `${book}/book.json`, expected: null, body: JSON.stringify({ format: 1, id: 'book', title: 'Math', subject: 'math', expectedPages, revision: 1 }) }])
  store.close()
  const db = new DatabaseSync(path)
  onTestFinished(() => { db.close(); rmSync(root, { recursive: true, force: true }) })
  return { root, db, open, textbooks: (records: StudentRecordStore) => new TextbookStore(root, records.files(nodeStudyFiles(root))) }
}

function legacy(db: DatabaseSync) {
  db.exec(`PRAGMA user_version=5;
    DROP TABLE textbook_job_artifacts; DROP TABLE textbook_jobs;
    CREATE TABLE textbook_jobs(job_id TEXT PRIMARY KEY, book_id TEXT, page_id TEXT, kind TEXT, request_key TEXT,
      input_hash TEXT, base_revision INTEGER, model_json TEXT, state TEXT, checkpoint_json TEXT, artifacts_json TEXT,
      error TEXT, created_at INTEGER, updated_at INTEGER);
    CREATE TABLE textbook_review_ledger(singleton INTEGER PRIMARY KEY, body TEXT);
    INSERT INTO record_revisions VALUES('.study/textbooks/book/processing.json',7),('.study/textbooks/.review/ledger.json',9);`)
  db.prepare('INSERT INTO textbook_review_ledger VALUES(1,?)').run(JSON.stringify(oldLedger))
  const insert = db.prepare(`INSERT INTO textbook_jobs VALUES(?,'book',NULL,'index',?,?,1,?,?,?,?,NULL,10,12)`)
  for (const id of ['first', 'second']) {
    const artifacts = {
      [`${book}/processing/${id}/knowledge-candidate.json`]: { id }, [`${book}/reviews/shared.json`]: { from: id },
      [`${book}/processing/${id}/page.json`]: { progress: id }, [`${book}/reviews/${id}.independent.json`]: { evidence: id },
    }
    insert.run(`book:${id}`, id, digest(id), JSON.stringify(model), id === 'first' ? 'failed' : 'running', JSON.stringify({ ...checkpoint, id }), JSON.stringify(artifacts))
    for (const path of Object.keys(artifacts)) db.prepare('INSERT OR IGNORE INTO record_revisions VALUES(?,2)').run(path)
  }
}

it('builds the same job tables and lookup indexes on fresh and upgraded stores and keeps page jobs', () => {
  const { db, open } = fixture()
  const schema = () => db.prepare(`SELECT type,name,sql FROM sqlite_schema WHERE tbl_name IN
    ('textbook_jobs','textbook_job_artifacts','textbook_review_budget','textbook_review_reservations','textbook_review_scores') ORDER BY name`).all()
  const fresh = schema()
  expect(fresh.map(row => row.name)).toEqual(expect.arrayContaining(['textbook_jobs_book_kind_created', 'textbook_jobs_book_created']))
  legacy(db)
  db.exec(`INSERT INTO pages(page_id,book_id,position,created_at) VALUES('page','book',1,1)`)
  db.prepare(`INSERT INTO textbook_jobs VALUES('book:parse','book','page','parse','parse',?,3,?,'failed','{}','{}','offline',1,2)`)
    .run(digest('page'), JSON.stringify(model))
  const store = open()
  try {
    expect(schema()).toEqual(fresh)
    expect(db.prepare(`SELECT page_id,request_key,input_hash,base_revision,provider,model,state,error,created_at,updated_at
      FROM textbook_jobs WHERE kind='parse'`).get()).toEqual({ page_id: 'page', request_key: 'parse', input_hash: digest('page'),
      base_revision: 3, ...model, state: 'failed', error: 'offline', created_at: 1, updated_at: 2 })
    store.verifyIntegrity()
  } finally { store.close() }
})

it('keeps the current task when a superseded request key is replayed', async () => {
  const { open, textbooks } = fixture()
  const store = open(), books = textbooks(store)
  const process = (requestId: string) => books.command({ action: 'process', bookId: 'book', requestId, retryUncertain: false }, model)
  try {
    await process('first')
    await process('second')
    await expect(process('first')).rejects.toThrow(/superseded task/)
    expect(await books.processing('book')).toMatchObject({ id: 'second', state: 'queued' })
    expect(store.read(processing)?.revision).toBe(2)
  } finally { store.close() }
})

it('upgrades tied checkpoints, readable evidence and the already-reserved total exactly once', async () => {
  const { db, open, textbooks } = fixture()
  legacy(db)
  for (let i = 0; i < 2; i++) {
    const store = open()
    try {
      expect(await textbooks(store).processing('book')).toEqual(checkpoint)
      expect(store.read(processing)?.revision).toBe(7)
      expect(store.read(ledger)?.revision).toBe(9)
      expect(JSON.parse(store.read(ledger)!.body)).toEqual(oldLedger)
      expect(db.prepare('SELECT occupied_nano FROM textbook_review_budget').get()?.occupied_nano).toBe(1_002_752_512)
      expect(db.prepare('SELECT state, reserved_nano, actual_nano FROM textbook_review_reservations ORDER BY state').all()).toEqual([
        { state: 'done', reserved_nano: 2_752_512, actual_nano: 126 }, { state: 'pending', reserved_nano: 2_752_512, actual_nano: null },
      ])
      expect(db.prepare('SELECT item_key,noul FROM textbook_review_scores').all()).toEqual([{ item_key: 'supported', noul: 0.81 }])
      expect(db.prepare('SELECT request_key,state FROM textbook_jobs ORDER BY rowid').all()).toEqual([
        { request_key: 'first', state: 'stale' }, { request_key: 'second', state: 'checking' },
      ])
      expect(db.prepare("SELECT name FROM pragma_table_info('textbook_jobs') WHERE name LIKE '%_json'").all()).toEqual([])
      expect(store.read(`${book}/processing/first/knowledge-candidate.json`)).toBeUndefined()
      expect(JSON.parse(store.read(`${book}/processing/second/knowledge-candidate.json`)!.body)).toEqual({ id: 'second' })
      expect(JSON.parse(store.read(`${book}/reviews/shared.json`)!.body)).toEqual({ from: 'second' })
      expect(JSON.parse(store.read(`${book}/reviews/first.independent.json`)!.body)).toEqual({ evidence: 'first' })
      expect(JSON.parse(store.read(`${book}/processing/first/page.json`)!.body)).toEqual({ progress: 'first' })
      expect(db.prepare('SELECT count(*) n FROM textbook_job_artifacts JOIN files USING(file_id)').get()?.n).toBe(7)
      store.verifyIntegrity()
    } finally { store.close() }
  }
})

it('reopens the intermediate tables with the same evidence, scores and reservation total', async () => {
  const { db, open, textbooks } = fixture()
  const artifact = `${book}/reviews/earlier.json`
  const seed = open()
  try {
    seed.commit([{ path: processing, expected: null, body: JSON.stringify(checkpoint) }, { path: ledger, expected: null, body: JSON.stringify(oldLedger) }])
  } finally { seed.close() }
  db.exec(`DROP TABLE textbook_job_artifacts;
    CREATE TABLE textbook_job_artifacts(job_id TEXT, purpose TEXT, path TEXT, body TEXT, PRIMARY KEY(job_id,path));
    CREATE TEMP TABLE previous_reservations AS SELECT * FROM textbook_review_reservations;
    CREATE TEMP TABLE previous_scores AS SELECT request_hash,item_key,noul FROM textbook_review_scores JOIN textbook_review_reservations USING(reservation_id);
    DROP TABLE textbook_review_scores; DROP TABLE textbook_review_reservations;
    CREATE TABLE textbook_review_reservations(request_hash TEXT PRIMARY KEY, job_id TEXT, state TEXT, reserved_nano INTEGER,
      model TEXT, input_tokens INTEGER, actual_nano INTEGER, response_hash TEXT, created_at INTEGER, updated_at INTEGER);
    INSERT INTO textbook_review_reservations SELECT request_hash,job_id,state,reserved_nano,model,input_tokens,actual_nano,response_hash,created_at,updated_at
      FROM previous_reservations ORDER BY reservation_id;
    CREATE TABLE textbook_review_scores(request_hash TEXT REFERENCES textbook_review_reservations, item_key TEXT, noul REAL, PRIMARY KEY(request_hash,item_key));
    INSERT INTO textbook_review_scores SELECT * FROM previous_scores;
    DROP TABLE previous_scores; DROP TABLE previous_reservations;`)
  db.prepare(`INSERT INTO textbook_job_artifacts VALUES('book:second','review',?,?)`).run(artifact, '{"score":0.8}')
  const store = open(), books = textbooks(store)
  try {
    const saved = await books.record(artifact, value => value)
    expect(saved.value).toEqual({ score: 0.8 })
    await books.saveRecord(artifact, { score: 0.9 }, saved.observed)
    expect(store.read(artifact)?.revision).toBe(2)
    expect(JSON.parse(store.read(ledger)!.body)).toEqual(oldLedger)
    store.verifyIntegrity()
  } finally { store.close() }
})

it('publishes a migrated page checkpoint without repeating its generation', async () => {
  const { db, open, textbooks } = fixture(1)
  legacy(db)
  const candidate = { unit: 'Numbers', title: 'Addition', supplemental: false,
    concepts: [{ name: 'Addition', definition: 'Combining numbers', example: '1 + 1', foundation: 'Counting', relatedNames: [] }] }
  const artifact = `${book}/processing/second/page.json`
  db.prepare(`UPDATE textbook_jobs SET checkpoint_json=?,artifacts_json=json_set(artifacts_json,?,json(?)) WHERE request_key='second'`)
    .run(JSON.stringify({ ...checkpoint, sourceKey: undefined, completedPages: 1, totalPages: 1 }),
      `$."${artifact}"`, JSON.stringify({ state: 'done', candidate, attempts: 1 }))
  const store = open(), books = textbooks(store)
  try {
    const image = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#fff' } }).png().toBuffer()
    const queued = await books.upload({ bookId: 'book', pageId: 'page', requestId: 'parse', position: 1, printedPage: '1' }, image, model)
    const parsing = await books.savePage({ ...queued, status: 'parsing' }, queued.revision)
    await books.parsed(parsing, '# Numbers\n\n1 + 1', [], [])
    const job = (await books.processing('book'))!, generate = vi.fn()
    await processTextbook(books, { ...job, sourceKey: (await textbookSnapshot(books, 'book')).sourceKey }, {
      signal: new AbortController().signal, commit: action => action(), generate, repair: vi.fn(), adjudicate: vi.fn(),
      review: async input => ({ id: digest(JSON.stringify(input)), scores: Object.fromEntries(Object.keys(input.questions)
        .map(key => [key, key === 'unsupported' ? 0.05 : 0.95])) }),
    })
    expect(await books.processing('book')).toMatchObject({ state: 'ready', completedPages: 1 })
    expect(generate).not.toHaveBeenCalled()
    expect(JSON.parse(store.read(`${book}/knowledge.json`)!.body).lessons[0]).toMatchObject({ title: 'Addition', pageIds: ['page'] })
    expect(store.read(`${book}/processing/second/knowledge-candidate.json`)).toBeUndefined()
    expect(store.read(artifact)).toBeDefined()
  } finally { store.close() }
})

it('leaves old jobs, ledger and version intact when a checkpoint or ledger cannot be decoded', () => {
  const { db, open } = fixture()
  legacy(db)
  db.exec(`UPDATE textbook_jobs SET checkpoint_json='{"state":"broken"}' WHERE request_key='second'`)
  expect(open).toThrow()
  expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(5)
  expect(db.prepare('SELECT body FROM textbook_review_ledger').get()?.body).toBe(JSON.stringify(oldLedger))
  db.prepare("UPDATE textbook_jobs SET checkpoint_json=? WHERE request_key='second'").run(JSON.stringify(checkpoint))
  db.exec("UPDATE textbook_review_ledger SET body='{}'")
  expect(open).toThrow()
  expect(db.prepare("SELECT checkpoint_json FROM textbook_jobs WHERE request_key='second'").get()?.checkpoint_json).toBe(JSON.stringify(checkpoint))
  expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(5)
  db.prepare('UPDATE textbook_review_ledger SET body=?').run(JSON.stringify(oldLedger))
  const recovered = open()
  try {
    expect(JSON.parse(recovered.read(`${book}/reviews/shared.json`)!.body)).toEqual({ from: 'second' })
    expect(JSON.parse(recovered.read(ledger)!.body)).toEqual(oldLedger)
  } finally { recovered.close() }
})

it('refuses altered evidence and never replaces the original file on a conflicting retry', () => {
  const { db, root, open } = fixture()
  const path = `${book}/reviews/shared.json`, body = '{"score":0.8}'
  const store = open()
  try {
    store.commit([{ path: processing, expected: null, body: JSON.stringify(checkpoint) }, { path, expected: null, body }])
  } finally { store.close() }
  const file = db.prepare('SELECT relative_path FROM textbook_job_artifacts JOIN files USING(file_id) WHERE path=?').get(path)!
  writeFileSync(join(root, String(file.relative_path)), '{"score":0.9}')
  const reopened = open()
  try {
    expect(() => reopened.read(path)).toThrow(/checksum/)
    expect(() => reopened.commit([{ path, expected: '1', body }])).toThrow(/Conflicting textbook artifact/)
    expect(() => reopened.read(path)).toThrow(/checksum/)
  } finally { reopened.close() }
})

it('imports a file-only ledger with scores under foreign keys and preserves CAS on the first new request', async () => {
  const { root, db, open, textbooks } = fixture()
  mkdirSync(dirname(join(root, ledger)), { recursive: true })
  writeFileSync(join(root, ledger), JSON.stringify(oldLedger))
  const store = open(), send = vi.fn<typeof fetch>(async () => Response.json(response))
  try {
    const review = createTextbookReviewer(textbooks(store), { budget: 2, job: 'new', retryUncertain: false, apiKey: 'test', signal: new AbortController().signal, fetch: send })
    await review(request)
    expect(send).not.toHaveBeenCalled()
    await review({ ...request, state: 'new' })
    expect(send).toHaveBeenCalledOnce()
    expect(store.read(ledger)?.revision).toBe(3)
    expect(db.prepare('SELECT occupied_nano FROM textbook_review_budget').get()?.occupied_nano).toBe(1_002_752_638)
  } finally { store.close() }
  const reopened = open()
  try { expect(reopened.read(ledger)?.revision).toBe(3) } finally { reopened.close() }
})

it('can trim a completed response without erasing the charge or dropping an unknown reservation', () => {
  const { db, open } = fixture()
  legacy(db)
  const store = open()
  try {
    const trimmed = { spent: oldLedger.spent, requests: { [digest('pending')]: oldLedger.requests[digest('pending')] } }
    store.commit([{ path: ledger, expected: '9', body: JSON.stringify(trimmed) }])
    expect(() => store.commit([{ path: ledger, expected: '10', body: '{"spent":0,"requests":{}}' }])).toThrow(/pending/)
    expect(JSON.parse(store.read(ledger)!.body)).toEqual(trimmed)
    expect(db.prepare(`SELECT cached,actual_nano,item_key,noul FROM textbook_review_reservations
      JOIN textbook_review_scores USING(reservation_id)`).all()).toEqual([{ cached: 0, actual_nano: 126, item_key: 'supported', noul: 0.81 }])
  } finally { store.close() }
})

it('keeps a lost charge across restart, bills one explicit retry and replays its scores', async () => {
  const { db, open, textbooks } = fixture()
  const send = vi.fn<typeof fetch>(async () => {
    expect(db.prepare('SELECT occupied_nano FROM textbook_review_budget').get()?.occupied_nano).toBe(5_505_024)
    return Response.json(response)
  }).mockRejectedValueOnce(new Error('offline'))
  const opts = { budget: 2 * REVIEW_RESERVE, job: 'original', retryUncertain: false, apiKey: 'test', signal: new AbortController().signal, fetch: send }
  const first = open()
  try { await expect(createTextbookReviewer(textbooks(first), opts)(request)).rejects.toMatchObject({ state: 'uncertain' }) } finally { first.close() }
  const store = open()
  try {
    await expect(createTextbookReviewer(textbooks(store), { ...opts, job: 'restart' })(request)).rejects.toMatchObject({ state: 'uncertain' })
    const retry = { ...opts, job: 'retry', retryUncertain: true }
    await expect(createTextbookReviewer(textbooks(store), { ...retry, budget: opts.budget - 1e-9 })(request)).rejects.toMatchObject({ state: 'budget' })
    const result = await createTextbookReviewer(textbooks(store), retry)(request)
    expect(result.scores).toEqual({ supported: 0.81 })
    expect(await createTextbookReviewer(textbooks(store), opts)(request)).toEqual(result)
    expect(send).toHaveBeenCalledTimes(2)
    expect(db.prepare('SELECT occupied_nano FROM textbook_review_budget').get()?.occupied_nano).toBe(2_752_638)
    expect(db.prepare('SELECT job_id,state,actual_nano FROM textbook_review_reservations ORDER BY rowid').all()).toEqual([
      { job_id: 'original', state: 'pending', actual_nano: null }, { job_id: 'retry', state: 'done', actual_nano: 126 },
    ])
  } finally { store.close() }
})
