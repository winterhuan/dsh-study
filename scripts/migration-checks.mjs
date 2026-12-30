import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { StudentRecordStore } from '../lib/types/student/records/store.js'
import { catalogLinkMigration, publishedBook } from '../lib/types/student/knowledge/migration.js'
import { count, equal, exists, indexes, rows, version } from './migration-baseline.mjs'

const workbook = "answers a JOIN attempts t ON t.id=a.attempt_id WHERE t.source='workbook' AND a.confirmed=1"
const question = 'questions q JOIN workbook_scan_slots x ON x.question_id=q.id'
const source = 'workbook_scans s JOIN workbooks w ON w.id=s.workbook JOIN textbooks b ON b.book_id=w.textbook_id'
const placed = source + ' JOIN workbook_scan_placements p ON p.page_id=s.id JOIN workbook_sections u ON u.id=p.section_id'
const crossLesson = question+` JOIN workbook_scans s ON s.id=x.page_id JOIN workbooks w ON w.id=s.workbook
  WHERE q.review_status='linked' AND NOT EXISTS (SELECT 1 FROM question_knowledge_points p
    JOIN lesson_knowledge_points l USING(knowledge_point_id) JOIN workbook_scan_lessons r ON r.page_id=x.page_id
    AND l.lesson_id=w.textbook_id||':'||r.lesson_id WHERE p.question_id=q.id)`
const obsolete = ['learning_activities','learning_assets','learning_delivery','learning_dismissals','books','chapters','textbook_units','workbook_pages','workbook_attempts','workbook_attempt_links',
  'workbook_question_knowledge_points','workbook_skills','mistake_questions','mistake_workbook_attempts','mistake_responses',
  'exam_papers','exam_versions','exam_attempts','exam_operations','exam_generations','school_papers','school_reviews',
  'textbook_directory_versions','textbook_concept_versions','workbook_catalog_history','practice_attempts','study_attempts']

export function inspectMigration(db,store,snapshot,before) {
  assert.equal(version(db),6)
  assert(!rows(db, "PRAGMA table_info('mistake_diagnosis_jobs')").some(c=>c.name==='payload'),'Legacy diagnosis document')
  for (const t of obsolete) assert(!exists(db,t),'Retired table '+t)
  for (const t of ['subjects','textbooks','units','lessons','knowledge_points','lesson_knowledge_points','knowledge_point_relations','questions',
    'question_knowledge_points','workbooks','workbook_sections','workbook_section_lessons','workbook_questions','papers','paper_questions','attempts','answers','mistakes']) {
    assert(exists(db,t),'Missing core table '+t)
    assert(!rows(db,`PRAGMA table_info(${t})`).some(c=>c.name==='body' || c.name.endsWith('_json')),'Document in '+t)
  }
  assert.equal(count(db,`questions q WHERE (review_status='linked')<>EXISTS(SELECT 1 FROM question_knowledge_points p WHERE question_id=q.id)`),0)
  assert.equal(count(db,`workbook_scan_slots x WHERE NOT EXISTS (SELECT 1 FROM workbook_questions w WHERE w.question_id=x.question_id)`),0)
  // Compare every resolved scope in both directions. A matching scan digest alone does not prove placement.
  const expected = 'SELECT s.id,w.textbook_id||\':\'||l.lesson_id FROM '+source+
    ' JOIN workbook_scan_lessons l ON l.page_id=s.id WHERE s.index_hash=b.directory_hash'
  const actual = `SELECT s.id,l.lesson_id FROM ${source} JOIN (
    SELECT page_id,section_id FROM workbook_scan_placements
    UNION SELECT x.page_id,q.section_id FROM workbook_scan_slots x JOIN workbook_questions q USING(question_id)
  ) p ON p.page_id=s.id JOIN workbook_section_lessons l ON l.section_id=p.section_id WHERE s.index_hash=b.directory_hash`
  const unmatched = count(db,'('+expected+' EXCEPT '+actual+')') + count(db,'('+actual+' EXCEPT '+expected+')')
  const mismatchedSlots = count(db,`workbook_scan_slots x JOIN workbook_questions q USING(question_id)
    JOIN workbook_scans s ON s.id=x.page_id JOIN workbooks w ON w.id=s.workbook JOIN textbooks b ON b.book_id=w.textbook_id
    WHERE s.index_hash=b.directory_hash AND q.manual=0 AND (
      EXISTS (SELECT w.textbook_id||':'||lesson_id FROM workbook_scan_lessons WHERE page_id=x.page_id EXCEPT SELECT lesson_id FROM workbook_section_lessons WHERE section_id=q.section_id)
      OR EXISTS (SELECT lesson_id FROM workbook_section_lessons WHERE section_id=q.section_id EXCEPT SELECT w.textbook_id||':'||lesson_id FROM workbook_scan_lessons WHERE page_id=x.page_id))`)
  const trace = 'mistakes m JOIN answers a ON a.id=m.answer_id JOIN questions q ON q.id=a.question_id JOIN attempts t ON t.id=a.attempt_id AND t.owner=q.owner'
  assert.equal(count(db,'mistakes'),count(db,trace))
  assert.equal(count(db,'mistakes'),count(db,'(SELECT DISTINCT answer_id FROM mistakes)'))
  const owner = JSON.stringify(store.courseOwner())
  const graph = store.graph({action:'browse'})
  for (const node of graph.nodes) {
    const expected = rows(db,`SELECT DISTINCT a.id,a.judgment FROM answers a JOIN question_knowledge_points p USING(question_id)
      JOIN attempts t ON t.id=a.attempt_id WHERE t.owner=? AND p.knowledge_point_id=? AND a.confirmed=1 AND a.judgment IN ('correct','wrong','partial')`,owner,node.id)
    for (const judgment of ['correct','wrong','partial']) assert.equal(node[judgment],expected.filter(r=>r.judgment===judgment).length)
  }
  const evidence = store.answerEvidence('migration',[])
  assert.equal(evidence.length,new Set(evidence.map(r=>r.answerId)).size)
  assert.equal(evidence.filter(r=>r.assessed).length,count(db,`answers a JOIN attempts t ON t.id=a.attempt_id
    WHERE t.owner=? AND a.confirmed=1 AND a.judgment IN ('correct','wrong','partial')`,owner))
  const status = Object.fromEntries(rows(db,`SELECT q.review_status status,count(*) n FROM ${question} GROUP BY q.review_status`).map(r=>[r.status,r.n]))
  const counts = table => Object.fromEntries(rows(db,`SELECT t.source,count(*) n FROM ${table} GROUP BY t.source`).map(r=>[r.source,r.n]))
  store.verifyIntegrity()
  return {
    textbooks:before.textbooks.length,workbooks:snapshot.books.length,scans:snapshot.pages.length,
    lessonScopedScans:snapshot.pages.filter(page=>page.lessons.length>0).length,
    current:count(db,source+' WHERE s.index_hash=b.directory_hash'), unmatched, mismatchedSlots,
    finals:count(db,placed+" WHERE s.index_hash<>b.directory_hash AND u.scope='whole'"),
    pendingScans:count(db,placed+" WHERE u.scope='pending'"),
    workbookQuestions:count(db,'workbook_scan_slots'),workbookAnswers:count(db,workbook),
    binaryGradesRefined:count(db,workbook+" AND a.judgment='partial' AND EXISTS(SELECT 1 FROM answer_grade_history h WHERE h.answer_id=a.id AND h.judgment='wrong')"),
    mistakes:count(db,'mistakes'),reused:count(db,trace+" WHERE t.source='workbook'"),
    linkedMistakes:count(db,trace+" WHERE q.review_status='linked'"),syncRows:before.mistakes.length,
    crossLesson:count(db,crossLesson),points:graph.nodes.length,relations:graph.edges.length,
    questions:count(db,'questions'),workbookReview:status,
    withCandidates:count(db,question+` WHERE q.review_status='pending' AND (EXISTS(SELECT 1 FROM question_proposals WHERE question_id=q.id))`),
    papers:counts('papers t'),attempts:counts('attempts t'),answers:counts('answers a JOIN attempts t ON t.id=a.attempt_id'),
    profileAnswers:evidence.filter(r=>r.assessed).length,
  }
}

/** Independently test source loss and edition rotation, leaving the deliverable pristine. */
export async function exerciseCopy(file,dir) {
  let store = new StudentRecordStore(file,dir)
  const db = new DatabaseSync(file), owner = JSON.stringify(store.courseOwner())
  const projections = () => ({
    scans:store.workbooks.snapshot(owner).pages.map(p=>[p.id,p.questions,p.results,p.attributions]),
    mistakes:store.mistakes.questions(),graph:store.graph({action:'browse'}),
    answers:rows(db,'SELECT * FROM answers ORDER BY id'),links:rows(db,'SELECT * FROM question_knowledge_points ORDER BY question_id,position'),
    evidence:store.answerEvidence('migration',[]),
  })
  try {
    const initial = projections(), removed = db.prepare('DELETE FROM workbook_photos').run().changes
    store.close();store = new StudentRecordStore(file,dir)
    equal(projections(),initial,'Learning records after removing source images')
    let rotations = 0
    for (const index of indexes(db)) {
      const b = db.prepare('SELECT * FROM textbooks WHERE book_id=?').get(index.bookId)
      const book = publishedBook({id:b.book_id,title:b.title,subject:b.subject_id,enabled:b.enabled!==0},index,new Map())
      const next = structuredClone(book)
      next.index.review.candidateSha256 = 'f'.repeat(64)
      const oldIds = rows(db,source.replace('workbook_scans','SELECT s.id FROM workbook_scans')+' WHERE s.index_hash=b.directory_hash AND b.book_id=?',b.book_id)
      if (!oldIds.length) continue
      store.workbooks.migrateCatalog(next,book,catalogLinkMigration(book.book,book.index,next.index,new Map(),true),true)
      const read = db.prepare('SELECT index_hash FROM workbook_scans WHERE id=?')
      for (const {id} of oldIds) if (read.get(id).index_hash===next.index.review.candidateSha256) rotations++
    }
    const after = projections()
    for (const key of ['answers','links','graph']) equal(after[key],initial[key],'Edition change '+key)
    equal(after.mistakes.map(m=>m.id),initial.mistakes.map(m=>m.id),'Mistakes on edition change')
    store.verifyIntegrity()
    return {removedTestPhotos:removed,refreshedScans:rotations}
  } finally { store.close();db.close() }
}
