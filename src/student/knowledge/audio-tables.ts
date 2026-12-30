/** Relational audio and transcript storage with idempotent migration from JSON bodies. */
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { migrateTables } from '../shared-io.ts'
import { lessonAudioSchema, type LessonAudio } from './audio-schema.ts'
import { transcriptSchema, type AudioTranscript } from './transcript.ts'

type Row = Record<string, SQLOutputValue>
const hash = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')

/** Stable file identity follows the existing protected-file convention. */
export const fileKey = (path: string) => hash(path)

export const audioTables = `
CREATE TABLE IF NOT EXISTS textbook_audio(
  audio_id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  file_id TEXT NOT NULL REFERENCES files(file_id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  filename TEXT NOT NULL,
  duration_seconds REAL NOT NULL,
  created_at INTEGER NOT NULL,
  retired_at INTEGER,
  book_id TEXT GENERATED ALWAYS AS (substr(lesson_id, 1, instr(lesson_id, ':') - 1)) VIRTUAL
) STRICT;
CREATE INDEX IF NOT EXISTS textbook_audio_book ON textbook_audio(book_id);
CREATE TABLE IF NOT EXISTS audio_pages(
  audio_id TEXT NOT NULL REFERENCES textbook_audio(audio_id),
  position INTEGER NOT NULL,
  page_id TEXT NOT NULL,
  PRIMARY KEY(audio_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS learning_transcripts(
  audio_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision > 0),
  source_sha256 TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('draft', 'reviewed', 'stale')),
  reviewed_at INTEGER,
  duration_seconds REAL NOT NULL,
  PRIMARY KEY(audio_id, revision)
) STRICT;
CREATE TABLE IF NOT EXISTS transcript_segments(
  audio_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  segment_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  start_seconds REAL NOT NULL,
  end_seconds REAL NOT NULL,
  text TEXT NOT NULL,
  note TEXT,
  words_declared INTEGER NOT NULL DEFAULT 0 CHECK(words_declared IN (0, 1)),
  PRIMARY KEY(audio_id, revision, segment_id),
  UNIQUE(audio_id, revision, position),
  FOREIGN KEY(audio_id, revision) REFERENCES learning_transcripts(audio_id, revision) ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS transcript_words(
  audio_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  segment_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  start_seconds REAL NOT NULL,
  end_seconds REAL NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY(audio_id, revision, segment_id, position),
  FOREIGN KEY(audio_id, revision, segment_id) REFERENCES transcript_segments(audio_id, revision, segment_id) ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS learning_receipts(
  id TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  result TEXT NOT NULL
) STRICT;`

/** Shared projection used by library listings and course audio references. */
export const audioColumns = `a.audio_id,a.lesson_id,a.title,a.description,a.filename,a.duration_seconds,a.created_at,
  f.relative_path,f.sha256,f.byte_length,f.media_type`

export function lessonAudioFromRow(db: DatabaseSync, row: Row): LessonAudio {
  const lesson = String(row.lesson_id), split = lesson.indexOf(':')
  const bookId = split > 0 ? lesson.slice(0, split) : lesson
  const lessonId = split > 0 ? lesson.slice(split + 1) : ''
  const pageIds = db.prepare('SELECT page_id FROM audio_pages WHERE audio_id=? ORDER BY position').all(String(row.audio_id)).map(item => String(item.page_id))
  return lessonAudioSchema.parse({
    id: String(row.audio_id), bookId, lessonId, pageIds,
    title: String(row.title), description: String(row.description), filename: String(row.filename),
    path: String(row.relative_path), sha256: String(row.sha256), mediaType: String(row.media_type),
    byteLength: Number(row.byte_length), duration: Number(row.duration_seconds), createdAt: Number(row.created_at),
  })
}

export function lessonAudioById(db: DatabaseSync, audioId: string): LessonAudio | undefined {
  const row = db.prepare(`SELECT ${audioColumns} FROM textbook_audio a JOIN files f ON f.file_id=a.file_id WHERE a.audio_id=?`).get(audioId)
  return row ? lessonAudioFromRow(db, row) : undefined
}

/** Register a retained file row from metadata alone, used when migrating originals without workspace access. */
export function registerFileMetadata(db: DatabaseSync, file: { path: string; sha256: string; byteLength: number; mediaType: string; createdAt: number }): string {
  const id = fileKey(file.path)
  db.prepare('INSERT OR IGNORE INTO files(file_id,relative_path,sha256,byte_length,media_type,created_at) VALUES(?,?,?,?,?,?)')
    .run(id, file.path, file.sha256, file.byteLength, file.mediaType, file.createdAt)
  return id
}

export function saveTranscriptRows(db: DatabaseSync, value: AudioTranscript): void {
  db.prepare('INSERT INTO learning_transcripts(audio_id,revision,source_sha256,state,reviewed_at,duration_seconds) VALUES(?,?,?,?,?,?)')
    .run(value.audioId, value.revision, value.sha256, value.state, value.reviewedAt, value.duration)
  const segment = db.prepare(`INSERT INTO transcript_segments(audio_id,revision,segment_id,position,start_seconds,end_seconds,text,note,words_declared)
    VALUES(?,?,?,?,?,?,?,?,?)`)
  const word = db.prepare('INSERT INTO transcript_words(audio_id,revision,segment_id,position,start_seconds,end_seconds,text) VALUES(?,?,?,?,?,?,?)')
  value.segments.forEach((item, index) => {
    segment.run(value.audioId, value.revision, item.id, index, item.start, item.end, item.text, item.note ?? null, item.words === undefined ? 0 : 1)
    item.words?.forEach((entry, position) => word.run(value.audioId, value.revision, item.id, position, entry.start, entry.end, entry.text))
  })
}

export function readTranscriptRows(db: DatabaseSync, audioId: string, revision: number): AudioTranscript | undefined {
  const row = db.prepare('SELECT * FROM learning_transcripts WHERE audio_id=? AND revision=?').get(audioId, revision)
  if (!row) return undefined
  const words = db.prepare('SELECT start_seconds,end_seconds,text FROM transcript_words WHERE audio_id=? AND revision=? AND segment_id=? ORDER BY position')
  const segments = db.prepare('SELECT * FROM transcript_segments WHERE audio_id=? AND revision=? ORDER BY position').all(audioId, revision).map(item => {
    const list = words.all(audioId, revision, String(item.segment_id))
    return {
      id: String(item.segment_id), start: Number(item.start_seconds), end: Number(item.end_seconds), text: String(item.text),
      ...(item.note !== null && { note: String(item.note) }),
      ...(Number(item.words_declared) || list.length ? { words: list.map(entry => ({ start: Number(entry.start_seconds), end: Number(entry.end_seconds), text: String(entry.text) })) } : {}),
    }
  })
  return transcriptSchema.parse({
    audioId: String(row.audio_id), sha256: String(row.source_sha256), revision: Number(row.revision),
    duration: Number(row.duration_seconds), state: String(row.state), segments,
    reviewedAt: row.reviewed_at === null ? null : Number(row.reviewed_at),
  })
}

export function latestTranscriptRevision(db: DatabaseSync, audioId: string): number | undefined {
  const row = db.prepare('SELECT revision FROM learning_transcripts WHERE audio_id=? ORDER BY revision DESC LIMIT 1').get(audioId)
  return row ? Number(row.revision) : undefined
}

function insertLegacyAudio(db: DatabaseSync, row: Row): void {
  const value = lessonAudioSchema.parse(JSON.parse(String(row.body)))
  const fileId = registerFileMetadata(db, { path: value.path, sha256: value.sha256, byteLength: value.byteLength, mediaType: value.mediaType, createdAt: value.createdAt })
  db.prepare('INSERT INTO textbook_audio(audio_id,lesson_id,file_id,title,description,filename,duration_seconds,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(value.id, `${value.bookId}:${value.lessonId}`, fileId, value.title, value.description, value.filename, value.duration, value.createdAt)
  value.pageIds.forEach((pageId, index) => db.prepare('INSERT INTO audio_pages VALUES(?,?,?)').run(value.id, index, pageId))
}

/** Convert legacy full-transcript receipts into immutable revision references when the revision survived migration. */
function convertReceipts(db: DatabaseSync): void {
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='learning_receipts'").get()) return
  for (const row of db.prepare('SELECT id,result FROM learning_receipts').all()) {
    let parsed: unknown
    try { parsed = JSON.parse(String(row.result)) } catch { continue }
    if (!parsed || typeof parsed !== 'object' || !('segments' in parsed)) continue
    const audioId = (parsed as { audioId?: unknown }).audioId, revision = (parsed as { revision?: unknown }).revision
    if (typeof audioId !== 'string' || typeof revision !== 'number' || !Number.isInteger(revision)) continue
    if (!db.prepare('SELECT 1 FROM learning_transcripts WHERE audio_id=? AND revision=?').get(audioId, revision)) continue
    db.prepare('UPDATE learning_receipts SET result=? WHERE id=?').run(JSON.stringify({ audioId, revision }), String(row.id))
  }
}

/** Create the relational audio tables and migrate legacy JSON bodies in place. */
export function ensureAudioTables(db: DatabaseSync): void {
  migrateTables(db, () => {
    const columns = (table: string) => db.prepare(`PRAGMA table_info(${table})`).all().map(row => String(row.name))
    const audio = columns('textbook_audio'), transcripts = columns('learning_transcripts')
    const legacyAudio = audio.length > 0 && !audio.includes('audio_id')
    const legacyTranscripts = transcripts.length > 0 && !transcripts.includes('audio_id')
    if (!legacyAudio && !legacyTranscripts) { db.exec(audioTables); convertReceipts(db); return }
    const oldAudio = legacyAudio ? db.prepare('SELECT * FROM textbook_audio ORDER BY rowid').all() : []
    const oldTranscripts = legacyTranscripts ? db.prepare('SELECT * FROM learning_transcripts ORDER BY rowid').all() : []
    if (legacyAudio) db.exec('DROP TABLE IF EXISTS audio_pages; DROP TABLE IF EXISTS textbook_audio;')
    if (legacyTranscripts) db.exec('DROP TABLE IF EXISTS transcript_words; DROP TABLE IF EXISTS transcript_segments; DROP TABLE IF EXISTS learning_transcripts;')
    db.exec(audioTables)
    for (const row of oldAudio) insertLegacyAudio(db, row)
    for (const row of oldTranscripts) saveTranscriptRows(db, transcriptSchema.parse(JSON.parse(String(row.body))))
    convertReceipts(db)
  })
}
