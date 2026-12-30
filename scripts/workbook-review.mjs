// Bind a one-time offline review to the original scan slots. A new migration may assign different question IDs.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'

const id=z.string().min(1).max(256)
const hash=z.string().regex(/^[0-9a-f]{64}$/)
const name=z.string().min(1).max(300).refine(s=>s===s.trim())
const hint=z.strictObject({kind:z.enum(['point','suggestion']),name,reason:z.string().min(1).max(500)})
const source=z.strictObject({workbookId:id,pageId:id,index:z.int().min(0).max(99),owner:hash,subject:id,
  hash,amendment:hash,photo:hash.nullable(),status:z.enum(['pending','linked','no-match']),revision:z.int().positive(),links:z.array(name)})
const entry=z.strictObject({source,previous:z.array(hint),reason:z.string().trim().min(1).max(500),points:z.array(name),suggestions:z.array(name),
  materials:z.array(z.strictObject({pageId:id,photo:hash})).max(100)})
const textbook=z.strictObject({bookId:id,cover:hash,revision:z.int().positive(),grade:z.int().min(1).max(12),semester:name})
const manifest=z.strictObject({version:z.literal(1),questions:z.array(entry).min(1),textbooks:z.array(textbook)})
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const order=items=>items.toSorted((a,b)=>a.kind.localeCompare(b.kind,'en')||a.name.localeCompare(b.name,'zh-CN'))
const key=(page,index)=>JSON.stringify([page,index])
const terms=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase()

export function reviewSources(db) {
  const links=db.prepare('SELECT k.name FROM question_knowledge_points p JOIN knowledge_points k ON k.id=p.knowledge_point_id WHERE p.question_id=? ORDER BY p.position')
  const hints=db.prepare("SELECT 'point' kind,k.name,c.reason FROM question_proposals c JOIN knowledge_points k ON k.id=c.knowledge_point_id WHERE c.question_id=? UNION ALL SELECT 'suggestion',name,reason FROM question_proposals WHERE question_id=? AND name IS NOT NULL")
  const extra=db.prepare('SELECT page_id FROM workbook_question_materials WHERE question_id=? ORDER BY position')
  const rows=db.prepare('SELECT x.*,p.sha256,q.owner,q.subject_id,q.revision,q.stem,q.reference_answer,q.review_status,c.stem amendment,c.reference_answer amended FROM workbook_question_sources x JOIN questions q ON q.id=x.question_id JOIN workbook_scans s ON s.id=x.page_id AND s.owner=q.owner LEFT JOIN workbook_photos p ON p.page_id=x.page_id AND p.is_source=1 LEFT JOIN question_amendments c ON c.question_id=q.id ORDER BY q.subject_id,s.num,x.question_index').all()
  assert.equal(rows.length,db.prepare('SELECT count(*) n FROM workbook_scan_slots').get().n,'Invalid scan ownership')
  return rows.map(r=>({questionId:r.question_id,owner:r.owner,source:{workbookId:r.workbook_id,pageId:r.page_id,index:r.question_index,
    subject:r.subject_id,owner:digest(r.owner),photo:r.sha256,hash:digest([r.page_id,r.question_index,r.stem,r.reference_answer]),
    amendment:digest([r.amendment,r.amended]),revision:r.revision,status:r.review_status,links:links.all(r.question_id).map(x=>x.name)},
    previous:order(hints.all(r.question_id,r.question_id).map(x=>({...x}))),materials:extra.all(r.question_id).map(x=>x.page_id)}))
}

/** Return a verified write plan. Reject partial replays and changed reviews, even when the row counts still match. */
function planReview(db,input) {
  const rows=new Map(reviewSources(db).map(r=>[key(r.source.pageId,r.source.index),r]))
  const changes=[], books=[],seen=new Set()
  const point=db.prepare('SELECT id,name FROM knowledge_points WHERE owner=? AND subject_id=? AND name_key=?')
  const alias=db.prepare('SELECT 1 FROM knowledge_aliases WHERE owner=? AND subject_id=? AND name_key=?')
  const image=db.prepare('SELECT p.sha256 FROM workbook_scans s JOIN workbook_photos p ON p.page_id=s.id AND p.is_source=1 WHERE s.id=? AND s.workbook=? AND s.owner=?')
  const cover=db.prepare('SELECT t.grade,t.semester,t.row_revision,h.sha256 FROM textbooks t JOIN pages p ON p.book_id=t.book_id AND p.position=1 JOIN textbook_page_originals h ON h.page_id=p.page_id WHERE t.book_id=?')
  let initial=true,complete=true,linked=0,withPoints=0,withSuggestions=0,both=0,materials=0,held=0,previous=0
  for (const [i,r] of input.questions.entries()) {
    const s=r.source,k=key(s.pageId,s.index),row=rows.get(k)
    assert(row && rows.delete(k),'Unknown or duplicate slot at row '+(i+1))
    assert(isDeepStrictEqual(s,row.source),'Question, source or review changed at row '+(i+1))
    const names=[...r.points,...r.suggestions].map(terms)
    assert(names.length<=20 && new Set(names).size===names.length,'Repeated or excessive candidates at row '+(i+1))
    const pageIds=r.materials.map(m=>m.pageId)
    assert(new Set(pageIds).size===pageIds.length && !pageIds.includes(s.pageId),'Repeated or primary material at row '+(i+1))
    for (const m of r.materials) assert(image.get(m.pageId,s.workbookId,row.owner)?.sha256===m.photo,'Missing or changed material at row '+(i+1))
    materials+=pageIds.length
    const hints=[], ids=[]
    if (s.status==='pending') {
      assert(!s.links.length,'Pending question has confirmed links')
      for (const name of r.points) {
        const match=point.get(row.owner,s.subject,terms(name))
        assert(match && match.name===name,'Point outside the reviewed subject or catalog at row '+(i+1))
        ids.push(match.id);hints.push({kind:'point',name,reason:r.reason})
      }
      for (const name of r.suggestions) {
        const lookup=[row.owner,s.subject,terms(name)]
        assert(!point.get(...lookup)&&!alias.get(...lookup),'New point has an existing name or alias at row '+(i+1))
        hints.push({kind:'suggestion',name,reason:r.reason})
      }
      if (ids.length) withPoints++
      if (r.suggestions.length) withSuggestions++
      if (ids.length && r.suggestions.length) both++
      if (!hints.length) held++
    } else {
      assert(!r.suggestions.length&&isDeepStrictEqual(r.points.toSorted(),s.links.toSorted()),'Cannot replace a reviewed decision at row '+(i+1))
      if (s.status==='linked') linked++
    }
    if (r.previous.length) previous++
    initial &&= !row.materials.length && isDeepStrictEqual(order(r.previous),row.previous)
    const unchanged=isDeepStrictEqual(row.materials,pageIds)&&isDeepStrictEqual(order(hints),row.previous)
    complete &&= unchanged
    if (!unchanged) changes.push({questionId:row.questionId,ids,names:r.suggestions,reason:r.reason,pageIds,replace:s.status==='pending'})
  }
  assert(!rows.size,'Review is missing workbook questions')
  for (const b of input.textbooks) {
    assert(!seen.has(b.bookId),'Repeated textbook')
    seen.add(b.bookId)
    const t=cover.get(b.bookId)
    assert(t?.sha256===b.cover,'Textbook cover changed')
    initial &&= t.grade===null && t.semester===null && t.row_revision===b.revision
    const done=t.grade===b.grade && t.semester===b.semester && t.row_revision===b.revision+1
    complete &&= done
    if (!done) books.push(b)
  }
  assert(initial||complete,'Review inputs have changed or only part of the review is present')
  return {changes,books,summary:{reviewed:input.questions.length,linked,previous,withPoints,withSuggestions,both,
    proposed:withPoints+withSuggestions-both,held,materials,changedQuestions:changes.length,changedTextbooks:books.length}}
}

export function applyReview(db,raw) {
  const input=manifest.parse(raw)
  db.exec('BEGIN IMMEDIATE')
  try {
    const {changes,books,summary}=planReview(db,input)
    const stamp=Date.now()
    const clear=db.prepare('DELETE FROM question_proposals WHERE question_id=?')
    const add=db.prepare('INSERT INTO question_proposals(question_id,knowledge_point_id,reason,created_at) VALUES(?,?,?,?)')
    const suggest=db.prepare('INSERT INTO question_proposals(question_id,name,reason,created_at) VALUES(?,?,?,?)')
    const link=db.prepare('INSERT INTO workbook_question_materials(question_id,page_id,position) VALUES(?,?,?)')
    const configure=db.prepare('UPDATE textbooks SET grade=?,semester=?,row_revision=row_revision+1 WHERE book_id=? AND row_revision=? AND grade IS NULL AND semester IS NULL')
    for (const {questionId,ids,names,reason,pageIds,replace} of changes) {
      if (replace) {
        clear.run(questionId)
        for (const id of ids) add.run(questionId,id,reason,stamp)
        for (const name of names) suggest.run(questionId,name,reason,stamp)
      }
      pageIds.forEach((pageId,i)=>link.run(questionId,pageId,i))
    }
    for (const b of books) assert.equal(configure.run(b.grade,b.semester,b.bookId,b.revision).changes,1)
    const after=planReview(db,input)
    assert(!after.changes.length && !after.books.length,'Incomplete review')
    assert.equal(db.prepare('PRAGMA foreign_key_check').get(),undefined)
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    db.exec('COMMIT')
    return summary
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw e
  }
}
