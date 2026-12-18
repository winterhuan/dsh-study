import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { knowledgeLinks } from '../../src/student/knowledge/links.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { parseWorkbook } from '../../src/student/workbooks/recognize.ts'
import { processWorkbook, workbookOrganized } from '../../src/student/workbooks/processing.ts'
import { isUnassignedAssessment } from '../../src/student/workbooks/intake-schema.ts'
import { workbookPhotoPath } from '../../src/student/mistakes/store.ts'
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

it('backfills capture metadata without changing existing workbook pages', async () => {
  const before = db.workbooks.page('term', p.id)
  db.close()
  const raw = new DatabaseSync(join(root, 'records.sqlite'))
  raw.exec('DELETE FROM workbook_assets; DELETE FROM workbook_intake;')
  raw.close()

  db = new StudentRecordStore(join(root, 'records.sqlite'), root)
  const listed = await call({ action:'list' })
  const after = db.workbooks.page('term', p.id)
  expect(after).toEqual(before)
  expect(db.workbooks.intake.get(after)).toMatchObject({ pageId:p.id, sourceId:p.sourceId, pageRevision:before.revision, preflight:null })
  expect(listed.intake?.[0]?.indexHash).toBe('')
  expect(db.workbooks.intake.captureOrder(after)).toMatchObject({ batchId:'legacy-wb', captureSeq:1, uploadedAt:null })
})

it('keeps local preflight page-isolated and retries unreadable originals', async () => {
  const bytes = await sharp({ create:{ width:32, height:32, channels:3, background:'#cc3344' } }).png().toBuffer()
  const added = (await call({ action:'upload', workbookId:'wb', number:2, data:bytes.toString('base64'), batchId:'second-batch', requestId:'second-photo', captureSeq:1 })).page!
  const duplicate = (await call({ action:'upload', workbookId:'wb', number:3, data:bytes.toString('base64'), batchId:'second-batch', requestId:'third-photo', captureSeq:2 })).page!
  const path = join(root, workbookPhotoPath(added.sourceId))
  const duplicatePath = join(root, workbookPhotoPath(duplicate.sourceId))
  await writeFile(path, Buffer.from('not an image'))
  await writeFile(duplicatePath, Buffer.from('not an image'))

  const first = await call({ action:'preflight', workbookId:'wb' })
  expect(first.intake?.find(item=>item.pageId===p.id)?.preflight?.warnings).not.toContain('unreadable')
  expect(first.intake?.find(item=>item.pageId===added.id)?.preflight?.warnings).toContain('unreadable')
  expect(first.intake?.find(item=>item.pageId===duplicate.id)?.preflight?.duplicateOf).toBe(added.id)

  await writeFile(path, bytes)
  await writeFile(duplicatePath, bytes)
  const retry = await call({ action:'preflight', workbookId:'wb' })
  expect(retry.intake?.find(item=>item.pageId===added.id)?.preflight?.warnings).not.toContain('unreadable')
  expect(retry.intake?.find(item=>item.pageId===duplicate.id)?.preflight?.duplicateOf).toBe(added.id)
})

it('requires review of local quality warnings and retains exact duplicate links', async () => {
  const checked = await call({ action:'preflight', workbookId:'wb' })
  const metadata = checked.intake!.find(item=>item.pageId===p.id)!
  expect(metadata.indexHash).toBe('')
  const organization = { role:'practice' as const, section:'main', printedPage:'1', title:'Fruit', lessons:['lesson'], duplicateOf:null, answerFor:[], handwriting:'none' as const, marks:'none' as const, issues:[], evidence:'Visible printed page number 1 and the fruit lesson heading.' }
  const save = (acceptIssues:string[], value=organization):WorkbookCommand => ({ action:'intake-save', pageId:p.id, revision:p.revision, intakeRevision:metadata.revision, organization:value, acceptIssues:acceptIssues as ('duplicate'|'number'|'gap'|'order'|'spread'|'quality'|'lesson'|'review'|'handwriting')[] })
  await expect(call(save([]))).rejects.toThrow('整理异常')
  const accepted = await call(save(['quality']))
  expect(accepted.intake?.[0]).toMatchObject({ approval:'manual', acceptedIssues:['quality'], pageRevision:2 })
  expect(accepted.intake?.[0]?.indexHash).toBe(b.index!.review.candidateSha256)

  const original = await db.workbooks.image(p, p.sourceId)
  const duplicate = (await call({ action:'upload', workbookId:'wb', number:2, data:original.bytes.toString('base64'), batchId:'duplicate-batch', requestId:'duplicate-photo', captureSeq:1 })).page!
  const duplicateCheck = await call({ action:'preflight', workbookId:'wb' })
  const duplicateMetadata = duplicateCheck.intake!.find(item=>item.pageId===duplicate.id)!
  expect(duplicateMetadata.preflight?.duplicateOf).toBe(p.id)
  const duplicateOrganization = { ...organization, printedPage:'1', duplicateOf:p.id, issues:['duplicate' as const], evidence:'Every printed mark matches the first photo.' }
  const duplicateSave:WorkbookCommand = { action:'intake-save', pageId:duplicate.id, revision:duplicate.revision, intakeRevision:duplicateMetadata.revision, organization:duplicateOrganization, acceptIssues:['quality','duplicate'] }
  await expect(call({ ...duplicateSave, organization:{ ...duplicateOrganization, duplicateOf:null }, acceptIssues:['quality','duplicate'] })).rejects.toThrow('完全重复照片')
  const savedDuplicate = await call(duplicateSave)
  expect(savedDuplicate.intake?.[0]).toMatchObject({ approval:'manual', acceptedIssues:['quality','duplicate'] })
})

it('Jev verifies clean organization and stores the organized page revision', async () => {
  const bytes = await sharp({ create:{ width:800, height:1000, channels:3, background:'#dddddd' } }).png().toBuffer()
  const page = (await call({ action:'upload', workbookId:'wb', number:2, data:bytes.toString('base64'), batchId:'clean-batch', requestId:'clean-photo', captureSeq:1 })).page!
  const checked = await call({ action:'preflight', workbookId:'wb' })
  expect(checked.intake?.find(item=>item.pageId===page.id)?.preflight?.warnings).toEqual([])
  const job = { id:'organize-clean', workbookId:'wb', owner:'term', sessionId:'session', kind:'organize' as const, state:'queued' as const, model:{provider:'fixture',model:'vision'}, indexHash:b.index!.review.candidateSha256, retryUncertain:false, createdAt:Date.now(), message:'', items:[{pageId:page.id,revision:page.revision,phase:'queued' as const,message:''}] }
  db.workbooks.intake.saveJob(job)
  const organization = { role:'practice' as const, section:'main', printedPage:'1', title:'Fruit', lessons:['lesson'], duplicateOf:null, answerFor:[], handwriting:'none' as const, marks:'none' as const, issues:[], evidence:'Visible printed page number 1 and the fruit lesson heading.' }
  await processWorkbook({
    store:db.workbooks, job, signal:new AbortController().signal, book:async()=>b, commit:async action=>action(),
    scan:async pages=>pages.map(item=>({pageId:item.id,...organization})),
    transcribe:async()=>{ throw new Error('unexpected transcription') },
    review:async request=>{
      const keys=Object.keys(request.questions)
      return keys.includes('supported')
        ?{id:'c'.repeat(64),scores:{supported:1,unsupported:0}}
        :{id:'d'.repeat(64),scores:Object.fromEntries(keys.map(key=>[key,1]))}
    },
    adjudicate:async()=>{ throw new Error('unexpected independent review') },
  })
  const organized=db.workbooks.page('term',page.id)
  expect(db.workbooks.intake.get(organized)).toMatchObject({approval:'jev',pageRevision:organized.revision,indexHash:b.index!.review.candidateSha256})
  expect(organized.lessons).toEqual(['lesson'])
  expect(db.workbooks.intake.jobs('term').find(item=>item.id===job.id)).toMatchObject({state:'idle',items:[{phase:'done',revision:organized.revision}]})
})

it('organizes a midterm assessment without inventing a lesson link', async () => {
  const bytes = await sharp({ create:{ width:800, height:1000, channels:3, background:'#ddeedd' } }).png().toBuffer()
  const page = (await call({ action:'upload', workbookId:'wb', number:2, data:bytes.toString('base64'), batchId:'assessment-batch', requestId:'assessment-photo', captureSeq:1 })).page!
  const checked = await call({ action:'preflight', workbookId:'wb' })
  const job = { id:'organize-assessment', workbookId:'wb', owner:'term', sessionId:'session', kind:'organize' as const, state:'queued' as const, model:{provider:'fixture',model:'vision'}, indexHash:b.index!.review.candidateSha256, retryUncertain:false, createdAt:Date.now(), message:'', items:[{pageId:page.id,revision:page.revision,phase:'queued' as const,message:''}] }
  db.workbooks.intake.saveJob(job)
  const organization = { role:'test' as const, section:'main', printedPage:'1', title:'Mid-term Assessment', lessons:[], duplicateOf:null, answerFor:[], handwriting:'none' as const, marks:'none' as const, issues:['lesson' as const], evidence:'The printed title identifies this as a midterm assessment; no single lesson is indicated.' }
  await processWorkbook({
    store:db.workbooks, job, signal:new AbortController().signal, book:async()=>b, commit:async action=>action(),
    scan:async pages=>pages.map(item=>({pageId:item.id,...organization})), transcribe:async()=>{throw new Error('unexpected transcription')},
    review:async request=>{
      const keys=Object.keys(request.questions)
      return keys.includes('supported')?{id:'g'.repeat(64),scores:{supported:1,unsupported:0}}:{id:'h'.repeat(64),scores:Object.fromEntries(keys.map(key=>[key,1]))}
    },
    adjudicate:async()=>{throw new Error('unexpected independent review')},
  })
  const organized=db.workbooks.page('term',page.id), record=db.workbooks.intake.get(organized)
  expect(isUnassignedAssessment(organization)).toBe(true)
  expect(isUnassignedAssessment({...organization,title:'Unit exercise 3'})).toBe(false)
  expect(record).toMatchObject({approval:'jev',pageRevision:organized.revision,indexHash:b.index!.review.candidateSha256})
  expect(organized).toMatchObject({lessons:[],title:'Mid-term Assessment'})
  expect(workbookOrganized(db.workbooks,organized,b.index!.review.candidateSha256)).toBe(true)
  expect(db.workbooks.intake.problems([organized],b.index!.review.candidateSha256).map(problem=>problem.kind)).toEqual([])
  expect(checked.intake?.find(item=>item.pageId===page.id)?.preflight?.warnings).toEqual([])
})

it('never Jev-releases an exact duplicate omitted by the organization model', async () => {
  const original=await db.workbooks.image(p,p.sourceId)
  const duplicate=(await call({action:'upload',workbookId:'wb',number:2,data:original.bytes.toString('base64'),batchId:'duplicate-batch',requestId:'duplicate-photo',captureSeq:1})).page!
  const checked=await call({action:'preflight',workbookId:'wb'})
  expect(checked.intake?.find(item=>item.pageId===duplicate.id)?.preflight?.duplicateOf).toBe(p.id)
  const job={id:'organize-duplicate',workbookId:'wb',owner:'term',sessionId:'session',kind:'organize' as const,state:'queued' as const,model:{provider:'fixture',model:'vision'},indexHash:b.index!.review.candidateSha256,retryUncertain:false,createdAt:Date.now(),message:'',items:[{pageId:duplicate.id,revision:duplicate.revision,phase:'queued' as const,message:''}]}
  db.workbooks.intake.saveJob(job)
  const organization={role:'practice' as const,section:'main',printedPage:'1',title:'Fruit',lessons:['lesson'],duplicateOf:null,answerFor:[],handwriting:'none' as const,marks:'none' as const,issues:[],evidence:'The visible page resembles another page.'}
  await processWorkbook({
    store:db.workbooks,job,signal:new AbortController().signal,book:async()=>b,commit:async action=>action(),
    scan:async pages=>pages.map(item=>({pageId:item.id,...organization})),transcribe:async()=>{throw new Error('unexpected transcription')},
    review:async request=>{
      const keys=Object.keys(request.questions)
      return keys.includes('supported')?{id:'e'.repeat(64),scores:{supported:1,unsupported:0}}:{id:'f'.repeat(64),scores:Object.fromEntries(keys.map(key=>[key,1]))}
    },
    adjudicate:async()=>{throw new Error('unexpected independent review')},
  })
  const record=db.workbooks.intake.get(db.workbooks.page('term',duplicate.id))
  expect(record).toMatchObject({approval:'pending',organization:{duplicateOf:p.id}})
  expect(record.organization?.issues).toContain('duplicate')
  expect(db.workbooks.intake.problems([p,duplicate],b.index!.review.candidateSha256).some(problem=>problem.kind==='duplicate'&&problem.pageIds.includes(duplicate.id))).toBe(true)
})

it('delivers durable phone retake requests and resolves them only after the matching upload', async () => {
  const requested=await call({action:'recapture-create',workbookId:'wb',kind:'quality',pageIds:[p.id],detail:'The photo is too blurry to read.'})
  const task=requested.recaptures![0]!
  expect(task).toMatchObject({kind:'replace',pageId:p.id,role:'work',number:1,reason:'quality'})
  expect((await call({action:'list'})).recaptures).toEqual([task])
  const photo=(await sharp({create:{width:12,height:12,channels:3,background:'#55aa99'}}).png().toBuffer()).toString('base64')
  const replacement=await call({action:'append',pageId:p.id,revision:p.revision,role:'work',data:photo,batchId:'retake-batch',requestId:'retake-request',captureSeq:1,recaptureId:task.id})
  expect(replacement.page?.photos).toHaveLength(2)
  expect(replacement.page?.sourceId).not.toBe(p.sourceId)
  expect((await call({action:'list'})).recaptures).toEqual([])
  const retry=await call({action:'append',pageId:p.id,revision:p.revision,role:'work',data:photo,batchId:'retake-batch',requestId:'retake-request',captureSeq:1,recaptureId:task.id})
  expect(retry.page?.id).toBe(p.id)
})

it('expands a missing-page range across ordered, idempotent phone capture tasks', async () => {
  const created=await call({action:'recapture-create',workbookId:'wb',kind:'gap',pageIds:[p.id],detail:'main: 2-3'})
  expect(created.recaptures?.map(task=>task.number)).toEqual([2,3])
  const original=(await db.workbooks.image(p,p.sourceId)).bytes.toString('base64')
  const first=created.recaptures![0]!
  const added=await call({action:'upload',workbookId:'wb',number:2,data:original,batchId:'gap-batch',requestId:'gap-page-2',captureSeq:1,recaptureId:first.id})
  expect(added.page?.number).toBe(2)
  expect((await call({action:'list'})).recaptures?.map(task=>task.number)).toEqual([3])
  await call({action:'upload',workbookId:'wb',number:2,data:original,batchId:'gap-batch',requestId:'gap-page-2',captureSeq:1,recaptureId:first.id})
  expect((await call({action:'list'})).recaptures?.map(task=>task.number)).toEqual([3])
})

it('splits a reviewed spread into idempotent derived crops without changing the source', async () => {
  const bytes=await sharp({create:{width:1200,height:600,channels:3,background:'#fff'}}).png().toBuffer()
  const spread=(await call({action:'upload',workbookId:'wb',number:2,data:bytes.toString('base64')})).page!
  const checked=await call({action:'preflight',workbookId:'wb'})
  const metadata=checked.intake!.find(item=>item.pageId===spread.id)!
  const organization={role:'spread' as const,section:'main',printedPage:'',title:'Folded spread',lessons:[],duplicateOf:null,answerFor:[],handwriting:'none' as const,marks:'none' as const,issues:['spread' as const],evidence:'A left and a right printed page are visible in one photograph.'}
  await call({action:'intake-save',pageId:spread.id,revision:spread.revision,intakeRevision:metadata.revision,organization,acceptIssues:['spread',...(metadata.preflight?.warnings.length?['quality' as const]:[])]})
  const reviewed=db.workbooks.page('term',spread.id), intake=db.workbooks.intake.get(reviewed)
  const source=(await db.workbooks.image(reviewed,reviewed.sourceId)).bytes
  const command={action:'split-spread' as const,pageId:reviewed.id,revision:reviewed.revision,intakeRevision:intake.revision,axis:'vertical' as const}
  const split=await call(command)
  expect(split.splitPages).toHaveLength(2)
  expect(split.splitPages?.map(page=>page.number)).toEqual([3,4])
  expect((await db.workbooks.image(reviewed,reviewed.sourceId)).bytes).toEqual(source)
  for(const item of split.splitPages!){
    const child=db.workbooks.page('term',item.id)
    const crop=await db.workbooks.image(child,child.sourceId)
    const metadata=await sharp(crop.bytes).metadata()
    expect(metadata.width).toBe(600)
    expect(metadata.height).toBe(600)
    expect(db.workbooks.intake.captureOrder(child)).toMatchObject({batchId:`split-${reviewed.id}`})
  }
  expect((await call(command)).splitPages?.map(page=>page.id)).toEqual(split.splitPages?.map(page=>page.id))
  await expect(call({...command,axis:'horizontal'})).rejects.toThrow('本页已拆分')
})

it('automatically releases a blank transcription only after Jev review', async () => {
  const checked = await call({ action:'preflight', workbookId:'wb' })
  const metadata = checked.intake!.find(item=>item.pageId===p.id)!
  const organization = { role:'practice' as const, section:'main', printedPage:'1', title:'Fruit', lessons:['lesson'], duplicateOf:null, answerFor:[], handwriting:'none' as const, marks:'none' as const, issues:[], evidence:'Visible printed page number 1 and the fruit lesson heading.' }
  await call({ action:'intake-save', pageId:p.id, revision:p.revision, intakeRevision:metadata.revision, organization, acceptIssues:['quality'] })
  const prepared = db.workbooks.page('term',p.id)
  const job = { id:'job-1', workbookId:'wb', owner:'term', sessionId:'session', kind:'transcribe' as const, state:'queued' as const, model:{provider:'fixture',model:'vision'}, indexHash:b.index!.review.candidateSha256, retryUncertain:false, createdAt:Date.now(), message:'', items:[{pageId:p.id,revision:prepared.revision,phase:'queued' as const,message:''}] }
  db.workbooks.intake.saveJob(job)
  let reviewCalls = 0
  await processWorkbook({
    store:db.workbooks, job, signal:new AbortController().signal, book:async()=>b, commit:async action=>action(), scan:async()=>[],
    transcribe:async page=>({ title:page.title, lessons:page.lessons, indexHash:page.indexHash, questions:[{number:'1',prompt:'Choose a fruit.',response:'',reference:'',status:'blank',teacher:'none'}] }),
    review:async request=>{
      reviewCalls++
      return { id:'a'.repeat(64), scores:Object.fromEntries(Object.keys(request.questions).map(key=>[key,key==='unsupported'?0:1])) }
    },
    adjudicate:async()=>{ throw new Error('unexpected independent review') },
  })
  expect(reviewCalls).toBe(2)
  expect(db.workbooks.page('term',p.id).state).toBe('ready')
  expect(db.workbooks.evidence('term')).toEqual([])
  expect(db.workbooks.intake.jobs('term').find(item=>item.id==='job-1')?.state).toBe('idle')
})
