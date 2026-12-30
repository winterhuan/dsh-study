import { DatabaseSync } from 'node:sqlite'
import { afterEach, expect, it } from 'vitest'
import { KnowledgePointCatalog } from '../../src/student/knowledge/catalog.ts'
import { changeRelation, ensureKnowledgeGraph, importKnowledgeRelations } from '../../src/student/knowledge/graph.ts'
import { graphCommand } from '../../src/student/knowledge/graph-remote.ts'
import type { GraphCommand } from '../../src/student/knowledge/graph-schema.ts'
import { ensureLearningCore, replaceQuestionPoints } from '../../src/student/records/learning.ts'

const owner = JSON.stringify({ learnerId: 'synthetic', termId: 'autumn' })
const databases: DatabaseSync[] = []
afterEach(() => { for (const db of databases.splice(0)) db.close() })

function setup() {
  const db = new DatabaseSync(':memory:')
  databases.push(db)
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE workbook_sections(id TEXT PRIMARY KEY) STRICT;
    CREATE TABLE textbooks(book_id TEXT PRIMARY KEY,subject_id TEXT,title TEXT) STRICT;
    CREATE TABLE units(unit_id INTEGER PRIMARY KEY,book_id TEXT,title TEXT,position INTEGER) STRICT;
    CREATE TABLE lessons(chapter_id TEXT PRIMARY KEY,book_id TEXT,unit_id INTEGER,title TEXT,position INTEGER,retired_at INTEGER) STRICT;
    CREATE TABLE textbook_concepts(book_id TEXT,concept_id TEXT,PRIMARY KEY(book_id,concept_id)) STRICT;
    CREATE TABLE textbook_concept_relations(book_id TEXT,concept_id TEXT,related_id TEXT) STRICT;
    INSERT INTO textbooks VALUES('b','math','Math'); INSERT INTO units VALUES(1,'b','Operations',1);
    INSERT INTO lessons VALUES('b:l','b',1,'Column addition',1,NULL);
    INSERT INTO textbook_concepts VALUES('b','a'),('b','b'),('b','c');
    INSERT INTO textbook_concept_relations VALUES('b','a','b'),('b','b','a');`)
  const catalog = new KnowledgePointCatalog(db)
  ensureLearningCore(db)
  db.exec('CREATE TABLE question_amendments(question_id TEXT PRIMARY KEY,stem TEXT, reference_answer TEXT) STRICT')
  db.exec('CREATE TABLE mistakes(id TEXT PRIMARY KEY, answer_id TEXT UNIQUE REFERENCES answers,status TEXT) STRICT')
  const point = (name: string) => catalog.getOrCreate(owner,'math',name).id
  const a = point('Addition'), b = point('Place value'), c = point('Sum')
  db.prepare(`INSERT INTO textbook_knowledge_points VALUES(?,'b','a',?),(?,'b','b',?),(?,'b','c',?)`).run(owner,a,owner,b,owner,c)
  db.prepare(`INSERT INTO lesson_knowledge_points VALUES('b:l',?),('b:l',?)`).run(a,c)
  const run = (command: GraphCommand) => graphCommand(db,owner,command)
  const browse = (pointId: string) => run({ action: 'browse',pointId })
  function question(id: string, ...ids: string[]) {
    db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,created_at) VALUES(?,?,'math','fill',?,0)`).run(id,owner,id)
    replaceQuestionPoints(db,id,ids.map(knowledgePointId => ({ knowledgePointId })),1)
  }
  function answer(id: string, judgment: string, confirmed = 1, questionId = 'q') {
    db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,started_at,status) VALUES(?,?,'synthetic','autumn','practice',1,'done')`).run(id,owner)
    db.prepare(`INSERT INTO answers(id,attempt_id,slot,question_id,judgment,confirmed) VALUES(?,?,'one',?,?,?)`).run(id,id,questionId,judgment,confirmed)
  }
  return { db,catalog,a,b,c,point,run,browse,question,answer }
}

it('keeps related unordered and honors a manual correction across reimports and lesson moves', () => {
  const { db,a,b,run,browse } = setup()
  for (let i=0;i<2;i++) { ensureKnowledgeGraph(db); importKnowledgeRelations(db,owner,'b') }
  const [from,to] = [a,b].sort()
  expect(browse(b).edges).toEqual([{ from,to,type: 'related' }])
  run({ action: 'relation',pointId: b,otherId: a,type: 'related',incoming: true,add: false })
  run({ action: 'relation',pointId: b,otherId: a,type: 'requires',incoming: true,add: true })
  db.exec('UPDATE lessons SET position=8')
  importKnowledgeRelations(db,owner,'b')
  expect(browse(a).edges).toEqual([{ from: a,to: b,type: 'requires' }])
  changeRelation(db,owner,a,b,'related',true)
  expect(browse(a).edges).toHaveLength(2)
})

it.each(['requires','is_a'] as const)('rejects %s cycles on insert and merge, even inside a larger transaction', type => {
  const { db,a,b,c,browse,run } = setup()
  changeRelation(db,owner,a,b,type,true)
  changeRelation(db,owner,b,c,type,true)
  changeRelation(db,owner,c,a,type === 'is_a' ? 'requires' : 'is_a',true)
  const initial = browse(c)
  expect(() => changeRelation(db,owner,c,a,type,true)).toThrow(/循环/)
  db.exec('BEGIN')
  expect(() => run({ action: 'merge',pointId: a,aliasId: c })).toThrow(/循环/)
  expect(db.isTransaction).toBe(true)
  db.exec('COMMIT')
  expect(browse(c)).toEqual(initial)
})

it('preserves edited details, aliases, duplicate question and lesson links, candidates, and surviving edges on merge', () => {
  const { db,catalog,a,b,c,point,run,browse,question,answer } = setup()
  const d = point('Whole numbers')
  question('q',a,c,d); question('only',c); question('pending')
  answer('m','wrong')
  db.prepare(`INSERT INTO question_proposals(question_id,knowledge_point_id,reason,created_at) VALUES('pending',?,'manual',1)`).run(c)
  db.prepare(`UPDATE question_knowledge_points SET lesson_id='l',concept_id='c' WHERE knowledge_point_id=?`).run(c)
  const details = { name: 'Totals', definition: 'Definition', example: '2+3', explanation: 'Steps' }
  run({ action: 'edit',pointId: c,details })
  expect(() => run({ action: 'edit',pointId: a,details: { ...details, name: 'ＳＵＭ' } })).toThrow()
  changeRelation(db,owner,c,b,'requires',true)
  changeRelation(db,owner,d,c,'is_a',true)
  changeRelation(db,owner,c,a,'related',true)
  changeRelation(db,owner,c,d,'related',true)
  changeRelation(db,owner,c,b,'related',false)
  const result = run({ action: 'merge',pointId: a,aliasId: c })
  expect(result.nodes.find(n => n.id === a)).toMatchObject({ aliases: ['sum','totals'], questions: 2,wrong: 1 })
  expect(result.focus).toMatchObject({ id: a,definition: 'Definition',example: '2+3',explanation: 'Steps', lessons: [
    { bookId: 'b', book: 'Math', unitId: 1, unit: 'Operations', lessonId: 'b:l', lesson: 'Column addition' },
  ] })
  expect(result.edges).toHaveLength(3)
  expect(result.edges).toContainEqual({ from: a,to: b,type: 'requires' })
  expect(result.edges).toContainEqual({ from: d,to: a,type: 'is_a' })
  importKnowledgeRelations(db,owner,'b')
  expect(browse(c)).toEqual(result)
  expect(point('Sum')).toBe(a)
  expect(point('Totals')).toBe(a)
  expect(catalog.textbookPoint(owner,'b','c')).toBe(a)
  expect(db.prepare('SELECT knowledge_point_id FROM question_proposals').get()?.knowledge_point_id).toBe(a)
  expect(db.prepare(`SELECT position,concept_id FROM question_knowledge_points WHERE question_id='q' ORDER BY position`).all())
    .toEqual([{ position: 0,concept_id: 'c' },{ position: 1,concept_id: null }])
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('paginates by question, not answer, with latest confirmed errors first', () => {
  const { a,question,answer,run,browse } = setup()
  for (let i=0;i<21;i++) question(`q${i}`,a)
  answer('first','correct',1,'q9')
  answer('retry','partial',1,'q9')
  const first = browse(a).focus!.questions
  const second = run({ action: 'browse',pointId: a,offset: 20 }).focus!.questions
  expect(first).toHaveLength(20)
  expect(first[0]).toMatchObject({ id: 'q9',answers: [{ id: 'retry' },{ id: 'first' }] })
  expect(second).toHaveLength(1)
  expect(new Set([...first,...second].map(q => q.id)).size).toBe(21)
})

it('counts confirmed answers once per linked point without propagation and resolves only active mistakes', () => {
  const { db,a,b,c,browse,run,question,answer } = setup()
  question('q',a,c); question('unknown')
  changeRelation(db,owner,a,b,'requires',true)
  answer('a1','wrong'); answer('a2','partial'); answer('a3','unknown'); answer('a4','wrong',0); answer('a5','blank'); answer('a6','unreadable')
  answer('a7','wrong',1,'unknown')
  db.exec(`INSERT INTO mistakes VALUES('m1','a1','revoked'),('m2','a2','active'),('m7','a7','active')`)
  expect(() => run({ action: 'mistake',mistakeId: 'm1' })).toThrow()
  expect(run({ action: 'mistake',mistakeId: 'm7' }).focus).toBeNull()
  const result = run({ action: 'mistake',mistakeId: 'm2' })
  expect(result.mistakePointIds).toEqual([a,c])
  expect(result.focus?.questions[0]?.answers).toMatchObject([{ id: 'a2',mistakeId: 'm2',response: null },{ id: 'a1',mistakeId: null }])
  for (const id of [a,c]) expect(result.nodes.find(n => n.id === id)).toMatchObject({ wrong: 1,partial: 1,correct: 0,retry: 1 })
  expect(result.nodes.find(n => n.id === b)).toMatchObject({ wrong: 0,partial: 0,correct: 0,retry: 0 })
  answer('a8','correct')
  expect(browse(a).nodes.find(n => n.id === a)).toMatchObject({ correct: 1,retry: 0 })
  expect(db.prepare('SELECT count(*) AS n FROM answers').get()?.n).toBe(8)
})

it('isolates learner, term and subject, including removals and malformed requests', () => {
  const { db,catalog,a,browse,run } = setup()
  const other = catalog.getOrCreate('other','math','Other').id
  const english = catalog.getOrCreate(owner,'english','Word').id
  expect(browse(a).nodes.some(n => n.id === other)).toBe(false)
  expect(() => browse(other)).toThrow()
  for (const id of [a,other,english]) {
    expect(() => changeRelation(db,owner,a,id,'related',false)).toThrow()
    expect(() => run({ action: 'merge',pointId: a,aliasId: id })).toThrow()
  }
  const invalid = { action: 'browse' as const,owner: 'other' }
  expect(() => run(invalid)).toThrow()
})
