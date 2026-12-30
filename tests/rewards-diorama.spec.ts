import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { StudentRecordStore } from '../src/student/records/store.ts'
import { rewardSettingsSchema } from '../src/student/rewards/schema.ts'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'study-reward-diorama-'))
  const path = join(root, 'records.sqlite')
  const store = new StudentRecordStore(path, root)
  return { root, path, store, owner: JSON.stringify(store.courseOwner()) }
}

it('parses legacy reward JSON without a diorama field', () => {
  expect(rewardSettingsSchema.parse({ revision: 1, theme: 'ocean', startedAt: 100, agreement: null })).toMatchObject({ theme: 'ocean' })
})

it('persists valid placements and rejects locked items, duplicate slots, and stale revisions', () => {
  const f = fixture()
  try {
    f.store.learningRewards.command(f.owner, { action: 'theme', revision: 0, theme: 'ocean' }, [], () => true, 100)
    const evidence = Array.from({ length: 5 }, (_, index) => ({ id: `step-${index}`, sessionId: SessionId('main'), at: 101 + index, title: 'Test', question: `Question ${index}`, answer: 'A', feedback: 'Good', recording: false, source: 'conversation' as const, outcome: 'correct' as const, hint: 'independent' as const, selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) } }))
    for (const row of evidence) f.store.learningRewards.command(f.owner, { action: 'claim', evidenceId: row.id }, evidence, () => true, 110)
    const save = (placements: Record<string, { slot: number; facing?: number }>, revision = f.store.learningRewards.view(f.owner, [], () => true, 101).settings.revision) => f.store.learningRewards.command(f.owner, { action: 'diorama', revision, theme: 'ocean', placements }, [], () => true, 101)
    expect(save({ shell: { slot: 0 }, otter: { slot: 1, facing: 2 } })).toMatchObject({ added: false })
    expect(f.store.learningRewards.view(f.owner, [], () => true, 102).settings.diorama?.ocean).toEqual({ shell: { slot: 0, facing: 0 }, otter: { slot: 1, facing: 2 } })
    expect(() => save({ turtle: { slot: 2 } })).toThrow('还未解锁')
    expect(() => save({ shell: { slot: 0 }, otter: { slot: 0 } })).toThrow('槽位')
    expect(() => save({}, 0)).toThrow('已更新')
  } finally { f.store.close(); rmSync(f.root, { recursive: true, force: true }) }
})

it('loads pre-diorama SQLite rows and migrates settings before adding placements', () => {
  const f = fixture()
  try {
    f.store.learningRewards.command(f.owner, { action: 'theme', revision: 0, theme: 'forest' }, [], () => true, 100)
    f.store.close()
    const db = new DatabaseSync(f.path)
    const old = { revision: 1, theme: 'forest', startedAt: 100, agreement: null }
    db.exec('DELETE FROM reward_settings; CREATE TABLE learning_rewards(body TEXT NOT NULL, owner TEXT PRIMARY KEY) STRICT')
    db.prepare('INSERT INTO learning_rewards(body,owner) VALUES(?,?)').run(JSON.stringify(old), f.owner)
    db.close()
    const reopened = new StudentRecordStore(f.path, f.root)
    try {
      expect(reopened.learningRewards.view(f.owner, [], () => true, 101).settings.diorama).toBeUndefined()
      reopened.learningRewards.command(f.owner, { action: 'diorama', revision: 1, theme: 'forest', placements: { sprout: { slot: 4 } } }, [], () => true, 102)
      expect(reopened.learningRewards.view(f.owner, [], () => true, 103).settings.diorama?.forest).toEqual({ sprout: { slot: 4, facing: 0 } })
    } finally { reopened.close() }
  } finally { rmSync(f.root, { recursive: true, force: true }) }
})
