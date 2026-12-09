import { mkdtemp, mkdir, rm, writeFile, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { audioBelongsToLesson, audioUploadSchema } from '../../src/student/knowledge/audio-schema.ts'
import { audioFixture } from './audio-fixture.ts'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'student-audio-')), workspace = join(root, 'workspace')
  await mkdir(workspace)
  const path = join(root, 'private', 'records.sqlite')
  let store = new StudentRecordStore(path, workspace)
  onTestFinished(async () => { store.close(); await rm(root, { recursive: true, force: true }) })
  store.commit([{ path: '.study/textbooks/book/book.json', expected: null, body: JSON.stringify({ format: 1, id: 'book', title: 'English', subject: 'english', expectedPages: 1, revision: 1 }) }])
  const lesson = { id: 'unit-8', title: 'Fruit', unit: 'Unit 8', pageIds: ['page-1'], supplemental: false }
  const input = audioUploadSchema.parse({ bookId: 'book', lessonId: lesson.id, indexSha256: 'a'.repeat(64), title: 'Fruit reading', description: 'Teacher demonstration', filename: 'reading.wav', data: audioFixture().toString('base64') })
  const signal = new AbortController().signal
  return { workspace, input, lesson, signal, get store() { return store }, reopen() { store.close(); store = new StudentRecordStore(path, workspace) } }
}

it('retains a playable source across reloads and deduplicates the same original per lesson', async () => {
  const f = await fixture()
  const audio = await f.store.audio.upload(f.input, f.lesson, f.signal)
  expect(audio).toMatchObject({ duration: 1, byteLength: 16044, mediaType: 'audio/wav', lessonId: 'unit-8' })
  expect(await f.store.audio.upload(f.input, f.lesson, f.signal)).toEqual(audio)
  f.reopen()
  expect(f.store.audio.list('book')).toEqual([audio])
  expect(f.store.audio.bytes(audio)).toEqual(audioFixture())
  expect(audioBelongsToLesson(audio, f.lesson)).toBe(true)
  expect(audioBelongsToLesson(audio, { ...f.lesson, id: 'unit-7' })).toBe(false)
  expect(audioBelongsToLesson(audio, { ...f.lesson, pageIds: ['different-page'] })).toBe(false)
  f.store.verifyIntegrity()
})

it('removes only the association and rejects a replaced original used by a saved course', async () => {
  const f = await fixture(), audio = await f.store.audio.upload(f.input, f.lesson, f.signal)
  f.store.audio.remove('book', audio.id)
  expect(f.store.audio.list('book')).toEqual([])
  f.reopen()
  expect(f.store.audio.bytes(audio)).toEqual(audioFixture())
  await writeFile(join(f.workspace, audio.path), Buffer.alloc(audio.byteLength))
  expect(() => f.store.audio.bytes(audio)).toThrow('音频原文件已改变')
})

it('retains reviewed sentence timestamps across reloads and binds retries to the same recording', async () => {
  const f = await fixture(), audio = await f.store.audio.upload(f.input, f.lesson, f.signal)
  const binding = { bookId: audio.bookId, audioId: audio.id, sha256: audio.sha256 }
  const edit = { ...binding, action: 'save' as const, revision: 0, requestId: 'draft', segments: [{ id: 'sentence-1', start: 0, end: 1, text: 'Hello.' }] }
  expect(() => f.store.audio.saveTranscript({ ...edit, segments: [{ ...edit.segments[0]!, end: 2 }] }, 1)).toThrow()
  const draft = f.store.audio.saveTranscript(edit, 1)
  expect(f.store.audio.saveTranscript(edit, 1)).toEqual(draft)
  const reviewed = f.store.audio.saveTranscript({ ...binding, action: 'review', revision: draft.revision, requestId: 'review' }, 1)
  f.reopen()
  expect(f.store.audio.transcript(audio.id, audio.sha256)).toEqual(reviewed)
  expect(f.store.audio.transcript(audio.id, 'b'.repeat(64))?.state).toBe('stale')
})

it('rejects invalid containers and cancellation without registering an audio source', async () => {
  const f = await fixture()
  await expect(f.store.audio.upload({ ...f.input, data: Buffer.from('not audio').toString('base64') }, f.lesson, f.signal)).rejects.toThrow()
  await expect(f.store.audio.upload({ ...f.input, filename: 'image.png' }, f.lesson, f.signal)).rejects.toThrow('M4A')
  await expect(f.store.audio.upload(f.input, f.lesson, AbortSignal.abort())).rejects.toThrow()
  expect(f.store.audio.list('book')).toEqual([])
  expect(audioUploadSchema.safeParse({ ...f.input, filename: '../outside.wav' }).success).toBe(false)
})

it.skipIf(process.platform === 'win32')('rejects a symbolic audio directory before writing outside the workspace', async () => {
  const f = await fixture(), outside = join(f.workspace, 'outside')
  await mkdir(outside)
  await mkdir(join(f.workspace, '.study/textbooks/book'), { recursive: true })
  await symlink(outside, join(f.workspace, '.study/textbooks/book/audio'))
  await expect(f.store.audio.upload(f.input, f.lesson, f.signal)).rejects.toThrow('音频目录')
  expect(f.store.audio.list('book')).toEqual([])
})

it('publishes generated timing as a draft and rejects generation overwriting an edited revision', async () => {
  const f = await fixture(), audio = await f.store.audio.upload(f.input, f.lesson, f.signal)
  const generate = { bookId: audio.bookId, audioId: audio.id, sha256: audio.sha256, revision: 0, requestId: 'generate', action: 'generate' as const }
  const segments = [{ id: 'one', start: 0, end: 1, text: 'Hello.', note: 'Review this.' }]
  const first = f.store.audio.saveTranscript(generate, audio.duration, segments)
  expect(first).toMatchObject({ state: 'draft', reviewedAt: null, revision: 1, segments })
  f.reopen()
  expect(f.store.audio.transcriptReceipt(generate)).toEqual(first)
  const manual = f.store.audio.saveTranscript({ ...generate, action: 'save', revision: 1, requestId: 'manual', segments: [{ ...segments[0]!, text: 'Corrected.' }] }, audio.duration)
  expect(() => f.store.audio.saveTranscript({ ...generate, requestId: 'late', revision: 1 }, audio.duration, segments)).toThrow('转写已更新')
  expect(f.store.audio.transcript(audio.id, audio.sha256)).toEqual(manual)
  expect(() => f.store.audio.transcriptReceipt({ ...generate, revision: 1 })).toThrow()
})
