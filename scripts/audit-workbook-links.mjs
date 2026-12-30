// Upgrade only a SQLite backup. A verified database is published to a new path on explicit request.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, linkSync, mkdirSync, renameSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { DatabaseSync, backup } from 'node:sqlite'
import { parseArgs } from 'node:util'
import { StudentRecordStore } from '../lib/types/student/records/store.js'
import { baseline, compare, count, equal, exists, references, rows, version } from './migration-baseline.mjs'
import { inspectMigration, exerciseCopy } from './migration-checks.mjs'

const {positionals:[input,prior],values:{output,strict}} = parseArgs({allowPositionals:true,options:{output:{type:'string'},strict:{type:'boolean'}}})
assert(input,'node scripts/audit-workbook-links.mjs DATABASE [BEFORE_PUBLISH_DATABASE] [--strict] [--output NEW_FILE]')
if (output) assert(!existsSync(output),'Choose an unused destination')
const dir = mkdtempSync(join(output ? dirname(resolve(output)) : tmpdir(),'.study-upgrade-'))
chmodSync(dir,0o700)
const file = join(dir,'records.sqlite'), disposable = join(dir,'test.sqlite')
const digest = db => {
  const h = createHash('sha256')
  h.update(String(version(db)))
  for (const {name,sql} of rows(db,"SELECT name,sql FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")) {
    h.update(sql)
    for (const row of db.prepare('SELECT * FROM "'+name.replaceAll('"','""')+'"').iterate()) h.update(JSON.stringify(row))
  }
  return h.digest('hex')
}

// A failure after all of the legacy tables have been read must roll back every module.
function rollbackProbe(db,refs) {
  const material = exists(db,'practice_attempts') && db.prepare('SELECT id,body FROM practice_attempts LIMIT 1').get()
  const broken = material ? {table:'practice_attempts',key:'id',row:material} : rows(db,'PRAGMA table_info(mistake_current)').some(r=>r.name==='body')
    ? {table:'mistake_current',key:'key',row:db.prepare('SELECT key,body FROM mistake_current WHERE body IS NOT NULL LIMIT 1').get()} : undefined
  if (!broken?.row) return false
  const {table,key,row} = broken, set=db.prepare(`UPDATE ${table} SET body=? WHERE ${key}=?`)
  set.run('{}',row[key])
  const priorState = digest(db)
  assert.throws(()=>new StudentRecordStore(file,dir,refs),e=>e.name==='ZodError')
  assert.equal(digest(db),priorState,'Failed upgrade changed the input data')
  set.run(row.body,row[key])
  return true
}

async function run() {
  const source = new DatabaseSync(input,{readOnly:true})
  try { await backup(source,file) } finally { source.close() }
  chmodSync(file,0o600)
  const refs = references(prior)
  let db = new DatabaseSync(file)
  const before = baseline(db), rollback = rollbackProbe(db,refs)
  db.close()
  const store = new StudentRecordStore(file,dir,refs)
  db = new DatabaseSync(file,{readOnly:true})
  let summary, hash
  try {
    const snapshot = compare(before,store,db)
    summary = inspectMigration(db,store,snapshot,before)
    hash = digest(db)
  } finally { db.close(); store.close() }
  const again = new StudentRecordStore(file,dir,refs)
  db = new DatabaseSync(file,{readOnly:true})
  try {
    assert.equal(digest(db),hash,'Second upgrade changed the stored data')
    again.verifyIntegrity()
    await backup(db,disposable)
  } finally { db.close(); again.close() }
  const probes = await exerciseCopy(disposable,dir)
  if (strict) {
    assert(rollback,'Missing rollback probe')
    equal([summary.unmatched,summary.mismatchedSlots,probes.refreshedScans],[0,0,summary.current],'Verified lesson placements and edition changes')
    equal([summary.textbooks,summary.scans,summary.lessonScopedScans,summary.finals,summary.pendingScans],[4,451,419,2,30],'Workbook source coverage')
    equal([summary.workbookQuestions,summary.workbookAnswers,summary.mistakes,summary.reused,summary.linkedMistakes,summary.crossLesson],
      [2232,996,89,40,77,14],'Historical traceability')
  }
  if (output) {
    const staged = join(dir,'published.sqlite')
    const copy = new DatabaseSync(file,{readOnly:true})
    try { await backup(copy,staged) } finally { copy.close() }
    chmodSync(staged,0o600)
    const verified = new DatabaseSync(staged,{readOnly:true})
    try {
      assert.equal(digest(verified),hash)
      assert.equal(count(verified,'pragma_foreign_key_check'),0)
      assert.equal(verified.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    } finally { verified.close() }
    if (existsSync(join(dir,'.study'))) {
      const materials = resolve(output)+'.workspace'
      assert(!existsSync(materials),'Choose an unused workspace destination')
      mkdirSync(materials,{mode:0o700})
      renameSync(join(dir,'.study'),join(materials,'.study'))
    }
    linkSync(staged,resolve(output))
  }
  console.log(JSON.stringify({from:before.version,to:6,...summary,...probes,rollback,idempotent:true,integrity:'ok',foreignKeyErrors:0,published:!!output},null,2))
}
try { await run() } finally { rmSync(dir,{recursive:true,force:true}) }
