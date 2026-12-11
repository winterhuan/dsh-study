import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { validVocabularyTerm, normalizeVocabularyTerm } from '../../src/student/vocabulary/schema.ts'
import { tutoringMaterial } from '../../src/student/tutoring/material.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'student-vocab-'))
  const record = new StudentRecordStore(join(root, 'records.sqlite'), root)
  onTestFinished(async () => { record.close(); await rm(root, { recursive: true, force: true }) })
  const owner = JSON.stringify(record.courseOwner())
  const source = {
    bookId: 'en-book', lessonId: 'unit-1', pageId: 'page-1',
    contentSha256: 'a'.repeat(64), indexSha256: 'b'.repeat(64),
    sentence: 'Look at the little brown bear.',
  }
  return { root, record, owner, source }
}

it('validates 1–4 English words, deduplicates per learner and appends sources idempotently', async () => {
  expect(validVocabularyTerm('bear')).toBe(true)
  expect(validVocabularyTerm("don't give up")).toBe(true)
  expect(validVocabularyTerm('ice-cream cone')).toBe(true)
  expect(validVocabularyTerm('one two three four')).toBe(true)
  expect(validVocabularyTerm('one two three four five')).toBe(false)
  expect(validVocabularyTerm('小熊')).toBe(false)
  expect(validVocabularyTerm('   ')).toBe(false)
  expect(normalizeVocabularyTerm('  Brown   Bear  ')).toBe('brown bear')

  const f = await fixture()
  const first = f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'add-1', term: 'Brown Bear', source: f.source }, 100)
  expect(first.entry?.term).toBe('Brown Bear')
  expect(first.entry?.meaning).toBe('')
  expect(first.entry?.sources).toHaveLength(1)

  const retried = f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'add-1', term: 'Brown Bear', source: f.source }, 105)
  expect(retried).toEqual(first)
  expect(() => f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'add-1', term: 'Different', source: f.source }, 106)).toThrow()

  const secondSource = { ...f.source, lessonId: 'unit-2', pageId: 'page-2', sentence: 'A brown bear sleeps.' }
  const merged = f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'add-2', term: 'brown bear', meaning: '棕熊', source: secondSource }, 200)
  expect(merged.entry?.id).toBe(first.entry?.id)
  expect(merged.entry?.revision).toBe(2)
  expect(merged.entry?.sources).toHaveLength(2)
  expect(merged.entry?.meaning).toBe('棕熊')
  expect(f.record.vocabulary.count(f.owner)).toBe(1)

  const otherOwner = JSON.stringify({ learnerId: 'other', termId: 'term' })
  f.record.vocabulary.command(otherOwner, { action: 'add', requestId: 'other-1', term: 'brown bear', source: f.source }, 210)
  expect(f.record.vocabulary.list(f.owner)).toHaveLength(1)
  expect(f.record.vocabulary.list(otherOwner)).toHaveLength(1)
})

it('enforces revision checks, permanent deletion and the 2000-entry learner cap', async () => {
  const f = await fixture()
  const added = f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'add-1', term: 'apple', source: f.source }, 100).entry!
  const updated = f.record.vocabulary.command(f.owner, { action: 'update', requestId: 'upd-1', id: added.id, revision: added.revision, meaning: '苹果', reading: 'æpl' }, 200).entry!
  expect(updated.revision).toBe(2)
  expect(updated.meaning).toBe('苹果')
  expect(updated.reading).toBe('æpl')

  expect(() => f.record.vocabulary.command(f.owner, { action: 'update', requestId: 'upd-stale', id: added.id, revision: 1, meaning: '冲突' }, 210)).toThrow()
  expect(() => f.record.vocabulary.command(f.owner, { action: 'remove', requestId: 'rm-stale', id: added.id, revision: 1 }, 220)).toThrow()

  const removed = f.record.vocabulary.command(f.owner, { action: 'remove', requestId: 'rm-1', id: added.id, revision: updated.revision }, 230)
  expect(removed.removed).toBe(added.id)
  expect(f.record.vocabulary.list(f.owner)).toHaveLength(0)

  const insert = f.record.db.prepare('INSERT INTO vocabulary_entries(owner,id,revision,normalized,body,updated_at) VALUES(?,?,?,?,?,?)')
  for (let index = 0; index < 2000; index++) {
    const id = `word-${index}`
    const term = `word${String.fromCharCode(97 + (index % 26))}${String.fromCharCode(97 + (Math.floor(index / 26) % 26))}${String.fromCharCode(97 + Math.floor(index / 676))}`
    const body = JSON.stringify({ id, revision: 1, term, normalized: term, reading: '', meaning: '', note: '', sources: [f.source], createdAt: 1, updatedAt: 1 })
    insert.run(f.owner, id, 1, term, body, 1)
  }
  expect(f.record.vocabulary.count(f.owner)).toBe(2000)
  expect(() => f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'over-cap', term: 'overflow', source: f.source }, 300)).toThrow(/2000/)
})

it('builds vocabulary tutoring material for 1–10 entries from one lesson and rejects cross-lesson or disabled sources', async () => {
  const f = await fixture()
  const a = f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'v1', term: 'elephant', meaning: '大象', reading: 'elɪfənt', source: f.source }, 100).entry!
  const b = f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'v2', term: 'giraffe', source: f.source }, 101).entry!
  const c = f.record.vocabulary.command(f.owner, { action: 'add', requestId: 'v3', term: 'tiger', source: { ...f.source, lessonId: 'unit-2' } }, 102).entry!

  const books: KnowledgeBook[] = [{
    book: { format: 1, id: 'en-book', title: 'English 3A', subject: 'english', expectedPages: 2, revision: 1 },
    indexState: 'current',
    pages: [{ id: 'page-1', position: 1, status: 'confirmed', hasContent: true, sha256: 'c'.repeat(64), contentSha256: f.source.contentSha256, contentPath: '.study/textbooks/en-book/pages/page-1/content.md', assets: [] }],
    index: {
      format: 1, bookId: 'en-book',
      pages: [{ id: 'page-1', position: 1, sha256: 'c'.repeat(64), contentSha256: f.source.contentSha256, contentPath: '.study/textbooks/en-book/pages/page-1/content.md' }],
      lessons: [
        { id: 'unit-1', unit: 'Unit 1', title: 'At the zoo', pageIds: ['page-1'], supplemental: false },
        { id: 'unit-2', unit: 'Unit 2', title: 'My family', pageIds: ['page-1'], supplemental: false },
      ],
      concepts: [],
      review: { model: 'jev', reviewedAt: 1, minimumScore: 0.9, threshold: 0.7, candidateSha256: f.source.indexSha256, requestDigests: [] },
    },
  }]
  const exec = { agent: {} as never, signal: new AbortController().signal }
  const attachments = { imageLimits: { maxImagesPerMessage: 8, maxImageDimension: 1600, maxImagePixels: 2_560_000, maxImageBytes: 5_000_000, maxMessageImageBytes: 20_000_000 } } as never

  const parts = await tutoringMaterial(exec, f.record, attachments, { kind: 'vocabulary', bookId: 'en-book', lessonId: 'unit-1', indexSha256: f.source.indexSha256, entryIds: [a.id, b.id] }, books)
  const text = parts[0] && parts[0].type === 'text' ? parts[0].text : ''
  expect(text).toContain('elephant [elɪfənt]：大象')
  expect(text).toContain('giraffe：释义待补充')
  expect(text).toContain('一次只问一个词')

  await expect(tutoringMaterial(exec, f.record, attachments, { kind: 'vocabulary', bookId: 'en-book', lessonId: 'unit-1', indexSha256: f.source.indexSha256, entryIds: [a.id, c.id] }, books)).rejects.toThrow(/不属于当前课文/)
  const disabled = structuredClone(books)
  disabled[0]!.book.enabled = false
  await expect(tutoringMaterial(exec, f.record, attachments, { kind: 'vocabulary', bookId: 'en-book', lessonId: 'unit-1', indexSha256: f.source.indexSha256, entryIds: [a.id] }, disabled)).rejects.toThrow(/停用/)
})
