import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { learningStatus, learningTopics, recommendedTopic } from '../../src/student/profile/derive.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'

const day = 86_400_000, now = Date.UTC(2026, 11, 10)
const selection = { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) }
function answer(id: string, at: number, values: Partial<LearningEvidence> = {}): LearningEvidence {
  return { id, at, sessionId: SessionId('session'), title: 'Subtraction', question: id, answer: '26', feedback: 'Check tens', recording: false, source: 'conversation', outcome: 'correct', hint: 'independent', selection, ...values }
}
it('never treats missing assessment, unknown help or repeated same-day answers as stable', () => {
  expect(learningStatus([], now)).toBe('unknown')
  expect(learningStatus([answer('q', now, { outcome: 'unknown' })], now)).toBe('uncertain')
  expect(learningStatus([answer('q', now, { hint: 'unknown' })], now)).toBe('uncertain')
  expect(learningStatus([answer('q', now, { hint: 'assisted' })], now)).toBe('assisted')
  expect(learningStatus([answer('q', now), answer('r', now - 10), answer('s', now - 20)], now)).toBe('progress')
  expect(learningStatus([answer('q', now), answer('q', now - day), answer('q', now - 2 * day)], now)).toBe('progress')
})
it('changes state from recent evidence and review time, including regression after improvement', () => {
  const rows = [answer('q', now), answer('r', now - day), answer('s', now - 2 * day)]
  expect(learningStatus(rows, now)).toBe('stable')
  expect(learningStatus(rows, now + 7 * day)).toBe('review')
  expect(learningStatus([rows[0]!], now + day)).toBe('review')
  expect(learningStatus([answer('wrong', now + 1, { outcome: 'incorrect' }), ...rows], now + 2)).toBe('weak')
})
it('does not spread lesson evidence across concepts or reuse a changed index for practice', () => {
  const book = { book: { id: 'book', title: 'Math', subject: 'math' }, pages: [{ id: 'page', status: 'confirmed', hasContent: true }], indexState: 'current', index: { review: { candidateSha256: selection.indexSha256 }, lessons: [{ id: 'lesson', title: 'Subtraction', pageIds: ['page'], supplemental: false }], concepts: [{ id: 'tens', name: 'Borrowing tens', sources: [{ lessonId: 'lesson' }] }] } } as KnowledgeBook
  const evidence = [answer('q', now, { outcome: 'incorrect' })]
  const topics = learningTopics([book], evidence, now)
  expect(topics.find(row => row.conceptId === 'tens')).toMatchObject({ evidenceCount: 0, status: 'unknown' })
  expect(recommendedTopic(topics)).toMatchObject({ title: 'Subtraction', status: 'weak' })
  const precise = learningTopics([book], [answer('q', now, { outcome: 'incorrect', conceptId: 'tens' })], now)
  expect(recommendedTopic(precise)?.conceptId).toBe('tens')
  const stale = learningTopics([{ ...book, indexState: 'stale' }], evidence, now)
  expect(stale[0]).toMatchObject({ status: 'weak', selection: null, evidenceCount: 1 })
  expect(recommendedTopic(stale)).toBeUndefined()
})
it('persists profile, observations and original assessments while rejecting conflicting saves and duplicate notes', () => {
  const root = mkdtempSync(join(tmpdir(), 'study-profile-')), path = join(root, 'records.sqlite')
  let store = new StudentRecordStore(path, root)
  onTestFinished(() => { store.close(); rmSync(root, { recursive: true, force: true }) })
  const owner = JSON.stringify(store.courseOwner()), original = store.learningProfile.read(owner)
  const saved = store.learningProfile.command(owner, { action: 'save', revision: original.revision, fields: { name: '琪琪', grade: '二年级', progress: '减法', goal: '独立解释借位' } })
  const note = { action: 'note' as const, id: 'note', text: '解释时需要帮助' }
  store.learningProfile.command(owner, note)
  store.learningProfile.command(owner, note)
  expect(store.learningProfile.read(owner).notes).toHaveLength(1)
  expect(() => store.learningProfile.command(owner, { ...note, text: 'changed' })).toThrow()
  expect(() => store.learningProfile.command(owner, { action: 'save', revision: 0, fields: original.fields })).toThrow()
  store.learningProfile.opened(owner, 'course')
  const evaluation = { attemptId: 'answer', outcome: 'incorrect' as const, hint: 'unknown' as const, reason: 'Forgot to subtract one ten' }
  store.learningProfile.assess(owner, 'session', evaluation)
  store.learningProfile.assess(owner, 'session', evaluation)
  expect(() => store.learningProfile.assess(owner, 'session', { ...evaluation, outcome: 'correct' })).toThrow()
  store.close(); store = new StudentRecordStore(path, root)
  expect(store.learningProfile.read(owner)).toMatchObject({ fields: saved.fields, lastCourseId: 'course', notes: [{ text: note.text }] })
  expect(store.learningProfile.assessment(owner, 'session', 'answer')).toEqual(evaluation)
  expect(store.learningProfile.assessment(owner, 'other', 'answer')).toBeUndefined()
  expect(store.learningProfile.read('other').fields.name).toBe('')
})

it('merges legacy term-settings profile into learning_profiles once without overwriting manual edits or changing courseOwner', () => {
  const root = mkdtempSync(join(tmpdir(), 'study-profile-migrate-')), path = join(root, 'records.sqlite')
  let store = new StudentRecordStore(path, root)
  onTestFinished(() => { store.close(); rmSync(root, { recursive: true, force: true }) })
  store.close()

  // Seed an older v2 database before profile unification: legacy term settings + an existing empty learning_profiles row with lastCourseId.
  const db = new DatabaseSync(path)
  const legacySettings = {
    format: 2, kind: 'term-settings', learnerId: 'qiqi', termId: 'legacy-term', revision: 5, updatedAt: now,
    profile: { region: '上海市', grade: 2, term: 'first', schoolYear: '2026–2027', schoolSystem: 'five-four', nickname: '琪琪', schoolAlias: '', parentConfirmation: '确认' },
  }
  const owner = JSON.stringify({ learnerId: 'qiqi', termId: 'legacy-term' })
  db.prepare("DELETE FROM storage_metadata WHERE key='profile-unified-v1'").run()
  db.prepare('INSERT INTO learners VALUES(?,?,?)').run('qiqi', '琪琪', now)
  db.prepare('INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,?,?,1)').run('legacy-term', 'qiqi', '2026–2027 first', 2, JSON.stringify(legacySettings))
  db.prepare('INSERT INTO workspace_settings VALUES(1,?,?,?,1)').run('ws-hash', 'qiqi', 'legacy-term')
  db.prepare("INSERT INTO record_revisions VALUES('.study/settings.json', 5)").run()
  db.prepare('INSERT INTO learning_profiles(owner,revision,body) VALUES(?,3,?)').run(owner, JSON.stringify({ revision: 3, fields: { name: '', grade: '', progress: '第3单元', goal: '' }, notes: [{ id: 'n1', text: '认真听讲', at: now }], lastCourseId: 'course-1' }))
  db.close()

  store = new StudentRecordStore(path, root)
  expect(store.courseOwner()).toEqual({ learnerId: 'qiqi', termId: 'legacy-term' })
  expect(store.learningProfile.read(owner)).toMatchObject({
    revision: 4,
    fields: { name: '琪琪', grade: '上海市 · 五四学制 · 二年级上册', progress: '第3单元', goal: '' },
    notes: [{ id: 'n1', text: '认真听讲', at: now }],
    lastCourseId: 'course-1', courseProgress: { 'course-1': 'active' },
  })
  store.verifyIntegrity()

  // Verify the duplicate legacy copy was cleared and subsequent edits are preserved across restarts.
  const updated = store.learningProfile.command(owner, { action: 'save', revision: 4, fields: { name: '琪琪', grade: '三年级', progress: '第3单元', goal: '自主阅读' } })
  expect(updated.revision).toBe(5)
  store.close()

  const inspect = new DatabaseSync(path, { readOnly: true })
  try {
    expect(inspect.prepare('SELECT settings_json FROM terms WHERE term_id=?').get('legacy-term')).toEqual({ settings_json: '{}' })
    expect(inspect.prepare("SELECT path FROM record_revisions WHERE path='.study/settings.json'").get()).toBeUndefined()
  } finally { inspect.close() }

  store = new StudentRecordStore(path, root)
  expect(store.learningProfile.read(owner)).toMatchObject({
    revision: 5,
    fields: { name: '琪琪', grade: '三年级', progress: '第3单元', goal: '自主阅读' },
  })
})

it('preserves existing non-empty learning_profiles fields when migrating legacy term settings', () => {
  const root = mkdtempSync(join(tmpdir(), 'study-profile-keep-')), path = join(root, 'records.sqlite')
  let store = new StudentRecordStore(path, root)
  onTestFinished(() => { store.close(); rmSync(root, { recursive: true, force: true }) })
  store.close()

  const db = new DatabaseSync(path)
  const owner = JSON.stringify({ learnerId: 'child', termId: 'term-1' })
  db.prepare("DELETE FROM storage_metadata WHERE key='profile-unified-v1'").run()
  db.prepare('INSERT INTO learners VALUES(?,?,?)').run('child', '旧昵称', now)
  db.prepare('INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,?,?,1)').run('term-1', 'child', '2026', 2, JSON.stringify({ profile: { nickname: '旧昵称', region: '北京市', schoolSystem: 'six-three', grade: 2, term: 'second' } }))
  db.prepare('INSERT INTO workspace_settings VALUES(1,?,?,?,1)').run('ws-keep', 'child', 'term-1')
  db.prepare('INSERT INTO learning_profiles(owner,revision,body) VALUES(?,2,?)').run(owner, JSON.stringify({ revision: 2, fields: { name: '新昵称', grade: '', progress: '', goal: '' }, notes: [], lastCourseId: null }))
  db.close()

  store = new StudentRecordStore(path, root)
  expect(store.learningProfile.read(owner).fields).toEqual({
    name: '新昵称',
    grade: '北京市 · 六三制 · 二年级下册',
    progress: '',
    goal: '',
  })
})
