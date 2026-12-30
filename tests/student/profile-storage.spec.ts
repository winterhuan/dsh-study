import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentRecordStore } from '../../src/student/records/store.ts'

const owner = JSON.stringify({ learnerId: 'learner-1', termId: 'term-1' })
const now = Date.UTC(2026, 11, 10)

function tempStore() {
  const root = mkdtempSync(join(tmpdir(), 'study-profile-storage-')), path = join(root, 'records.sqlite')
  let store = new StudentRecordStore(path, root)
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  return {
    root, path,
    get store() { return store },
    reopen() { store = new StudentRecordStore(path, root); return store },
    close() { store.close() },
  }
}

function seedIdentity(db: DatabaseSync) {
  db.prepare('INSERT OR IGNORE INTO learners(learner_id,display_name,created_at) VALUES(?,?,?)').run('learner-1', '琪琪', now)
  db.prepare("INSERT OR IGNORE INTO terms(term_id,learner_id,label,grade,starts_on,ends_on,row_revision) VALUES(?,?,?,NULL,NULL,NULL,1)").run('term-1', 'learner-1', '学期')
}

it('migrates legacy profile bodies into relational rows without truncating opens or inventing times', () => {
  const f = tempStore()
  f.close()
  const db = new DatabaseSync(f.path)
  try {
    seedIdentity(db)
    db.prepare("INSERT OR IGNORE INTO textbooks(book_id,title,subject_id,created_at) VALUES('book-math','数学','math',1)").run()
    db.prepare("INSERT INTO units(unit_id,book_id,title,position) VALUES(1,'book-math','第一单元',1)").run()
    db.prepare("INSERT INTO lessons(chapter_id,book_id,title,unit_id,position) VALUES('book-math:lesson-active','book-math','Active',1,1),('book-math:lesson-done','book-math','Done',1,2)").run()
    const openedAt: Record<string, number> = {}
    for (let index = 0; index < 55; index++) openedAt[`c${index}`] = 1000 + index
    const body = {
      revision: 1,
      fields: { name: '小琪', grade: '二年级', progress: '第3单元', goal: '独立阅读' },
      notes: [{ id: 'n1', text: '专注听讲', at: 1000 }],
      lastCourseId: 'last-pointer',
      courseProgress: { c1: 'done', 'done-only': 'done' },
      courseOpenedAt: openedAt,
      courseSyncedAt: { c0: 5000, 'sync-only': 6000 },
      currentLessons: { math: '["book-math","hash-math","lesson-active",""]' },
      completedLessons: { '["book-math","hash-math","lesson-done",""]': 2222, 'lesson-other-done': 3333 },
    }
    db.exec('DROP TABLE learning_profiles; CREATE TABLE learning_profiles (owner TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL) STRICT')
    db.prepare('INSERT INTO learning_profiles(owner,revision,body) VALUES(?,?,?)').run(owner, 7, JSON.stringify(body))
    db.exec('DROP TABLE learning_assessments; CREATE TABLE learning_assessments (owner TEXT NOT NULL, session_id TEXT NOT NULL, attempt_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,session_id,attempt_id)) STRICT')
    db.prepare('INSERT INTO learning_assessments VALUES(?,?,?,?)').run(owner, 'session-1', 'attempt-1',
      JSON.stringify({ attemptId: 'attempt-1', outcome: 'incorrect', hint: 'assisted', reason: 'Borrowed once', conceptId: 'borrow', targetId: 'lesson-math-active' }))
  } finally { db.close() }

  const store = f.reopen()
  const profile = store.learningProfile.read(owner)
  expect(profile).toMatchObject({
    revision: 7,
    fields: { name: '小琪', grade: '二年级', progress: '第3单元', goal: '独立阅读' },
    notes: [{ id: 'n1', text: '专注听讲', at: 1000 }],
    lastCourseId: 'last-pointer',
    currentLessons: { math: '["book-math","hash-math","lesson-active",""]' },
    completedLessons: { '["book-math","hash-math","lesson-done",""]': 2222, 'lesson-other-done': 3333 },
  })
  expect(Object.keys(profile.courseOpenedAt ?? {})).toHaveLength(55)
  expect(profile.courseOpenedAt?.['last-pointer']).toBeUndefined()
  expect(profile.courseProgress).toMatchObject({ c1: 'done', 'done-only': 'done', c54: 'active', 'last-pointer': 'active' })
  expect(profile.courseProgress?.['sync-only']).toBeUndefined()
  expect(profile.courseSyncedAt).toEqual({ c0: 5000, 'sync-only': 6000 })
  expect(store.learningProfile.assessment(owner, 'session-1', 'attempt-1')).toEqual({
    attemptId: 'attempt-1', outcome: 'incorrect', hint: 'assisted', reason: 'Borrowed once', conceptId: 'borrow', targetId: 'lesson-math-active',
  })
  f.close()

  const inspect = new DatabaseSync(f.path, { readOnly: true })
  try {
    expect((inspect.prepare('PRAGMA table_info(learning_profiles)').all() as { name: string }[]).map(row => row.name)).toContain('term_id')
    expect((inspect.prepare('PRAGMA table_info(learning_profiles)').all() as { name: string }[]).map(row => row.name)).not.toContain('owner')
    expect(inspect.prepare("SELECT name FROM sqlite_schema WHERE name IN ('legacy_learning_profiles','legacy_learning_assessments')").all()).toEqual([])
    expect(inspect.prepare("SELECT open_seq,opened_at,state FROM course_progress WHERE term_id='term-1' AND course_id='last-pointer'").get()).toEqual({ open_seq: 56, opened_at: null, state: 'active' })
    expect(inspect.prepare("SELECT open_seq FROM course_progress WHERE term_id='term-1' AND course_id='c0'").get()).toEqual({ open_seq: 1 })
    expect(inspect.prepare("SELECT open_seq,opened_at FROM course_progress WHERE term_id='term-1' AND course_id='done-only'").get()).toEqual({ open_seq: null, opened_at: null })
    expect(inspect.prepare("SELECT subject_id,directory_hash,state,completed_at FROM lesson_progress WHERE term_id='term-1' AND lesson_id='book-math:lesson-active'").get()).toEqual({
      subject_id: 'math', directory_hash: 'hash-math', state: 'active', completed_at: null,
    })
    expect(inspect.prepare("SELECT subject_id,directory_hash,state,completed_at FROM lesson_progress WHERE term_id='term-1' AND lesson_id='book-math:lesson-done'").get()).toEqual({
      subject_id: 'math', directory_hash: 'hash-math', state: 'done', completed_at: 2222,
    })
    expect(inspect.prepare("SELECT subject_id,directory_hash,state,completed_at FROM lesson_progress WHERE term_id='term-1' AND lesson_id='lesson-other-done'").get()).toEqual({
      subject_id: 'other', directory_hash: null, state: 'done', completed_at: 3333,
    })
  } finally { inspect.close() }
})

it('keeps cleared and synced courses inactive while opens advance order and preserve completion', () => {
  const f = tempStore()
  const store = f.store
  store.learningProfile.synced(owner, 'sync-only')
  expect(store.learningProfile.read(owner)).toMatchObject({ revision: 0, lastCourseId: null })
  expect(store.learningProfile.read(owner).courseProgress).toBeUndefined()
  expect(store.learningProfile.read(owner).courseSyncedAt).toEqual({ 'sync-only': expect.any(Number) })

  store.learningProfile.opened(owner, 'c1')
  const done = store.learningProfile.command(owner, { action: 'course-progress', id: 'c1', revision: 0, state: 'done' })
  expect(done.revision).toBe(1)
  store.learningProfile.opened(owner, 'c1')
  expect(store.learningProfile.read(owner)).toMatchObject({ revision: 1, courseProgress: { c1: 'done' }, lastCourseId: 'c1' })

  const cleared = store.learningProfile.command(owner, { action: 'course-progress', id: 'c1', revision: 1, state: 'clear' })
  expect(cleared.revision).toBe(2)
  expect(cleared.courseProgress).toBeUndefined()
  expect(cleared.courseOpenedAt).toHaveProperty('c1')
  expect(cleared.lastCourseId).toBe('c1')
  store.learningProfile.synced(owner, 'c1')
  expect(store.learningProfile.read(owner)).toMatchObject({ revision: 2, lastCourseId: 'c1' })
  expect(store.learningProfile.read(owner).courseProgress).toBeUndefined()
  expect(store.learningProfile.read(owner).courseSyncedAt).toHaveProperty('c1')

  const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
  try {
    store.learningProfile.opened(owner, 'c2')
    store.learningProfile.opened(owner, 'c3')
  } finally { clock.mockRestore() }
  expect(store.learningProfile.read(owner)).toMatchObject({ lastCourseId: 'c3', courseProgress: { c2: 'active', c3: 'active' } })

  const active1 = store.learningProfile.command(owner, { action: 'lesson-progress', subject: 'math', id: 'l1', revision: 2, state: 'active' })
  expect(active1.revision).toBe(3)
  const done3 = store.learningProfile.command(owner, { action: 'lesson-progress', subject: 'math', id: 'l3', revision: 3, state: 'done' })
  expect(done3).toMatchObject({ revision: 4, currentLessons: { math: 'l1' }, completedLessons: { l3: expect.any(Number) } })
  const active2 = store.learningProfile.command(owner, { action: 'lesson-progress', subject: 'math', id: 'l2', revision: 4, state: 'active' })
  expect(active2).toMatchObject({ revision: 5, currentLessons: { math: 'l2' }, completedLessons: { l3: expect.any(Number) } })
  const done2 = store.learningProfile.command(owner, { action: 'lesson-progress', subject: 'math', id: 'l2', revision: 5, state: 'done' })
  expect(done2.currentLessons).toEqual({})
  expect(done2.completedLessons).toMatchObject({ l2: expect.any(Number), l3: expect.any(Number) })
  const cleared3 = store.learningProfile.command(owner, { action: 'lesson-progress', subject: 'math', id: 'l3', revision: 6, state: 'clear' })
  expect(cleared3.completedLessons).not.toHaveProperty('l3')
  expect(cleared3.completedLessons).toHaveProperty('l2')
  store.verifyIntegrity()
  f.close()
})
