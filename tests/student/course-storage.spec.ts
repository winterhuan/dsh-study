import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { lstat, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { CourseStore, courseResults } from '../../src/student/records/classroom.ts'
import { LessonAudioStore } from '../../src/student/knowledge/audio-store.ts'
import { canonical } from '../../src/student/learning/shared.ts'
import { audioFixture } from './audio-fixture.ts'

const digest = (value: string) => createHash('sha256').update(value).digest('hex')

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'study-course-storage-'))
  const workspace = join(root, 'workspace')
  await mkdir(workspace)
  const path = join(root, 'private', 'records.sqlite')
  const initial = new StudentRecordStore(path, workspace)
  initial.close()
  const db = new DatabaseSync(path)
  const courses = new CourseStore(db, workspace)
  const audio = new LessonAudioStore(db, workspace)
  onTestFinished(async () => { db.close(); await rm(root, { recursive: true, force: true }) })
  return { root, workspace, path, db, courses, audio }
}

function seedBook(db: DatabaseSync) {
  db.exec(`INSERT INTO textbooks(book_id,title,subject_id,created_at) VALUES('book','Book','english',1);
    INSERT INTO units(unit_id,book_id,title,position) VALUES(1,'book','Unit 1',1);
    INSERT INTO lessons(chapter_id,book_id,title,unit_id,position) VALUES('book:lesson-1','book','Lesson 1',1,1);
    INSERT INTO pages(page_id,book_id,position,created_at) VALUES('page-1','book',1,1),('page-2','book',2,1);
    INSERT INTO chapter_pages(book_id,chapter_id,page_id,position) VALUES('book','book:lesson-1','page-1',1),('book','book:lesson-1','page-2',2);`)
}

it('stores course admission, selected pages, audio, lesson state and job relationally and projects legacy strings', async () => {
  const f = await fixture()
  seedBook(f.db)
  const lessonRef = { id: 'lesson-1', title: 'Lesson 1', unit: 'Unit 1', pageIds: ['page-1', 'page-2'], supplemental: false }
  const recording = await f.audio.upload({ bookId: 'book', lessonId: 'lesson-1', indexSha256: 'a'.repeat(64), title: 'Reading', description: 'Listen', filename: 'read.wav', data: audioFixture().toString('base64') }, lessonRef, new AbortController().signal)
  const id = 'course-full'
  const lesson = {
    id, status: 'planned', createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z', title: 'Lesson 1', requirement: 'Read pages',
    approvedRequirementHash: 'c'.repeat(64), subject: 'english', audioTitles: [recording.title], objectiveId: 'obj-1', base: 'https://open.maic.chat',
    learnerId: 'learner', termId: 'term', blockId: id, learnerKey: 'user:1', jobId: 'job-1', pollUrl: 'https://open.maic.chat/poll', runId: 'run-1',
    commandId: 'cmd-1', retryable: true, classroomId: 'room-1', url: 'https://open.maic.chat/classroom/room-1', warning: 'warn', error: 'err',
    feedback: { bindingId: 'binding', learnerId: 'learner', termId: 'term', blockId: id, goalId: 'goal', familyId: 'family', scope: { id: 'scope', description: 'desc', modality: 'written', numberMax: 10, vocabulary: ['one', 'two'] } },
    checkpoint: { bindingId: 'binding', attempts: [{ attemptId: 'a1', seq: 2 }, { attemptId: 'a2', seq: -1 }] },
    summary: { fetchedAt: '2026-12-10T00:00:01.000Z', outline: 'outline', scenes: [{ title: 's1', summary: 'sum' }, { title: 's2' }] },
  }
  const admission = {
    id, requestId: 'req-1', hash: 'h'.repeat(64), sessionId: 'session', learnerId: 'learner', termId: 'term',
    selection: { bookId: 'book', indexSha256: 'a'.repeat(64), target: { lessonId: 'lesson-1' }, mode: 'course', requirement: 'Read pages', pageIds: ['page-2', 'page-1'], audioIds: [recording.id] },
    title: 'Lesson 1', subject: 'english', sourcePath: 'book', sourceHash: 's'.repeat(64), audio: [recording], lessonId: id, createdAt: 1000,
  }
  const source = '# Lesson 1\n\nThree dots.', images = [
    { filename: 'page-1.webp', data: Buffer.from('one').toString('base64') },
    { filename: 'page-2.webp', data: Buffer.from('two').toString('base64') },
  ]
  f.courses.admit(id, admission, source, lesson, images)
  const row = f.courses.interactive(id)!
  expect(JSON.parse(String(row.admission))).toEqual(admission)
  expect(JSON.parse(String(row.lesson))).toEqual(lesson)
  expect(row.source).toBe(source)
  expect(JSON.parse(String(row.images))).toEqual(images)
  expect(row.job).toBeNull()
  expect(row.results_seen).toBe(0)
  expect(row.result).toBeNull()
  expect(f.courses.job(id)).toBeUndefined()
  expect(f.courses.cards({ learnerId: 'learner', termId: 'term' })).toEqual([{ admission: row.admission, lesson: row.lesson }])

  const job = { learnerId: 'learner', termId: 'term', blockId: id, learnerKey: 'user:1', baseUrl: 'https://open.maic.chat', requirementHash: 'r'.repeat(64), status: 'generating', jobId: 'job-1', pollUrl: 'https://open.maic.chat/poll', retryable: false, pendingRetry: { commandId: 'cmd', elementId: 'el' } }
  expect(f.courses.job(id, job)).toEqual(job)
  expect(f.courses.interactive(id)!.job).toBe(JSON.stringify(job))
  expect(f.courses.job(id)).toEqual(job)

  const columns = f.db.prepare('PRAGMA table_info(interactive_courses)').all().map(item => String(item.name))
  for (const legacy of ['admission', 'source', 'lesson', 'job', 'images']) expect(columns).not.toContain(legacy)
  expect(f.db.prepare('SELECT lesson_id,page_id,image_file_id FROM course_pages WHERE course_id=? ORDER BY position').all(id).map(item => [item.lesson_id, item.page_id, !!item.image_file_id]))
    .toEqual([['book:lesson-1', 'page-1', true], ['book:lesson-1', 'page-2', true]])
  expect(f.db.prepare('SELECT page_id FROM course_selection_pages WHERE course_id=? ORDER BY position').all(id).map(item => item.page_id)).toEqual(['page-2', 'page-1'])
  expect(f.db.prepare('SELECT audio_id FROM course_audio WHERE course_id=?').all(id).map(item => item.audio_id)).toEqual([recording.id])
  expect(f.db.prepare('SELECT title FROM lesson_audio_titles WHERE course_id=?').all(id).map(item => item.title)).toEqual([recording.title])
  expect(readFileSync(join(f.workspace, '.study/courses', id, 'source.md'), 'utf8')).toBe(source)
  expect(readFileSync(join(f.workspace, '.study/courses', id, 'pages/0/page-1.webp')).toString()).toBe('one')
  const fileCount = Number(f.db.prepare('SELECT count(*) n FROM files').get()!.n)

  f.audio.remove('book', recording.id)
  expect(f.audio.list('book')).toEqual([])
  expect(JSON.parse(String(f.courses.interactive(id)!.admission)).audio).toEqual([recording])

  f.courses.save(id, 'lesson', { ...lesson, status: 'ready', classroomId: 'room-2', updatedAt: '2026-12-10T00:01:00.000Z' })
  const updated = f.courses.interactive(id)!
  expect(JSON.parse(String(updated.lesson))).toMatchObject({ status: 'ready', classroomId: 'room-2', updatedAt: '2026-12-10T00:01:00.000Z' })
  expect(updated.admission).toBe(row.admission)
  expect(updated.job).toBe(JSON.stringify(job))

  f.courses.clearImages(id)
  expect(f.courses.interactive(id)!.images).toBe('[]')
  expect(Number(f.db.prepare('SELECT count(*) n FROM files').get()!.n)).toBe(fileCount)
  expect(f.db.prepare('SELECT count(*) n FROM course_pages WHERE course_id=? AND image_file_id IS NOT NULL').get(id)!.n).toBe(0)

  const second = new DatabaseSync(f.path)
  onTestFinished(() => second.close())
  const reopened = new CourseStore(second, f.workspace)
  expect(reopened.interactive(id)!.lesson).toBe(f.courses.interactive(id)!.lesson)
  expect(reopened.interactive(id)!.admission).toBe(row.admission)
})

it('stores captures, options, keys and classroom results in normalized tables', async () => {
  const f = await fixture()
  const id = 'course-capture', stamp = '2026-12-10T00:00:00.000Z'
  const lesson = { id, status: 'planned', createdAt: stamp, updatedAt: stamp, title: 'Math', requirement: 'Add', base: 'https://open.maic.chat', learnerId: 'l1', termId: 't1', blockId: id }
  const admission = { id, requestId: id, hash: id, sessionId: 'session', learnerId: 'l1', termId: 't1', selection: { bookId: 'book', indexSha256: 'a'.repeat(64), mode: 'course', target: { lessonId: 'lesson' } }, title: id, subject: 'math', sourcePath: 'source', sourceHash: 'hash', lessonId: id, createdAt: 1 }
  f.courses.admit(id, admission, '', lesson)
  const capture = {
    binding: { bindingId: 'binding', learnerId: 'l1', termId: 't1', blockId: id, goalId: 'goal', familyId: 'family', scope: { id: 'scope', description: 'Add', modality: 'written' } },
    stageId: 'stage', base: 'https://open.maic.chat', learnerKey: 'user:1', heads: [{ attemptId: 'attempt-1', seq: 1 }],
    questions: [{ bindingId: 'binding', sceneId: 'scene', questionId: 'q1', snapshotHash: 'b'.repeat(64), revision: { kind: 'manifest', stageRev: 1, sceneRev: 2 },
      snapshot: { id: 'q1', type: 'single', question: '1+1?', options: [{ value: 'A', label: '2', hint: 'even' }, { value: 'B', label: '3' }], answer: ['A'], analysis: 'because', difficulty: 'easy' } }],
  }
  expect(f.courses.questionCapture('cap-1', capture)).toEqual(capture)
  expect(f.courses.questionCapture('cap-1')).toEqual(capture)
  expect(() => f.courses.questionCapture('cap-2', capture)).toThrow('Conflicting classroom capture')
  expect(f.db.prepare('SELECT count(*) n FROM question_options').get()!.n).toBe(2)
  expect(f.db.prepare('SELECT count(*) n FROM question_keys WHERE part_id IS NULL').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM classroom_captures').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM classroom_heads').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM classroom_items').get()!.n).toBe(1)
  expect(f.db.prepare('PRAGMA table_info(question_choices)').all()).toEqual([])
  expect(f.db.prepare('PRAGMA table_info(question_reference_parts)').all()).toEqual([])

  const answer = { id: 'r1', question: '1+1?\nA. 2\nB. 3', answer: ['A'], grade: null, feedback: 'ok', correct: true }
  f.courses.save(id, 'result', [answer])
  const saved = f.courses.interactive(id)!
  expect(saved.results_seen).toBe(1)
  expect(JSON.parse(String(saved.result))).toEqual([answer])
  expect(f.db.prepare('SELECT count(*) n FROM classroom_responses').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM answer_choices').get()!.n).toBe(1)
  expect(f.courses.evidence({ learnerId: 'l1', termId: 't1' })).toEqual([{ admission: String(saved.admission), answers: [answer] }])
  expect(() => f.courses.save(id, 'result', [{ ...answer, answer: ['B'] }])).toThrow('original classroom answer changed')
})

it('removes this upload hard link, files metadata and audio associations when an audio page insert fails', async () => {
  const f = await fixture()
  const lesson = { id: 'lesson-1', title: 'Lesson 1', unit: 'Unit 1', pageIds: ['page-1', 'page-2'], supplemental: false }
  const input = { bookId: 'book', lessonId: 'lesson-1', indexSha256: 'a'.repeat(64), title: 'Reading', description: 'Listen', filename: 'read.wav', data: audioFixture().toString('base64') }
  f.db.exec(`CREATE TRIGGER fail_audio_page BEFORE INSERT ON audio_pages BEGIN SELECT RAISE(ABORT, 'injected audio page failure'); END;`)
  await expect(f.audio.upload(input, lesson, new AbortController().signal)).rejects.toThrow('injected audio page failure')
  expect(f.audio.list('book')).toEqual([])
  expect(f.db.prepare('SELECT count(*) n FROM files').get()!.n).toBe(0)
  expect(f.db.prepare('SELECT count(*) n FROM textbook_audio').get()!.n).toBe(0)
  expect(f.db.prepare('SELECT count(*) n FROM audio_pages').get()!.n).toBe(0)
  const digest = createHash('sha256').update(audioFixture()).digest('hex')
  const path = join(f.workspace, `.study/textbooks/book/audio/${digest}.wav`)
  await expect(lstat(path)).rejects.toMatchObject({ code: 'ENOENT' })
  f.db.exec('DROP TRIGGER fail_audio_page')
  const saved = await f.audio.upload(input, lesson, new AbortController().signal)
  expect(saved.path).toBe(`.study/textbooks/book/audio/${digest}.wav`)
  expect((await readFile(path)).equals(audioFixture())).toBe(true)
})

it('keeps an existing audio hard link and its metadata when a later upload fails and removes only its own rows', async () => {
  const f = await fixture()
  const lesson = { id: 'lesson-1', title: 'Lesson 1', unit: 'Unit 1', pageIds: ['page-1', 'page-2'], supplemental: false }
  const input = { bookId: 'book', lessonId: 'lesson-1', indexSha256: 'a'.repeat(64), title: 'Reading', description: 'Listen', filename: 'read.wav', data: audioFixture().toString('base64') }
  const first = await f.audio.upload(input, lesson, new AbortController().signal)
  const digest = createHash('sha256').update(audioFixture()).digest('hex')
  const path = join(f.workspace, `.study/textbooks/book/audio/${digest}.wav`)
  await rm(path)
  f.db.exec('DELETE FROM audio_pages; DELETE FROM textbook_audio;')
  const files = Number(f.db.prepare('SELECT count(*) n FROM files').get()!.n)
  expect(files).toBe(1)
  await writeFile(path, audioFixture(), { flag: 'wx', mode: 0o600 })
  f.db.exec(`CREATE TRIGGER fail_audio_page BEFORE INSERT ON audio_pages BEGIN SELECT RAISE(ABORT, 'injected audio page failure'); END;`)
  await expect(f.audio.upload(input, lesson, new AbortController().signal)).rejects.toThrow('injected audio page failure')
  expect(f.audio.list('book')).toEqual([])
  expect(f.audio.bytes(first).equals(audioFixture())).toBe(true)
  expect(f.db.prepare('SELECT count(*) n FROM files').get()!.n).toBe(files)
})

async function legacyDb(columns: string, setup: (db: DatabaseSync) => void) {
  const root = await mkdtemp(join(tmpdir(), 'study-course-legacy-')), workspace = join(root, 'workspace')
  await mkdir(workspace)
  const db = new DatabaseSync(join(root, 'records.sqlite'))
  db.exec(`CREATE TABLE files(file_id TEXT PRIMARY KEY, relative_path TEXT NOT NULL UNIQUE, sha256 TEXT NOT NULL, byte_length INTEGER NOT NULL, media_type TEXT NOT NULL, created_at INTEGER NOT NULL) STRICT;
    CREATE TABLE units(unit_id INTEGER PRIMARY KEY, book_id TEXT NOT NULL, title TEXT NOT NULL, position INTEGER NOT NULL) STRICT;
    CREATE TABLE lessons(chapter_id TEXT PRIMARY KEY, book_id TEXT NOT NULL, title TEXT NOT NULL, unit_id INTEGER NOT NULL, position INTEGER NOT NULL, supplemental INTEGER NOT NULL DEFAULT 0, retired_at INTEGER) STRICT;
    CREATE TABLE chapter_pages(book_id TEXT NOT NULL, chapter_id TEXT NOT NULL, page_id TEXT NOT NULL, position INTEGER NOT NULL, PRIMARY KEY(chapter_id,page_id)) STRICT;
    CREATE TABLE questions(id TEXT PRIMARY KEY, owner TEXT NOT NULL, subject_id TEXT NOT NULL, type TEXT NOT NULL, stem TEXT NOT NULL, reference_answer TEXT, explanation TEXT, created_at INTEGER NOT NULL) STRICT;
    CREATE TABLE attempts(id TEXT PRIMARY KEY, owner TEXT NOT NULL, learner_id TEXT NOT NULL, term_id TEXT NOT NULL, source TEXT NOT NULL, started_at INTEGER NOT NULL, submitted_at INTEGER, status TEXT NOT NULL, source_session_id TEXT) STRICT;
    CREATE TABLE answers(id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL, question_id TEXT NOT NULL, slot TEXT NOT NULL, position INTEGER NOT NULL, response TEXT, judgment TEXT NOT NULL, score REAL, grading TEXT, answered_at INTEGER, feedback TEXT, confirmed INTEGER NOT NULL DEFAULT 0) STRICT;
    CREATE TABLE answer_choices(answer_id TEXT, position INTEGER, value TEXT NOT NULL, PRIMARY KEY(answer_id,position)) STRICT;
    CREATE TABLE textbook_audio(id TEXT PRIMARY KEY, book_id TEXT NOT NULL, body TEXT NOT NULL) STRICT;
    CREATE TABLE learning_transcripts(audio TEXT NOT NULL, revision INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(audio,revision)) STRICT;
    CREATE TABLE learning_receipts(id TEXT PRIMARY KEY, hash TEXT NOT NULL, result TEXT NOT NULL) STRICT;
    ${columns}`)
  setup(db)
  onTestFinished(async () => { db.close(); await rm(root, { recursive: true, force: true }) })
  return { root, workspace, db }
}

it('migrates the legacy single-table course layout, replays capture/results and converts audio/transcripts', async () => {
  const audioObject = { id: 'audio-1', bookId: 'book', lessonId: 'lesson-1', pageIds: ['page-1'], title: 'Listen', description: 'desc', filename: 'listen.wav', path: `.study/textbooks/book/audio/${'a'.repeat(64)}.wav`, sha256: 'a'.repeat(64), mediaType: 'audio/wav', byteLength: 10, duration: 1, createdAt: 50 }
  const transcript = { audioId: 'audio-1', sha256: 'a'.repeat(64), revision: 1, duration: 1, state: 'reviewed', segments: [{ id: 's1', start: 0, end: 0.5, text: 'Hello', note: 'n', words: [{ start: 0, end: 0.2, text: 'He' }, { start: 0.2, end: 0.5, text: 'llo' }] }], reviewedAt: 123 }
  const id = 'old-course', stamp = '2026-12-04T12:28:04.661Z'
  const admission = { id, requestId: 'req', hash: 'h'.repeat(64), sessionId: 'session', learnerId: 'l1', termId: 't1', selection: { bookId: 'book', indexSha256: 'b'.repeat(64), target: { lessonId: 'lesson-1' }, mode: 'course' }, title: 'Lesson 1', subject: 'english', sourcePath: 'book', sourceHash: 's'.repeat(64), audio: [audioObject], lessonId: id, createdAt: 2000 }
  const lesson = { id, status: 'ready', createdAt: stamp, updatedAt: '2026-12-04T12:38:26.125Z', title: 'Lesson 1', requirement: 'Read', approvedRequirementHash: 'd'.repeat(64), subject: 'english', audioTitles: ['Listen'], objectiveId: 'obj', base: 'https://open.maic.chat', learnerId: 'l1', termId: 't1', blockId: id, learnerKey: 'user:1', jobId: 'job-1', pollUrl: 'https://open.maic.chat/api/generate-classroom/job-1', runId: 'job-1', commandId: 'cmd', retryable: false, classroomId: 'room', url: 'https://open.maic.chat/classroom/room', warning: 'warn', error: 'err' }
  const job = { learnerId: 'l1', termId: 't1', blockId: id, learnerKey: 'user:1', baseUrl: 'https://open.maic.chat', requirementHash: 'r'.repeat(64), status: 'ready', jobId: 'job-1', pollUrl: 'https://open.maic.chat/api/generate-classroom/job-1', retryable: false, classroomId: 'room', url: 'https://open.maic.chat/classroom/room' }
  const capture = { binding: { bindingId: 'binding', learnerId: 'l1', termId: 't1', blockId: id, goalId: id, familyId: id, scope: { id: 'scope', description: 'desc', modality: 'written' } }, stageId: 'stage', base: 'https://open.maic.chat', learnerKey: 'user:1', heads: [{ attemptId: 'attempt-1', seq: 2 }], questions: [{ bindingId: 'binding', sceneId: 'scene', questionId: 'q1', snapshotHash: 'e'.repeat(64), revision: { kind: 'manifest', stageRev: 1, sceneRev: 2 }, snapshot: { id: 'q1', type: 'multiple', question: 'Pick', options: [{ value: 'A', label: 'One' }, { value: 'B', label: 'Two' }], answer: ['A', 'B'], analysis: 'both' } }] }
  const result = [{ id: 'response-1', question: 'Pick\nA. One\nB. Two', answer: ['A', 'B'], grade: 1, feedback: 'good', correct: true, at: 3000 }]
  const images = [{ filename: 'page-1.webp', data: Buffer.from('image-bytes').toString('base64') }]
  const command = { bookId: 'book', audioId: 'audio-1', sha256: 'a'.repeat(64), revision: 0, requestId: 'legacy', action: 'save' as const, segments: transcript.segments }
  const receiptId = digest(canonical(['transcript', 'audio-1', 'legacy']))
  const f = await legacyDb(`CREATE TABLE interactive_courses (id TEXT PRIMARY KEY, admission TEXT NOT NULL, source TEXT NOT NULL, lesson TEXT NOT NULL, job TEXT, result TEXT, capture_key TEXT UNIQUE, capture TEXT, images TEXT NOT NULL DEFAULT '[]') STRICT;`, db => {
    db.exec(`INSERT INTO units VALUES(1,'book','Unit 1',1); INSERT INTO lessons VALUES('book:lesson-1','book','Lesson 1',1,1,0,NULL); INSERT INTO chapter_pages VALUES('book','book:lesson-1','page-1',1);`)
    db.prepare('INSERT INTO textbook_audio VALUES(?,?,?)').run('audio-1', 'book', JSON.stringify(audioObject))
    db.prepare('INSERT INTO learning_transcripts VALUES(?,?,?)').run('audio-1', 1, JSON.stringify(transcript))
    db.prepare('INSERT INTO learning_receipts VALUES(?,?,?)').run(receiptId, digest(canonical(command)), JSON.stringify(transcript))
    db.prepare('INSERT INTO interactive_courses VALUES(?,?,?,?,?,?,?,?,?)').run(id, JSON.stringify(admission), '# Old source', JSON.stringify(lesson), JSON.stringify(job), JSON.stringify(result), 'cap', JSON.stringify(capture), JSON.stringify(images))
  })
  const courses = new CourseStore(f.db, f.workspace)
  const row = courses.interactive(id)!
  expect(row.admission).toBe(JSON.stringify(admission))
  expect(row.lesson).toBe(JSON.stringify(lesson))
  expect(row.job).toBe(JSON.stringify(job))
  expect(row.source).toBe('# Old source')
  expect(row.images).toBe(JSON.stringify(images))
  expect(JSON.parse(String(row.result))).toEqual(result)
  expect(courses.questionCapture('cap')).toEqual(capture)
  expect(f.db.prepare('SELECT page_id,image_file_id FROM course_pages WHERE course_id=?').all(id).map(item => [item.page_id, !!item.image_file_id])).toEqual([['page-1', true]])
  expect(f.db.prepare('SELECT audio_id FROM course_audio WHERE course_id=?').all(id).map(item => item.audio_id)).toEqual(['audio-1'])
  expect(f.db.prepare('SELECT count(*) n FROM question_options').get()!.n).toBe(2)
  expect(f.db.prepare('SELECT count(*) n FROM question_keys WHERE part_id IS NULL').get()!.n).toBe(2)
  expect(readFileSync(join(f.workspace, '.study/courses', id, 'source.md'), 'utf8')).toBe('# Old source')
  expect(readFileSync(join(f.workspace, '.study/courses', id, 'pages/0/page-1.webp')).toString()).toBe('image-bytes')

  const audio = new LessonAudioStore(f.db, f.workspace)
  expect(audio.list('book')).toEqual([audioObject])
  expect(audio.transcript('audio-1', 'a'.repeat(64))).toEqual(transcript)
  expect(audio.transcriptReceipt(command)).toEqual(transcript)
  expect(f.db.prepare('SELECT result FROM learning_receipts WHERE id=?').get(receiptId)!.result).toBe(JSON.stringify({ audioId: 'audio-1', revision: 1 }))
  expect(f.db.prepare('SELECT count(*) n FROM transcript_segments').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM transcript_words').get()!.n).toBe(2)
  expect(f.db.prepare('SELECT count(*) n FROM interactive_courses').get()!.n).toBe(1)
  expect(f.db.prepare('PRAGMA table_info(interactive_courses)').all().map(item => String(item.name))).not.toContain('admission')

  const second = new DatabaseSync(join(f.root, 'records.sqlite'))
  onTestFinished(() => second.close())
  const reopened = new CourseStore(second, f.workspace)
  expect(reopened.interactive(id)!.admission).toBe(JSON.stringify(admission))
  expect(reopened.interactive(id)!.lesson).toBe(JSON.stringify(lesson))
  expect(second.prepare('SELECT count(*) n FROM interactive_courses').get()!.n).toBe(1)
  expect(second.prepare('SELECT count(*) n FROM classroom_items').get()!.n).toBe(1)
  expect(second.prepare('SELECT count(*) n FROM question_options').get()!.n).toBe(2)
})

it('migrates the v5 course layout with normalized classroom child tables', async () => {
  const id = 'v5-course', stamp = '2026-12-10T00:00:00.000Z'
  const admission = { id, requestId: id, hash: id, sessionId: 'session', learnerId: 'l1', termId: 't1', selection: { bookId: 'book', indexSha256: 'a'.repeat(64), target: { lessonId: 'lesson-1' }, mode: 'course' }, title: 'Lesson', subject: 'math', sourcePath: 'book', sourceHash: 's'.repeat(64), lessonId: id, createdAt: 10 }
  const lesson = { id, status: 'ready', createdAt: stamp, updatedAt: stamp, title: 'Lesson', requirement: 'Add', base: 'https://open.maic.chat', learnerId: 'l1', termId: 't1', blockId: id, learnerKey: 'user:1', classroomId: 'room' }
  const job = { learnerId: 'l1', termId: 't1', blockId: id, learnerKey: 'user:1', baseUrl: 'https://open.maic.chat', requirementHash: 'r'.repeat(64), status: 'ready', jobId: 'job-1', pollUrl: 'https://open.maic.chat/poll', classroomId: 'room', url: 'https://open.maic.chat/classroom/room' }
  const binding = { bindingId: 'binding', learnerId: 'l1', termId: 't1', blockId: id, goalId: 'goal', familyId: 'family', scope: { id: 'scope', description: 'Add', modality: 'written' } }
  const f = await legacyDb(`CREATE TABLE interactive_courses(id TEXT PRIMARY KEY, admission TEXT NOT NULL, source TEXT NOT NULL, lesson TEXT NOT NULL, job TEXT, images TEXT NOT NULL DEFAULT '[]', results_seen INTEGER NOT NULL DEFAULT 0) STRICT;
    CREATE TABLE classroom_captures(course_id TEXT PRIMARY KEY REFERENCES interactive_courses, capture_key TEXT NOT NULL UNIQUE, binding TEXT NOT NULL, stage_id TEXT NOT NULL, base TEXT NOT NULL, learner_key TEXT NOT NULL) STRICT;
    CREATE TABLE classroom_heads(course_id TEXT REFERENCES classroom_captures, position INTEGER, attempt TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY(course_id,position)) STRICT;
    CREATE TABLE classroom_items(question_id TEXT PRIMARY KEY REFERENCES questions, course_id TEXT NOT NULL REFERENCES classroom_captures, position INTEGER NOT NULL, scene TEXT NOT NULL, slot TEXT NOT NULL, snapshot_hash TEXT NOT NULL, stage_revision INTEGER, scene_revision INTEGER, points REAL, comment_prompt TEXT, has_answer INTEGER, has_options INTEGER NOT NULL, multiple_keys INTEGER NOT NULL, extensions TEXT, UNIQUE(course_id,position), UNIQUE(course_id,scene,slot)) STRICT;
    CREATE TABLE question_choices(question_id TEXT REFERENCES questions, position INTEGER, value TEXT NOT NULL, label TEXT NOT NULL, extensions TEXT, PRIMARY KEY(question_id,position)) STRICT;
    CREATE TABLE question_reference_parts(question_id TEXT REFERENCES questions, position INTEGER, value TEXT NOT NULL, PRIMARY KEY(question_id,position)) STRICT;
    CREATE TABLE classroom_responses(answer_id TEXT PRIMARY KEY REFERENCES answers, course_id TEXT NOT NULL REFERENCES interactive_courses, response_id TEXT NOT NULL, position INTEGER NOT NULL, multiple INTEGER NOT NULL, supplied_grade INTEGER NOT NULL, source_attempt TEXT, submission TEXT, UNIQUE(course_id,response_id), UNIQUE(course_id,position)) STRICT;`, db => {
    db.exec(`INSERT INTO units VALUES(1,'book','Unit 1',1); INSERT INTO lessons VALUES('book:lesson-1','book','Lesson 1',1,1,0,NULL); INSERT INTO chapter_pages VALUES('book','book:lesson-1','page-1',1);`)
    db.exec(`INSERT INTO questions VALUES('q1','{"learnerId":"l1","termId":"t1"}','math','single','Q',NULL,NULL,1);
      INSERT INTO attempts VALUES('att1','{"learnerId":"l1","termId":"t1"}','l1','t1','course',1,1,'submitted','session');
      INSERT INTO answers VALUES('ans1','att1','q1','r1',0,NULL,'correct',1,'classroom',NULL,'ok',1);
      INSERT INTO answer_choices VALUES('ans1',0,'A');`)
    db.prepare('INSERT INTO interactive_courses VALUES(?,?,?,?,?,?,?)').run(id, JSON.stringify(admission), 'source', JSON.stringify(lesson), JSON.stringify(job), '[]', 1)
    db.prepare('INSERT INTO classroom_captures VALUES(?,?,?,?,?,?)').run(id, 'cap', JSON.stringify(binding), 'stage', 'https://open.maic.chat', 'user:1')
    db.prepare('INSERT INTO classroom_heads VALUES(?,?,?,?)').run(id, 0, 'attempt-1', 1)
    db.prepare('INSERT INTO classroom_items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('q1', id, 0, 'scene', 'slot', 'f'.repeat(64), 1, 2, 1, null, 1, 1, 0, null)
    db.prepare('INSERT INTO question_choices VALUES(?,?,?,?,?)').run('q1', 0, 'A', 'One', null)
    db.prepare('INSERT INTO question_choices VALUES(?,?,?,?,?)').run('q1', 1, 'B', 'Two', null)
    db.prepare('INSERT INTO question_reference_parts VALUES(?,?,?)').run('q1', 0, 'A')
    db.prepare('INSERT INTO classroom_responses VALUES(?,?,?,?,?,?,?,?)').run('ans1', id, 'r1', 0, 1, 1, 'attempt-1', 'sub')
  })
  const courses = new CourseStore(f.db, f.workspace)
  const row = courses.interactive(id)!
  expect(row.admission).toBe(JSON.stringify(admission))
  expect(row.lesson).toBe(JSON.stringify(lesson))
  expect(row.job).toBe(JSON.stringify(job))
  expect(row.source).toBe('source')
  expect(JSON.parse(String(row.result))).toEqual([{ id: 'r1', question: 'Q\nA. One\nB. Two', answer: ['A'], grade: 1, feedback: 'ok', correct: true }])
  expect(f.db.prepare('SELECT count(*) n FROM question_options').get()!.n).toBe(2)
  expect(f.db.prepare('SELECT count(*) n FROM question_keys WHERE part_id IS NULL').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM classroom_captures').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM classroom_heads').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM classroom_items').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM classroom_responses').get()!.n).toBe(1)
  expect(f.db.prepare('SELECT count(*) n FROM answer_choices').get()!.n).toBe(1)
  expect(f.db.prepare('PRAGMA table_info(question_choices)').all()).toEqual([])
  expect(f.db.prepare('PRAGMA table_info(interactive_courses)').all().map(item => String(item.name))).toContain('course_id')
  expect(courseResults(f.db, id)).toHaveLength(1)
})
