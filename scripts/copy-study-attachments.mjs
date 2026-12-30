// Copy only attachments referenced by the selected record store. No workspace discovery or writes to the source.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmodSync, constants, copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const [file, workspace, destination] = process.argv.slice(2)
assert(file && workspace && destination, 'Usage: node scripts/copy-study-attachments.mjs DATABASE WORKSPACE NEW_DIRECTORY')
const from = realpathSync(workspace)
const to = resolve(destination)
const db = new DatabaseSync(file, { readOnly: true })
const entries = new Map()
function include(kind, path, sha256, length) {
  assert(path.startsWith('.study/') && !/[\\:\0]/u.test(path) && path.split('/').every(part => part && part !== '.' && part !== '..'), 'Invalid attachment path')
  assert(/^[a-f0-9]{64}$/u.test(sha256), 'Invalid attachment digest')
  const existing = entries.get(path)
  if (existing) {
    assert.equal(existing.sha256, sha256)
    if (length != null) assert.equal(existing.length, length)
    return
  }
  entries.set(path, { kind, path, sha256, length })
}
try {
  db.exec('BEGIN')
  for (const row of db.prepare('SELECT * FROM files').iterate()) include(row.media_type, row.relative_path, row.sha256, row.byte_length)
  for (const row of db.prepare('SELECT * FROM textbook_page_originals').iterate()) include('original', row.relative_path, row.sha256)
  for (const row of db.prepare('SELECT body FROM textbook_audio').iterate()) {
    const audio = JSON.parse(row.body)
    include('audio', audio.path, audio.sha256, audio.byteLength)
  }
  for (const row of db.prepare('SELECT * FROM workbook_photos').iterate()) include('workbook', '.study/workbook-sources/' + row.id + '/original', row.sha256)
  for (const row of db.prepare('SELECT * FROM mistake_photos').iterate()) include('mistake', '.study/mistake-sources/' + row.batch + '/pages/' + row.id + '/original', row.sha256)
  for (const row of db.prepare('SELECT * FROM paper_photos').iterate()) include('paper', row.relative_path, row.sha256)
  db.exec('COMMIT')
} finally { db.close() }

// Require a new directory so a failed run cannot overwrite or mix with another copy.
mkdirSync(to, { mode: 0o700 })
const summary = { files: 0, bytes: 0, kinds: {} }
for (const entry of entries.values()) {
  const src = join(from, entry.path), dst = join(to, entry.path)
  assert.equal(realpathSync(src), src, 'Attachment path contains a symlink')
  assert(lstatSync(src).isFile(), 'Expected a regular attachment')
  mkdirSync(dirname(dst), { recursive: true, mode: 0o700 })
  copyFileSync(src, dst, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE)
  chmodSync(dst, 0o600)
  const bytes = readFileSync(dst)
  if (entry.length != null) assert.equal(bytes.length, entry.length, 'Attachment size changed')
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, 'Attachment content changed')
  entry.length = bytes.length
  summary.files++
  summary.bytes += bytes.length
  summary.kinds[entry.kind] = (summary.kinds[entry.kind] ?? 0) + 1
}
writeFileSync(join(to, 'attachments.json'), JSON.stringify([...entries.values()], null, 2) + '\n', { flag: 'wx', mode: 0o600 })
console.log(JSON.stringify(summary, null, 2))
