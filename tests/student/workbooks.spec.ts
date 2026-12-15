import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { knowledgeLinks } from '../../src/student/knowledge/links.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { parseWorkbook } from '../../src/student/workbooks/recognize.ts'
import type { WorkbookCommand, WorkbookPage, WorkbookQuestion } from '../../src/student/workbooks/schema.ts'
import { book } from './english-p1-fixtures.ts'

let root: string, db: StudentRecordStore, p: WorkbookPage
const b=book()
b.index!.lessons.push({...b.index!.lessons[0]!,id:'second',title:'More fruit'})
const call=(c:WorkbookCommand)=>db.workbooks.command('term','session',c,[b])
const save=(page:WorkbookPage,questions:WorkbookQuestion[],confirm=true): WorkbookCommand=>({
  action:'save',pageId:page.id,revision:page.revision,number:page.number,title:'Fruit',date:'',indexHash:'a'.repeat(64),lessons:['lesson','second'],questions,confirm,
})
const samples=():WorkbookQuestion[]=>['apple','bananna','pear','',''].map((response,i)=>({
  number:String(i+1),prompt:'Fruit '+i,reference:i===1?'banana':response,teacher:'none',response,status:!response?'blank':i===1?'wrong':'correct',
}))
beforeEach(async()=>{
  root=await mkdtemp(join(tmpdir(),'study-workbook-'))
  db=new StudentRecordStore(join(root,'records.sqlite'),root)
  await call({action:'create',bookId:'english',id:'wb',title:'Fruit'})
  const data=(await sharp({create:{width:10,height:10,channels:3,background:'#fff'}}).png().toBuffer()).toString('base64')
  p=(await call({action:'upload',workbookId:'wb',number:1,data})).page!
})
afterEach(async()=>{db?.close();await rm(root,{recursive:true,force:true})})

it('continues only blanks after restart, linking the original image to one mistake across two lessons',async()=>{
  expect(db.workbooks.evidence('term')).toEqual([])
  const op=save(p,samples())
  const first=(await call(op)).page!
  expect(first.state).toBe('ready')
  expect(first.results).toHaveLength(3)
  expect(first.results[0]!.at).toBeNull()
  await expect(call(op)).rejects.toThrow()
  db.close()
  db=new StudentRecordStore(join(root,'records.sqlite'),root)
  const draft=(await call({action:'answer',pageId:p.id,revision:first.revision,answers:['overwrite','','','orange',''],submit:false})).page!
  expect(draft.questions[0]!.response).toBe('apple')
  const review=(await call({action:'answer',pageId:p.id,revision:draft.revision,answers:['','','','orange','melon'],submit:true})).page!
  const final=(await call(save(review,review.questions.map(q=>q.status==='pending'?{...q,status:'correct'}:q)))).page!
  expect(final.state).toBe('complete')
  const evidence=db.workbooks.evidence('term')
  expect(evidence).toHaveLength(5)
  expect(evidence.filter(e=>e.outcome==='correct')).toHaveLength(4)
  expect(evidence.filter(e=>e.at===null)).toHaveLength(3)
  expect(db.mistakes.questions()).toHaveLength(1)
  const mistake=db.mistakes.questions()[0]!
  expect(mistake.links.map(l=>l.lessonId)).toEqual(['lesson','second'])
  const catalogLinks=knowledgeLinks([b])
  expect(catalogLinks).toContainEqual(mistake.links[0])
  expect((await db.mistakes.imageAsync(mistake.batchId,mistake.regions[0]!.pageId)).bytes).toEqual((await db.workbooks.image(p,p.sourceId)).bytes)
  const next=(await call({action:'retake',pageId:p.id,revision:final.revision})).page!
  expect(next.questions.every(q=>!q.response)).toBe(true)
  expect(next.results).toHaveLength(5)
})
it('blocks stale recognition, foreign owners and unresolved marks without publishing anything',async()=>{
  const draft=(await call(save(p,samples(),false))).page!
  expect(()=>db.workbooks.candidate('term',p.id,1,draft)).toThrow()
  expect(()=>db.workbooks.page('other',p.id)).toThrow()
  await expect(call({...save(draft,samples()),indexHash:'b'.repeat(64)} as WorkbookCommand)).rejects.toThrow()
  for(const status of ['wrong','unclear','pending'] as const){
    const invalid=samples()
    invalid[4]!.status=status
    await expect(call(save(draft,invalid))).rejects.toThrow()
  }
  expect(db.workbooks.evidence('term')).toHaveLength(0)
  expect(db.mistakes.questions()).toHaveLength(0)
})
it('keeps teacher marks and handwriting separate and discards invented keys and foreign links',()=>{
  const parsed=parseWorkbook({title:'Fruit',lessons:['other','lesson'],questions:[
    {number:'1',prompt:'Fruit',response:'bananna',reference:'banana',teacher:'wrong',visibility:'readable'},
    {number:'2',prompt:'Fruit',response:'',reference:'',teacher:'none',visibility:'unclear'},
  ]},b,false)
  expect(parsed.lessons).toEqual(['lesson'])
  expect(parsed.questions[0]).toMatchObject({response:'bananna',reference:'',teacher:'wrong',status:'pending'})
  expect(parsed.questions[1]!.status).toBe('unclear')
  expect(db.workbooks.candidate('term',p.id,1,parsed).page.state).toBe('edit')
})
