import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { rewardQuestion } from '../../src/student/rewards/derive.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'

const owner = JSON.stringify({ learnerId: 'learner-1', termId: 'term-1' })
const sessionId = SessionId('s1')

function answer(id: string, extra: Partial<LearningEvidence> = {}): LearningEvidence {
  return {
    id, sessionId, at: 1500, title: 'Addition', question: `Question ${id}`, answer: '34', feedback: 'Try making ten', recording: false,
    source: 'conversation', outcome: 'incorrect', hint: 'unknown',
    selection: { kind: 'passage', bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) }, ...extra,
  }
}

it('migrates reward settings, receipts and placements while keeping visible-only unlock, placement and agreement rules', () => {
  const root = mkdtempSync(join(tmpdir(), 'study-rewards-storage-')), path = join(root, 'records.sqlite')
  let store = new StudentRecordStore(path, root)
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  store.close()

  const db = new DatabaseSync(path)
  try {
    db.prepare('INSERT OR IGNORE INTO learners(learner_id,display_name,created_at) VALUES(?,?,?)').run('learner-1', '琪琪', 1000)
    db.prepare("INSERT OR IGNORE INTO terms(term_id,learner_id,label,grade,starts_on,ends_on,row_revision) VALUES(?,?,?,NULL,NULL,NULL,1)").run('term-1', 'learner-1', '学期')
    db.exec(`CREATE TABLE learning_rewards (owner TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
      CREATE TABLE learning_reward_receipts (owner TEXT NOT NULL, question TEXT NOT NULL, evidence_id TEXT NOT NULL, session_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,question), UNIQUE(owner,evidence_id)) STRICT;`)
    db.prepare('INSERT INTO learning_rewards VALUES(?,?)').run(owner, JSON.stringify({
      revision: 4, theme: 'ocean', startedAt: 1000,
      agreement: { title: '一起去公园', start: 1, fulfilledAt: null },
      diorama: { ocean: { shell: { slot: 0, facing: 1 }, otter: { slot: 1, facing: 0 } } },
    }))
    const insert = db.prepare('INSERT INTO learning_reward_receipts VALUES(?,?,?,?,?)')
    for (let index = 1; index <= 5; index++) {
      insert.run(owner, `key-${index}`, `e${index}`, index === 5 ? 's2' : 's1', JSON.stringify({
        evidenceId: `e${index}`, sessionId: index === 5 ? 's2' : 's1', kind: 'try', at: 1000 + index, step: index,
      }))
    }
  } finally { db.close() }

  store = new StudentRecordStore(path, root)
  const rewards = store.learningRewards
  const allowsS1 = (id: string) => id === 's1', allowsAll = () => true
  const s1View = rewards.view(owner, [], allowsS1, 2000)
  expect(s1View).toMatchObject({
    count: 4, total: 4,
    settings: {
      revision: 4, theme: 'ocean', startedAt: 1000,
      agreement: { title: '一起去公园', start: 1, fulfilledAt: null },
      diorama: { ocean: { shell: { slot: 0, facing: 1 } } },
    },
    agreementProgress: 3,
  })
  expect(s1View.settings.diorama?.ocean).not.toHaveProperty('otter')
  expect(s1View.receipts.map(row => [row.evidenceId, row.step])).toEqual([['e4', 4], ['e3', 3], ['e2', 2], ['e1', 1]])
  const allView = rewards.view(owner, [], allowsAll, 2000)
  expect(allView).toMatchObject({ count: 5, total: 5, agreementProgress: 4 })
  expect(allView.settings.diorama?.ocean).toMatchObject({ shell: { slot: 0, facing: 1 }, otter: { slot: 1, facing: 0 } })

  expect(() => rewards.command(owner, { action: 'diorama', revision: 4, theme: 'ocean', placements: { otter: { slot: 2, facing: 0 } } }, [], allowsS1, 2000))
    .toThrow('这件收藏品还未解锁')
  expect(() => rewards.command(owner, { action: 'diorama', revision: 4, theme: 'ocean', placements: { shell: { slot: 1, facing: 2 } } }, [], allowsS1, 2000))
    .toThrow('刷新')
  expect(rewards.view(owner, [], allowsS1, 2000).settings).toMatchObject({ revision: 4, diorama: { ocean: { shell: { slot: 0, facing: 1 } } } })
  rewards.command(owner, { action: 'diorama', revision: 4, theme: 'ocean', placements: { shell: { slot: 2, facing: 2 } } }, [], allowsS1, 2000)
  expect(rewards.view(owner, [], allowsS1, 2000).settings).toMatchObject({
    revision: 5, diorama: { ocean: { shell: { slot: 2, facing: 2 } } },
  })
  expect(rewards.view(owner, [], allowsAll, 2000).settings.diorama?.ocean).toMatchObject({
    shell: { slot: 2, facing: 2 }, otter: { slot: 1, facing: 0 },
  })

  rewards.command(owner, { action: 'diorama', revision: 5, theme: 'ocean', placements: {} }, [], allowsS1, 2000)
  expect(rewards.view(owner, [], allowsS1, 2000).settings.diorama).toBeUndefined()
  expect(rewards.view(owner, [], allowsAll, 2000).settings.diorama?.ocean).toEqual({ otter: { slot: 1, facing: 0 } })

  expect(() => rewards.command(owner, { action: 'fulfill', revision: 6 }, [], allowsS1, 2000)).toThrow('约定还在积累中')
  const claim6 = rewards.command(owner, { action: 'claim', evidenceId: 'e6' }, [answer('e6')], allowsS1, 2000)
  expect(claim6).toMatchObject({ added: true, receipt: { evidenceId: 'e6', kind: 'try', at: 2000, step: 5 } })
  expect(rewards.view(owner, [], allowsS1, 2000).agreementProgress).toBe(4)
  const claim7 = rewards.command(owner, { action: 'claim', evidenceId: 'e7' }, [answer('e7')], allowsS1, 2000)
  expect(claim7).toMatchObject({ added: true, receipt: { evidenceId: 'e7', step: 6 } })
  expect(rewards.command(owner, { action: 'claim', evidenceId: 'e7' }, [answer('e7')], allowsS1, 2000)).toMatchObject({
    added: false, receipt: { evidenceId: 'e7', step: 6 },
  })
  expect(rewards.view(owner, [], allowsS1, 2000).agreementProgress).toBe(5)
  rewards.command(owner, { action: 'fulfill', revision: 6 }, [], allowsS1, 2000)
  expect(rewards.view(owner, [], allowsS1, 2000).settings.agreement).toEqual({ title: '一起去公园', start: 1, fulfilledAt: 2000 })
  rewards.command(owner, { action: 'theme', revision: 7, theme: 'space' }, [], allowsS1, 2000)
  expect(rewards.view(owner, [], allowsS1, 2000).settings).toMatchObject({ theme: 'space', startedAt: 1000, revision: 8 })

  store.verifyIntegrity()
  store.close()
  const inspect = new DatabaseSync(path, { readOnly: true })
  try {
    expect(inspect.prepare("SELECT name FROM sqlite_schema WHERE name IN ('learning_rewards','learning_reward_receipts','legacy_learning_rewards','legacy_learning_reward_receipts')").all()).toEqual([])
    expect(inspect.prepare("SELECT theme,started_at,agreement_title,agreement_start_seq,fulfilled_at,revision FROM reward_settings WHERE term_id='term-1'").get()).toEqual({
      theme: 'space', started_at: 1000, agreement_title: '一起去公园', agreement_start_seq: 1, fulfilled_at: 2000, revision: 8,
    })
    expect(inspect.prepare("SELECT seq,evidence_id,question_key,session_id,kind,claimed_at FROM reward_receipts WHERE term_id='term-1' ORDER BY seq").all()).toEqual([
      { seq: 1, evidence_id: 'e1', question_key: 'key-1', session_id: 's1', kind: 'try', claimed_at: 1001 },
      { seq: 2, evidence_id: 'e2', question_key: 'key-2', session_id: 's1', kind: 'try', claimed_at: 1002 },
      { seq: 3, evidence_id: 'e3', question_key: 'key-3', session_id: 's1', kind: 'try', claimed_at: 1003 },
      { seq: 4, evidence_id: 'e4', question_key: 'key-4', session_id: 's1', kind: 'try', claimed_at: 1004 },
      { seq: 5, evidence_id: 'e5', question_key: 'key-5', session_id: 's2', kind: 'try', claimed_at: 1005 },
      { seq: 6, evidence_id: 'e6', question_key: createHash('sha256').update(rewardQuestion(answer('e6'))!).digest('hex'), session_id: 's1', kind: 'try', claimed_at: 2000 },
      { seq: 7, evidence_id: 'e7', question_key: createHash('sha256').update(rewardQuestion(answer('e7'))!).digest('hex'), session_id: 's1', kind: 'try', claimed_at: 2000 },
    ])
    expect(inspect.prepare("SELECT theme,item_id,slot,facing FROM reward_placements WHERE term_id='term-1'").all()).toEqual([
      { theme: 'ocean', item_id: 'otter', slot: 1, facing: 0 },
    ])
  } finally { inspect.close() }
})
