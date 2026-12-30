import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import type { StoredMistakeDiagnosisJob } from '../../src/student/mistakes/diagnosis.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'diagnosis-records-'))
  const path = join(root, 'records.sqlite')
  const open = () => new StudentRecordStore(path, root)
  open().close()
  const db = new DatabaseSync(path)
  db.exec(`INSERT INTO learners VALUES('child',NULL,0),('sibling',NULL,0);
    INSERT INTO terms(term_id,learner_id,label) VALUES('a','child','A'),('b','child','B'),('c','sibling','C');
    INSERT INTO workspace_settings VALUES(1,'space','child','a',1);`)
  onTestFinished(() => { db.close(); rmSync(root, { recursive: true, force: true }) })
  return { db, open }
}

const input: StoredMistakeDiagnosisJob = {
  mistakeIds: ['a', 'ignored', 'b', 'c'],
  chunks: [
    { subject: 'math', group: [{ id: 'c', revision: 1, number: '2', subject: 'math', stem: 'sum', actualWrongAnswer: '4' }, { id: 'a', revision: 3, number: '1', subject: 'math', stem: 'area' }] },
    { subject: 'english', group: [{ id: 'b', revision: 5, number: '', subject: 'english', stem: 'choose' }] },
  ], nextChunk: 1,
  snapshot: {
    id: 'batch', status: 'interrupted', error: 'offline', totalChunks: 2, completedChunks: 1, failedChunks: 1,
    items: [
      { mistakeId: 'c', revision: 1, links: [], errorTags: ['calculation', 'modeling'], diagnosis: 'Check the sum' },
      { mistakeId: 'a', revision: 3, errorTags: [], diagnosis: '', links: [
        { bookId: 'book', pageId: 'page', conceptId: 'area', lessonId: 'unit', indexSha256: 'a'.repeat(64), contentSha256: 'c'.repeat(64), label: 'Area' },
        { bookId: 'book', pageId: 'next', contentSha256: 'b'.repeat(64), label: 'Drawing' },
      ] },
    ],
    misses: [{ mistakeId: 'c', revision: 1, reason: 'noCandidate', skill: 'addition' }],
  },
}

it('restores a legacy batch, its selection order, misses and review links without exposing them across terms', () => {
  const { db, open } = fixture()
  db.exec(`PRAGMA user_version=5; DROP TABLE mistake_diagnosis_jobs;
    CREATE TABLE mistake_diagnosis_jobs(singleton INTEGER PRIMARY KEY, payload TEXT, updated_at INTEGER);
    CREATE TABLE learning_activities(id TEXT PRIMARY KEY, body TEXT);`)
  db.prepare('INSERT INTO mistake_diagnosis_jobs VALUES(1,?,101)').run(JSON.stringify(input))
  const store = open()
  try {
    expect(store.diagnosisJob()).toStrictEqual(input)
    expect(db.prepare("SELECT 1 FROM pragma_table_info('mistake_diagnosis_jobs') WHERE name='payload'").get()).toBeUndefined()
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name='learning_activities'").get()).toBeUndefined()
    expect(db.prepare('SELECT updated_at FROM mistake_diagnosis_jobs').get()?.updated_at).toBe(101)
    db.exec("UPDATE workspace_settings SET active_term_id='b'")
    expect(store.diagnosisJob()).toBeUndefined()
    const current = { ...input, snapshot: { ...input.snapshot, id: 'second', items: [], misses: [] } }
    store.saveDiagnosis(JSON.stringify(store.courseOwner()), current)
    db.exec("UPDATE workspace_settings SET learner_id='sibling',active_term_id='c'")
    expect(store.diagnosisJob()).toBeUndefined()
    db.exec("UPDATE workspace_settings SET learner_id='child',active_term_id='b'")
    expect(store.diagnosisJob()).toStrictEqual(current)
    db.exec("UPDATE workspace_settings SET active_term_id='a'")
    expect(store.diagnosisJob()).toStrictEqual(input)
  } finally { store.close() }
  const reopened = open()
  try {
    expect(reopened.diagnosisJob()).toStrictEqual(input)
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  } finally { reopened.close() }
})

it('keeps the last checkpoint on a stale candidate revision or an unrelated target and clears obsolete details on replacement', () => {
  const { db, open } = fixture()
  const store = open(), owner = JSON.stringify(store.courseOwner())
  try {
    store.saveDiagnosis(owner, input)
    const candidate = input.snapshot.items[0]!
    for (const changed of [{ revision: 9 }, { mistakeId: 'not-in-this-job' }]) {
      expect(() => store.saveDiagnosis(owner, { ...input, snapshot: { ...input.snapshot, items: [{ ...candidate, ...changed }] } })).toThrow()
      expect(store.diagnosisJob()).toStrictEqual(input)
    }
    const next = { ...input, snapshot: { id: 'new', status: 'running' as const, totalChunks: 2, completedChunks: 0, failedChunks: 0, items: [] }, nextChunk: 0 }
    store.saveDiagnosis(owner, next)
    expect(store.diagnosisJob()).toStrictEqual(next)
    expect(db.prepare('SELECT * FROM diagnosis_links').all()).toEqual([])
    expect(db.prepare('SELECT * FROM diagnosis_tags').all()).toEqual([])
  } finally { store.close() }
})

it('rolls back the whole schema update for a corrupt saved task or a populated retired activity store', () => {
  const { db, open } = fixture()
  db.exec(`PRAGMA user_version=5; DROP TABLE mistake_diagnosis_jobs; CREATE TABLE mistake_diagnosis_jobs(singleton INTEGER PRIMARY KEY, payload TEXT, updated_at INTEGER);
    INSERT INTO mistake_diagnosis_jobs VALUES(1,'{}',5); CREATE TABLE learning_activities(id TEXT PRIMARY KEY, body TEXT)`)
  expect(open).toThrow()
  expect(db.prepare('SELECT payload FROM mistake_diagnosis_jobs').get()?.payload).toBe('{}')
  db.prepare('UPDATE mistake_diagnosis_jobs SET payload=?').run(JSON.stringify(input))
  db.exec("INSERT INTO learning_activities VALUES('old','{}')")
  expect(open).toThrow(/learning_activities/)
  expect(db.prepare('SELECT id FROM learning_activities').get()?.id).toBe('old')
})
