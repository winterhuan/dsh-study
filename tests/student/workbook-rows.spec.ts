import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { KnowledgePointCatalog } from '../../src/student/knowledge/catalog.ts'
import { WorkbookRows } from '../../src/student/workbooks/rows.ts'
import { ensureLearningCore } from '../../src/student/records/learning.ts'
import { ensureSections } from '../../src/student/workbooks/section-tables.ts'
import { WorkbookStore } from '../../src/student/workbooks/store.ts'
import { listSections } from '../../src/student/workbooks/sections.ts'
import { book as textbook } from './english-p1-fixtures.ts'
import type { MistakeStore } from '../../src/student/mistakes/store.ts'
import type { WorkbookCommand, WorkbookPage } from '../../src/student/workbooks/schema.ts'
import { IntakeRows } from '../../src/student/workbooks/intake-rows.ts'
import { pageSchema, type Workbook } from '../../src/student/workbooks/schema.ts'

const owner = 'learner-term'
const book: Workbook = { id:'wb', bookId:'math', title:'Math', subject:'math', archived:false }
const question = { number:'1', prompt:'30+6', reference:'36', response:'37', teacher:'wrong', status:'wrong',
  responseEvidence:{ firstResponseStatus:'visible', firstResponse:'37', correctedResponse:'36', marking:'wrong' } }
const photo = { id:'image', sha256:'a'.repeat(64), mediaType:'image/jpeg', width:2, height:3, state:'ready', error:'', requestId:'' }
const legacy = { id:'page', workbookId:'wb', number:1, revision:4, photos:[photo], sourceId:photo.id, lessons:['lesson'], indexHash:'b'.repeat(64),
  title:'Addition', state:'ready', questions:[question,{ ...question,number:'2' },{ ...question,number:'3' }], round:1, date:'', submitted:null, archived:false,
  results:[{ index:0, round:0, at:null, question, sessionId:'session', sourceId:photo.id, online:false,
    links:[{ bookId:'math', pageId:'p1', lessonId:'lesson', conceptId:'concept', indexSha256:'b'.repeat(64), contentSha256:'c'.repeat(64), label:'Addition' }] }] }
const review = { requestId:'a'.repeat(64), scores:{ accuracy:0.92, completeness:0.87 }, adjudication:[{ check:'letters', verdict:'accepted', originalEvidence:'A', transcriptionEvidence:'A', reason:'ok' }] }
const intake = { pageId:'page', sourceId:'image', sha256:photo.sha256, revision:2, pageRevision:4, indexHash:legacy.indexHash, approval:'manual',
  preflight:null, organization:{ role:'practice', section:'main', printedPage:'1', title:'Addition', lessons:['lesson'], duplicateOf:null, answerFor:[{ section:'part',from:1,to:3 }], handwriting:'none', marks:'none', issues:['review'], evidence:'ok' },
  organizationReview:review, transcriptionReview:review, transcriptionHash:'', repairs:0, acceptedIssues:['review'], message:'' }

function fixture() {
  const db = new DatabaseSync(':memory:')
  onTestFinished(() => db.close())
  const points = new KnowledgePointCatalog(db)
  ensureSections(db)
  ensureLearningCore(db)
  db.exec(`CREATE TABLE textbooks(book_id TEXT PRIMARY KEY,subject_id TEXT);
    CREATE TABLE units(unit_id INTEGER PRIMARY KEY,book_id TEXT,title TEXT,position INTEGER);
    CREATE TABLE lessons(chapter_id TEXT PRIMARY KEY,book_id TEXT,unit_id INTEGER,title TEXT,position INTEGER,retired_at INTEGER);
    INSERT INTO textbooks VALUES('math','math'); INSERT INTO units VALUES(1,'math','Unit 1',1);
    INSERT INTO lessons VALUES('math:lesson','math',1,'Addition',1,NULL)`)
  if (!db.prepare("SELECT 1 FROM pragma_table_info('knowledge_points') WHERE name='subject_id'").get()) {
    db.exec('ALTER TABLE knowledge_points ADD COLUMN subject_id TEXT GENERATED ALWAYS AS (subject) VIRTUAL')
  }
  db.exec(`CREATE TABLE workbooks(id TEXT PRIMARY KEY, owner TEXT NOT NULL, body TEXT NOT NULL);
    CREATE TABLE workbook_pages(id TEXT PRIMARY KEY,workbook TEXT REFERENCES workbooks(id),num INTEGER,rev INTEGER,body TEXT);
    CREATE TABLE workbook_intake(page TEXT PRIMARY KEY REFERENCES workbook_pages(id),rev INTEGER,body TEXT)`)
  db.prepare('INSERT INTO workbooks VALUES(?,?,?)').run(book.id,owner,JSON.stringify(book))
  db.prepare('INSERT INTO workbook_pages VALUES(?,?,?,?,?)').run(legacy.id,book.id,1,4,JSON.stringify(legacy))
  db.prepare('INSERT INTO workbook_intake VALUES(?,?,?)').run(legacy.id,2,JSON.stringify(intake))
  return { db,points }
}

it('retains one question per position, historical attempts, review receipts and multiple point links after the photos disappear', () => {
  const { db, points } = fixture()
  const targets = ['Addition','Place value'].map(name => ({ name,knowledgePointId:points.getOrCreate(owner,'math',name).id,lessonId:'lesson' }))
  const page = pageSchema.parse({ ...legacy, attributions:[{index:0,status:'linked',reviewedAt:42,targets},{index:1,status:'pending'},{index:2,status:'no-match',reviewedAt:12}] })
  const rows = new WorkbookRows(db, (_owner,_book,value) => { expect(value).toEqual(legacy); return page })
  expect(rows.page(owner,page.id)).toEqual(page)
  expect(rows.pages('another')).toEqual([])
  expect(new IntakeRows(db).read('page',page.id)).toEqual([intake])
  expect(new IntakeRows(db).read('workbook',book.id)).toEqual([intake])
  expect(db.prepare("SELECT name FROM sqlite_schema WHERE name LIKE 'workbook%' AND sql LIKE '%body%'").all()).toEqual([])
  db.exec('DELETE FROM workbook_photos')
  const reopened = new WorkbookRows(db, () => { throw new Error('unexpected duplicate migration') })
  expect(reopened.pages(owner)).toEqual([{ ...page,photos:[],sourceId:page.id }])
  const other = points.getOrCreate('another','math','Addition')
  const invalid = structuredClone(page)
  invalid.revision++
  invalid.attributions[0] = { index:0,status:'linked',reviewedAt:42,targets:[{name:other.name,knowledgePointId:other.id}] }
  expect(() => reopened.save(invalid,page.revision)).toThrow(/FOREIGN KEY|同一档案/)
  expect(reopened.page(owner,page.id)?.revision).toBe(page.revision)
  expect(reopened.save(invalid,1)).toBe(false)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('rolls back the old tables and their inbound foreign keys on invalid migration', () => {
  const { db } = fixture()
  expect(() => new WorkbookRows(db, () => { throw new Error('invalid page') })).toThrow('invalid page')
  expect(db.prepare('SELECT body FROM workbook_pages').get()?.body).toBe(JSON.stringify(legacy))
  expect(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys).toBe(1)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

const blank={...question,responseEvidence:undefined,response:'',teacher:'none',status:'blank'}
function scan(overrides:Partial<WorkbookPage>={}) {
  return pageSchema.parse({...legacy,questions:[blank,{...blank,number:'2'}],results:[],round:0,
    attributions:[{index:0,status:'pending'},{index:1,status:'pending'}],...overrides})
}

it('keeps blank slots out of activities and follows a reindexed section without changing the original answer',()=>{
  const {db}=fixture()
  const page=scan({lessons:['old'],questions:[legacy.results[0]!.question as WorkbookPage['questions'][number],{...blank,number:'2'} as WorkbookPage['questions'][number]],results:legacy.results as WorkbookPage['results']})
  const rows=new WorkbookRows(db,()=>page)
  const initial=db.prepare('SELECT * FROM workbook_answer_sources').get()
  expect(db.prepare('SELECT * FROM answers').all()).toMatchObject([{response:'37',first_response:'37',corrected_response:'36',marking:'wrong',confirmed:1}])
  expect(listSections(db,owner)[0]?.scope.kind).toBe('pending')
  for (let revision=5;revision<=7;revision++) rows.save({...rows.page(owner,page.id)!,revision,lessons:['lesson']},revision-1)
  expect(db.prepare('SELECT * FROM workbook_answer_sources').all()).toEqual([initial])
  expect(db.prepare('SELECT * FROM answers').all()).toHaveLength(1)
  expect(db.prepare('SELECT * FROM attempts').all()).toMatchObject([{workbook_section_id:listSections(db,owner)[0]!.id}])
  expect(listSections(db,owner)).toMatchObject([{total:2,done:1,wrong:1,lessons:['lesson']}])
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('does not materialize pristine blanks from graded scans but retains explicit blank drafts',()=>{
  const {db}=fixture()
  const rows=new WorkbookRows(db,()=>scan())
  expect(db.prepare('SELECT * FROM answers').all()).toHaveLength(0)
  expect(db.prepare('SELECT * FROM attempts').all()).toHaveLength(0)
  const migrated=rows.page(owner,'page')!
  for (let revision=5;revision<=7;revision++) rows.save({...migrated,revision,lessons:['lesson']},revision-1)
  expect(db.prepare('SELECT * FROM answers').all()).toHaveLength(0)
  expect(db.prepare('SELECT * FROM attempts').all()).toHaveLength(0)
  const draft=pageSchema.parse({...migrated,id:'draft',number:2,revision:1,state:'draft',lessons:['lesson']})
  rows.save(draft)
  expect(db.prepare("SELECT status FROM attempts WHERE source='workbook'").all()).toEqual([{status:'draft'}])
})

it('preserves unreadable and corrected visible responses without inventing the first response',()=>{
  const {db}=fixture()
  const page=pageSchema.parse({...scan(),state:'edit',questions:[{...blank,status:'unclear',teacher:'unclear'},
    {...question,number:'2',response:'36',responseEvidence:{firstResponseStatus:'not-recorded',firstResponse:null,correctedResponse:'36',marking:'wrong'}}]})
  const rows=new WorkbookRows(db,()=>page)
  expect(rows.page(owner,page.id)).toEqual(page)
  expect(db.prepare('SELECT * FROM answers ORDER BY position').all()).toMatchObject([
    {judgment:'unreadable',response:null,confirmed:0}, {response:null,display_response:'36',corrected_response:'36',confirmed:0}])
  expect(db.prepare('SELECT * FROM attempts').all()).toHaveLength(1)
})

it('splits a scan explicitly, resumes one cross-scan activity, publishes after grading and only retakes that section',async()=>{
  const {db,points}=fixture()
  db.exec(`INSERT INTO units VALUES(2,'math','Unit 2',2); INSERT INTO lessons VALUES('math:second','math',2,'Subtraction',2,NULL)`)
  const rows=new WorkbookRows(db,()=>scan({lessons:['lesson','second'],indexHash:'a'.repeat(64)}))
  rows.save(scan({id:'other',number:2,revision:1,indexHash:'a'.repeat(64)}))
  const sources=db.prepare('SELECT * FROM workbook_question_sources ORDER BY page_id,question_index').all()
  const published:string[]=[]
  const mistakes: Pick<MistakeStore,'workspace'|'retainPhoto'|'questionsWithRevision'|'writeSourceInTransaction'> = {
    workspace:'/workspace',
    retainPhoto:async()=>{throw new Error('Unexpected photo write in this test')},
    questionsWithRevision:()=>[],
    writeSourceInTransaction(key,operationId,_input,value) {
      if (key.startsWith('question/')) {
        expect(db.prepare("SELECT * FROM answers WHERE confirmed=1 AND judgment='wrong'").all()).toHaveLength(1)
        published.push(key)
      }
      return {key,revision:1,operationId,value}
    },
  }
  const store=new WorkbookStore(db,mistakes,points,rows)
  const b=textbook();b.book.id='math';b.book.subject='math'
  b.index!.lessons.push({...b.index!.lessons[0]!,id:'second',title:'Subtraction'})
  const run=(c:WorkbookCommand)=>store.command(owner,'session',c,[b])
  expect(listSections(db,owner)).toMatchObject([{lessons:['lesson','second'],total:2},{lessons:['lesson'],total:2}])
  await run({action:'assign',pageId:'page',revision:4,indexHash:'a'.repeat(64),assignments:[{kind:'lessons',lessons:['lesson']},{kind:'unit',unitId:2}]})
  const section=listSections(db,owner).find(s=>s.lessons.includes('lesson'))!
  expect(section).toMatchObject({total:3,done:0})
  const read={action:'section',sectionId:section.id,workbookId:'wb'} as const
  let items=(await run(read)).sectionItems!
  const command=(operation:'draft'|'submit'|'grade'|'retake'):WorkbookCommand=>({...read,action:'section-work',operation,items:items.map(({questionId,revision},i)=>({questionId,revision,response:String(i),judgment:i?'correct':'wrong'}))})
  const draft=command('draft')
  await run(draft)
  await expect(run(draft)).rejects.toThrow()
  items=(await run(read)).sectionItems!
  expect(items.map(i=>i.question.response)).toEqual(['0','1','2'])
  items=(await run(command('submit'))).sectionItems!
  items=(await run(command('grade'))).sectionItems!
  expect(published).toHaveLength(1)
  expect(db.prepare('SELECT * FROM attempts').all()).toHaveLength(1)
  expect(listSections(db,owner)).toMatchObject([{done:3,wrong:1},{done:0,scope:{kind:'unit',unitId:2}}])
  await run(command('retake'))
  expect(listSections(db,owner)).toMatchObject([{done:0,wrong:0},{done:0}])
  expect(store.page(owner,'page').questionRounds).toEqual([1,0])
  expect(db.prepare('SELECT * FROM answers WHERE confirmed=1').all()).toHaveLength(3)
  expect(db.prepare('SELECT * FROM workbook_question_sources ORDER BY page_id,question_index').all()).toEqual(sources)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('distinguishes whole-book assessments and unconfirmed scope without attributing them to lessons',()=>{
  const {db}=fixture()
  const rows=new WorkbookRows(db,()=>scan({lessons:[],title:'期末自测'}))
  rows.save(scan({id:'unknown',number:2,lessons:[],title:''}))
  rows.save(scan({id:'verified',number:3,lessons:['lesson'],title:'期末练习1'}))
  expect(listSections(db,owner)).toMatchObject([{scope:{kind:'whole',title:'期末自测'},lessons:[]},
    {scope:{kind:'lessons',lessons:['lesson']},total:2},{scope:{kind:'pending'},lessons:[]}])
  expect(db.prepare('SELECT * FROM attempts').all()).toHaveLength(0)
})

it('joins ordered reading and illustration scans without adding questions, answers or scope',async()=>{
  const {db,points}=fixture()
  const rows=new WorkbookRows(db,()=>scan())
  rows.insert(owner,{...book,id:'elsewhere'})
  for (const [id,number,workbookId] of [['story',2,'wb'],['map',3,'wb'],['foreign',1,'elsewhere']] as const) {
    rows.save(scan({id,number,workbookId,revision:1,questions:[],attributions:[],state:'photo'}))
  }
  const store=new WorkbookStore(db,{} as MistakeStore,points,rows)
  const b=textbook();b.book.id='math';b.book.subject='math'
  const run=(c:WorkbookCommand)=>store.command(owner,'session',c,[b])
  const attach=(pageIds:string[],revision=4)=>run({action:'materials',index:1,pageId:'page',revision,pageIds})
  const before=listSections(db,owner)
  expect((await attach(['map','story'])).page).toMatchObject({revision:5,materialPageIds:[[],['map','story']]})
  await expect(attach([])).rejects.toThrow('更新')
  for (const invalid of [['page'],['story','foreign'],['story','story'],['missing']]) await expect(attach(invalid,5)).rejects.toThrow()
  expect(listSections(db,owner)).toEqual(before)
  expect(rows.page(owner,'page')).toMatchObject({revision:5,materialPageIds:[[],['map','story']]})
  const section=before.find(s=>s.total===2)!
  const read=()=>rows.sectionItems(owner,'wb',section.id)
  expect(read().map(q=>q.materials.map(m=>m.number))).toEqual([[1],[1,3,2]])
  expect(read()[1]!.materials[1]).toMatchObject({photoId:'image',primary:false})
  db.exec('DELETE FROM workbook_photos')
  expect(read()[1]!.materials).toMatchObject([{photoId:null,primary:true},{photoId:null},{photoId:null}])
  expect(db.prepare('SELECT * FROM questions').all()).toHaveLength(2)
  expect(db.prepare('SELECT * FROM answers').all()).toHaveLength(0)
  expect((await attach([],5)).page?.materialPageIds).toBeUndefined()
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('grades just the submitted questions, then finishes the rest and starts a fresh round without leaving empty attempts',async()=>{
  const {db,points}=fixture()
  const rows=new WorkbookRows(db,()=>scan({indexHash:'a'.repeat(64)}))
  const store=new WorkbookStore(db,{} as MistakeStore,points,rows)
  const b=textbook();b.book.id='math';b.book.subject='math'
  const read={action:'section',sectionId:listSections(db,owner)[0]!.id,workbookId:'wb'} as const
  const run=(c:WorkbookCommand)=>store.command(owner,'session',c,[b])
  async function change(operation:'draft'|'submit'|'grade'|'retake',responses:string[]) {
    const current=(await run(read)).sectionItems!
    const items=current.map(({questionId,revision,question},i)=>({questionId,revision,response:responses[i]??question.response,judgment:'correct' as const}))
    return (await run({...read,action:'section-work',operation,items})).sectionItems!
  }
  await change('draft',['36',''])
  await change('submit',['36',''])
  expect(await change('grade',[])).toMatchObject([{phase:'complete'},{phase:'ready'}])
  const original=db.prepare('SELECT id,attempt_id,response FROM answers WHERE confirmed=1').get()
  await change('draft',['ignore','36'])
  await change('submit',['ignore','36'])
  expect(await change('grade',[])).toMatchObject([{phase:'complete'},{phase:'complete'}])
  expect(db.prepare('SELECT id,attempt_id,response FROM answers WHERE confirmed=1').all()).toContainEqual(original)
  expect(db.prepare('SELECT * FROM attempts').all()).toHaveLength(2)
  await change('retake',[])
  await change('submit',['36','36'])
  await change('grade',[])
  expect(db.prepare('SELECT * FROM attempts').all()).toHaveLength(3)
  expect(db.prepare('SELECT * FROM answers WHERE confirmed=1').all()).toHaveLength(4)
  expect(db.prepare('SELECT * FROM answers WHERE confirmed=0 AND judgment=\'blank\'').all()).toHaveLength(1)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('combines two independently saved drafts without leaving orphan activities',async()=>{
  const {db,points}=fixture()
  const draft=scan({state:'draft',indexHash:'a'.repeat(64)})
  const rows=new WorkbookRows(db,()=>draft)
  rows.save({...draft,id:'second-scan',number:2,revision:1})
  expect(db.prepare('SELECT status FROM attempts').all()).toHaveLength(2)
  const store=new WorkbookStore(db,{} as MistakeStore,points,rows)
  const b=textbook();b.book.id='math';b.book.subject='math'
  const sectionId=listSections(db,owner)[0]!.id
  const items=rows.sectionItems(owner,'wb',sectionId).map(({questionId,revision})=>({questionId,revision,response:'36'}))
  await store.command(owner,'session',{action:'section-work',operation:'submit',workbookId:'wb',sectionId,items},[b])
  expect(db.prepare('SELECT status FROM attempts').all()).toEqual([{status:'submitted'}])
  expect(db.prepare('SELECT count(*) n FROM answers').get()?.n).toBe(4)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})
