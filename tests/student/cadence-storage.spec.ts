import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecordStore } from '../../src/student/records/store.ts'

const owner = JSON.stringify({ learnerId: 'learner-1', termId: 'term-1' })
const now = Date.UTC(2026, 11, 10)

function tempStore() {
  const root = mkdtempSync(join(tmpdir(), 'study-cadence-storage-')), path = join(root, 'records.sqlite')
  let store = new StudentRecordStore(path, root)
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  return {
    root, path,
    get store() { return store },
    reopen() { store = new StudentRecordStore(path, root); return store },
    close() { store.close() },
  }
}

it('migrates legacy check-ins, English touches and reading logs without truncating stored facts', () => {
  const f = tempStore()
  f.close()
  const lessons = Array.from({ length: 205 }, (_, index) => `b:l${index}`)
  const versions = [...Array.from({ length: 55 }, (_, index) => `ver-${index}`), 'ver-10']
  const db = new DatabaseSync(f.path)
  try {
    db.prepare('INSERT OR IGNORE INTO learners(learner_id,display_name,created_at) VALUES(?,?,?)').run('learner-1', '琪琪', now)
    db.prepare("INSERT OR IGNORE INTO terms(term_id,learner_id,label,grade,starts_on,ends_on,row_revision) VALUES(?,?,?,NULL,NULL,NULL,1)").run('term-1', 'learner-1', '学期')
    db.exec(`CREATE TABLE study_cadence_checkins (owner TEXT NOT NULL, window_key TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), PRIMARY KEY(owner, window_key)) STRICT;
      CREATE TABLE study_english_touches (owner TEXT NOT NULL, touch_date TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), PRIMARY KEY(owner, touch_date)) STRICT;
      CREATE TABLE study_reading_entries (id TEXT PRIMARY KEY, owner TEXT NOT NULL, read_date TEXT NOT NULL, source_key TEXT, body TEXT NOT NULL CHECK(json_valid(body))) STRICT;`)
    db.prepare('INSERT INTO study_cadence_checkins VALUES(?,?,?)').run(owner, 'weekly:2026-W53', JSON.stringify({
      period: 'weekly', windowKey: '2026-W53', completedLessonKeys: lessons, completedMistakeIds: ['m1', 'm2', 'm1'],
      examVersionIds: versions, updatedAt: 999,
    }))
    db.prepare('INSERT INTO study_english_touches VALUES(?,?,?)').run(owner, '2026-12-29', JSON.stringify({ date: '2026-12-29', kind: 'vocab', note: 'old', at: 500 }))
    db.prepare('INSERT INTO study_reading_entries VALUES(?,?,?,?,?)').run('read_old', owner, '2026-12-28', 'src-1', JSON.stringify({
      id: 'read_old', date: '2026-12-28', title: '小动物过冬', category: 'workbook', chars: 300, pages: 2, sourceKey: 'src-1', content: '短文', note: '认真读', at: 400,
    }))
  } finally { db.close() }

  const store = f.reopen()
  const migrated = store.cadence.readCheckIn(owner, 'weekly', '2026-W53', now)
  expect(migrated.completedLessonKeys).toEqual(lessons)
  expect(migrated.completedMistakeIds).toEqual(['m1', 'm2'])
  expect(migrated.examVersionIds).toEqual(versions.slice(0, 55))
  expect(migrated.updatedAt).toBe(now)
  expect(store.cadence.listEnglishTouches(owner)).toEqual([{ date: '2026-12-29', kind: 'vocab', note: 'old', at: 500 }])
  expect(store.cadence.listReadings(owner)).toEqual([{
    id: 'read_old', date: '2026-12-28', title: '小动物过冬', category: 'workbook', chars: 300, pages: 2, sourceKey: 'src-1', content: '短文', note: '认真读', at: 400,
  }])

  store.cadence.setItemDone(owner, 'daily', '2026-12-29', 'lesson', 'book:lesson', true, now)
  store.cadence.setItemDone(owner, 'daily', '2026-12-29', 'mistake', 'chinese:m1', true, now)
  store.cadence.setItemDone(owner, 'daily', '2026-12-29', 'lesson', 'book:lesson', false, now)
  expect(store.cadence.readCheckIn(owner, 'daily', '2026-12-29', now)).toMatchObject({
    completedLessonKeys: [], completedMistakeIds: ['chinese:m1'], updatedAt: now,
  })
  for (let index = 0; index < 220; index++) store.cadence.setItemDone(owner, 'monthly', '2026-12', 'lesson', `m:l${index}`, true, now)
  expect(store.cadence.readCheckIn(owner, 'monthly', '2026-12', now).completedLessonKeys).toHaveLength(220)
  for (let index = 0; index < 60; index++) store.cadence.recordExamVersion(owner, 'monthly', '2026-12', `p${index}`, now)
  const monthly = store.cadence.recordExamVersion(owner, 'monthly', '2026-12', 'p10', now)
  expect(monthly.examVersionIds).toHaveLength(60)
  expect(monthly.examVersionIds[0]).toBe('p10')
  expect(monthly.examVersionIds.filter(id => id === 'p10')).toHaveLength(1)

  const touched = store.cadence.recordEnglishTouch(owner, { date: '2026-12-29', kind: 'listening', note: 'new', at: now })
  expect(touched).toEqual({ date: '2026-12-29', kind: 'listening', note: 'new', at: now })
  expect(store.cadence.listEnglishTouches(owner)).toEqual([touched])
  const updatedReading = store.cadence.logReading(owner, {
    date: '2026-12-30', title: '小动物过冬（重读）', category: 'book', chars: 0, pages: 0, sourceKey: 'src-1', note: '', at: now,
  })
  expect(updatedReading).toMatchObject({ id: 'read_old', date: '2026-12-30', title: '小动物过冬（重读）', chars: 300, pages: 2, sourceKey: 'src-1', content: '短文', note: '认真读' })
  expect(store.cadence.removeReading(owner, 'read_old')).toBe(true)
  expect(store.cadence.listReadings(owner)).toEqual([])
  f.close()

  const inspect = new DatabaseSync(f.path, { readOnly: true })
  try {
    expect(inspect.prepare("SELECT name FROM sqlite_schema WHERE name IN ('study_cadence_checkins','study_english_touches','study_reading_entries')").all()).toEqual([])
    expect(inspect.prepare("SELECT window_start FROM cadence_lessons WHERE term_id='term-1' AND lesson_id='b:l0' AND period='weekly'").get()).toEqual({ window_start: '2026-12-28' })
    expect(inspect.prepare("SELECT completed_at FROM cadence_lessons WHERE term_id='term-1' AND lesson_id='b:l0' AND period='weekly'").get()).toEqual({ completed_at: null })
    expect(inspect.prepare("SELECT window_start FROM cadence_lessons WHERE term_id='term-1' AND period='monthly' LIMIT 1").get()).toEqual({ window_start: '2026-12-01' })
    expect(inspect.prepare("SELECT count(*) AS count FROM cadence_lessons WHERE term_id='term-1' AND period='weekly'").get()).toEqual({ count: 205 })
    expect(inspect.prepare("SELECT count(*) AS count FROM cadence_papers WHERE term_id='term-1' AND period='weekly'").get()).toEqual({ count: 55 })
  } finally { inspect.close() }
})
