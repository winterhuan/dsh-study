import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { evidenceForTopic, learningStatus, learningTopics, recommendedTopic } from '../../src/student/profile/derive.ts'
import { attachMistakePoints } from '../../src/student/profile/service.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { Mistake } from '../../src/student/mistakes/schema.ts'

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
const skill = { id: '71ee184b-436f-4f28-8bbd-ad672262631a', subject: 'math', name: 'Regrouping' } as const
const otherId = '4c292296-e3aa-4120-b55d-619063e37abc'
it('groups renamed workbook snapshots by ID, keeping same-name IDs and textbook concepts separate', () => {
  const rows = [
    answer('old', now - day, { source: 'workbook', knowledgePoints: [{ ...skill, name: 'Borrowing' }] }),
    answer('new', now, { source: 'workbook', knowledgePoints: [skill], conceptId: 'tens', outcome: 'incorrect' }),
    answer('other', now, { source: 'workbook', knowledgePoints: [{ ...skill, id: otherId }] }),
    answer('textbook', now, { source: 'workbook', conceptId: 'tens' }),
  ]
  const topics = learningTopics([], rows, now)
  expect(topics).toHaveLength(3)
  const topic = topics.find(item => item.knowledgePoint?.id === skill.id)!
  expect(topic).toMatchObject({ title: skill.name, subject: 'math', evidenceCount: 2, status: 'weak', latestAt: now })
  expect(topic.conceptId).toBeUndefined()
  expect(evidenceForTopic(topic, rows).map(row => row.id)).toEqual(['old', 'new'])
  expect(topics.find(item => item.knowledgePoint?.id === otherId)).toMatchObject({ evidenceCount: 1, status: 'progress' })
  expect(topics.find(item => item.conceptId === 'tens')).toMatchObject({ evidenceCount: 1, status: 'progress' })
})
it('joins confirmed mistake practice and targeted conversation to the workbook skill only for accepted revisions', () => {
  const question: Mistake = {
    id: 'm', batchId: 'batch', number: '1', stem: '42 - 26', answer: '26', reference: '16', note: '',
    confirmed: true, judgment: 'wrong', grading: 'parent', errorTags: [], links: [], regions: [{ pageId: 'p', x: 0, y: 0, width: 1, height: 1 }],
    workbookSource: { workbookId: 'w', pageId: 'p', sourceId: 's', round: 1, index: 0, points: [{ ...skill, name: 'Borrowing' }] },
  }
  const single = { kind: 'mistake' as const, mistakeId: 'm', revision: 3 }
  const group = { kind: 'mistakes' as const, group: { bookId: 'book', lessonId: 'lesson' }, questions: [{ mistakeId: 'm', revision: 2 }, { mistakeId: 'other', revision: 1 }] }
  const rows = [
    answer('workbook', now - day, { source: 'workbook', selection: undefined, knowledgePoints: [skill], outcome: 'incorrect' }),
    answer('redo', now, { source: 'practice', selection: single }),
    answer('group', now - 1, { selection: group, targetId: 'm' }),
    answer('stale', now, { selection: { ...single, revision: 1 } }),
    answer('unattributed', now, { selection: group }),
    answer('different', now, { selection: group, targetId: 'other' }),
  ]
  const catalog = {
    get: (owner: string, id: string) => owner === 'owner' && id === skill.id ? skill : undefined,
    find: () => { throw new Error('An existing ID must not be resolved by name') },
  }
  const questions = [{ question, revision: 3, equivalentRevisions: [2] }]
  attachMistakePoints(rows, 'owner', catalog, questions, new Map())
  const topic = learningTopics([], rows, now).find(item => item.knowledgePoint)!
  expect(topic).toMatchObject({ knowledgePoint: skill, evidenceCount: 3, status: 'progress', selection: single })
  expect(evidenceForTopic(topic, rows).map(row => row.id)).toEqual(['workbook', 'redo', 'group'])
  const foreign = answer('foreign', now, { selection: single })
  attachMistakePoints([foreign], 'foreign', catalog, questions, new Map())
  expect(foreign.knowledgePoints).toBeUndefined()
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
  db.exec("ALTER TABLE terms ADD COLUMN settings_json TEXT NOT NULL DEFAULT '{}'")
  db.prepare('INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,?,?,1)').run('legacy-term', 'qiqi', '2026–2027 first', 2, JSON.stringify(legacySettings))
  db.prepare('INSERT INTO workspace_settings VALUES(1,?,?,?,1)').run('ws-hash', 'qiqi', 'legacy-term')
  db.prepare("INSERT INTO record_revisions VALUES('.study/settings.json', 5)").run()
  db.exec('DROP TABLE learning_profiles; CREATE TABLE learning_profiles (owner TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL) STRICT')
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
    expect(inspect.prepare("SELECT 1 FROM pragma_table_info('terms') WHERE name='settings_json'").get()).toBeUndefined()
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
  db.exec("ALTER TABLE terms ADD COLUMN settings_json TEXT NOT NULL DEFAULT '{}'")
  db.prepare('INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,?,?,1)').run('term-1', 'child', '2026', 2, JSON.stringify({ profile: { nickname: '旧昵称', region: '北京市', schoolSystem: 'six-three', grade: 2, term: 'second' } }))
  db.prepare('INSERT INTO workspace_settings VALUES(1,?,?,?,1)').run('ws-keep', 'child', 'term-1')
  db.exec('DROP TABLE learning_profiles; CREATE TABLE learning_profiles (owner TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL) STRICT')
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

it('counts one response once for each confirmed knowledge point',()=>{
  const rows = [answer('both',now,{source:'workbook',knowledgePoints:[skill,{...skill,id:otherId,name:'Addition'}]}),
    answer('lesson',now,{knowledgePoints:[skill]})]
  const topics = learningTopics([],rows,now)
  expect(topics).toHaveLength(2)
  for (const topic of topics) expect(evidenceForTopic(topic,rows).map(e=>e.id)).toEqual(topic.knowledgePoint?.id === skill.id ? ['both','lesson'] : ['both'])
  expect(rows).toHaveLength(2)
})
