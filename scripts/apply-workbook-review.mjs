// Keep review files and all database copies outside the plugin's published package.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, linkSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync, backup } from 'node:sqlite'
import { StudentRecordStore } from '../lib/types/student/records/store.js'
import { applyReview } from './workbook-review.mjs'

const [input,manifest,output]=process.argv.slice(2)
assert(input&&manifest&&output,'Usage: node scripts/apply-workbook-review.mjs V5_DATABASE REVIEW_FILE NEW_DATABASE')
assert(!existsSync(output),'Choose an unused destination')
const review=JSON.parse(readFileSync(manifest,'utf8'))
const dir=mkdtempSync(join(dirname(resolve(output)),'.study-review-'))
chmodSync(dir,0o700)
const file=join(dir,'records.sqlite')
const snapshot=join(dir,'verified.sqlite')
try {
  const source=new DatabaseSync(input,{readOnly:true})
  try {
    assert.equal(source.prepare('PRAGMA user_version').get().user_version,6,'Upgrade the input database first')
    await backup(source,file)
  } finally {source.close()}
  const db=new DatabaseSync(file)
  let result
  try {result=applyReview(db,review)} finally {db.close()}
  const store=new StudentRecordStore(file,dir)
  try { store.verifyIntegrity() } finally {store.close()}
  const reopened=new DatabaseSync(file)
  try {
    const previous=reopened.prepare('SELECT total_changes() n').get().n
    const again=applyReview(reopened,review)
    assert.equal(again.changedQuestions+again.changedTextbooks,0)
    assert.equal(reopened.prepare('SELECT total_changes() n').get().n,previous)
    await backup(reopened,snapshot)
  } finally {reopened.close()}
  chmodSync(snapshot,0o600)
  const final=new DatabaseSync(snapshot,{readOnly:true})
  try {
    assert.equal(final.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.equal(final.prepare('PRAGMA foreign_key_check').get(),undefined)
  } finally {final.close()}
  linkSync(snapshot,resolve(output))
  console.log(JSON.stringify({...result,idempotent:true,integrity:'ok',foreignKeyErrors:0},null,2))
} finally {rmSync(dir,{recursive:true,force:true})}
