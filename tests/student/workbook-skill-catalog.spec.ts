import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { KnowledgePointCatalog } from '../../src/student/knowledge/catalog.ts'

it('reuses a persisted subject-scoped skill identity regardless of evidence kind', () => {
  const db = new DatabaseSync(':memory:')
  onTestFinished(() => db.close())
  const catalog = new KnowledgePointCatalog(db)

  const first = catalog.getOrCreate('learner-term', 'english', '  Spelling   fruit words ')
  const repeated = catalog.getOrCreate('learner-term', 'english', 'Spelling fruit words')
  const otherSubject = catalog.getOrCreate('learner-term', 'chinese', 'Spelling fruit words')
  const otherOwner = catalog.getOrCreate('another-term', 'english', 'Spelling fruit words')

  expect(first.id).toMatch(/^[0-9a-f-]{36}$/u)
  expect(repeated).toEqual(first)
  expect(new Set([first.id, otherSubject.id, otherOwner.id]).size).toBe(3)
  expect(new KnowledgePointCatalog(db).find('learner-term', 'english', 'Spelling fruit words')).toEqual(first)
})

it('applies the existing subject alias normalization before unique lookup', () => {
  const db = new DatabaseSync(':memory:')
  onTestFinished(() => db.close())
  const catalog = new KnowledgePointCatalog(db)
  const first = catalog.getOrCreate('learner-term', 'math', '交换乘数的位置，积不变')
  const same = catalog.getOrCreate('learner-term', 'math', '乘法交换律')
  expect(same).toEqual(first)
  expect(first.name).toBe('乘法交换律')
})
