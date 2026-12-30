import {SessionId} from '@deepseek-ai/dsh-session'
import {historySummary} from '../../src/student/profile/history.ts'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {expect,it,onTestFinished} from 'vitest'
import {StudentRecordStore} from '../../src/student/records/store.ts'
import type {BankCommand,BankFilter} from '../../src/student/bank/schema.ts'

function fixture() {
  const dir=mkdtempSync(join(tmpdir(),'study-bank-')),file=join(dir,'records.sqlite')
  let store=new StudentRecordStore(file,dir)
  const db=new DatabaseSync(file,{readOnly:true}),owner=JSON.stringify(store.courseOwner())
  onTestFinished(()=>{db.close();store.close();rmSync(dir,{recursive:true,force:true})})
  const call=(c:BankCommand)=>store.bank.command(owner,'session',c)
  const list=(filter:BankFilter={})=>{
    const result=call({action:'list',filter})
    if (result.kind!=='list') throw new Error('list')
    return result
  }
  const add=(stem:string,reference:string,pointIds:string[]=[],variantOf?:string)=>{
    const result=call({action:'add',subject:'math',type:'fill',stem,reference,explanation:'',pointIds,variantOf})
    if (result.kind!=='saved') throw new Error('save')
    return result.questionIds[0]!
  }
  const activity=(c:BankCommand)=>{
    const result=call(c)
    if (result.kind!=='activity') throw new Error('activity')
    return result.activity
  }
  const reopen=()=>{store.close();store=new StudentRecordStore(file,dir);store.verifyIntegrity()}
  return {get store(){return store},call,list,add,activity,db,owner,reopen}
}

it('keeps candidates out of evidence and rolls back a stale batch of explicit decisions',()=>{
  const f=fixture(), point=f.store.knowledgePoints.getOrCreate(f.owner,'math','两位数不进位加法')
  const a=f.add('42+17=','59'),b=f.add('42+17=','59')
  expect(a).not.toBe(b)
  expect(f.list({source:'suggested'}).total).toBe(2)
  expect(f.list({pointId:point.id}).questions).toHaveLength(0)
  expect(f.list({source:'manual',search:'42'}).questions[0]).toMatchObject({candidates:[{id:point.id}],points:[],status:'pending'})
  const first={id:a,status:'linked' as const,revision:1,pointIds:[point.id],newPoints:['数位对齐']}
  expect(()=>f.call({action:'review',decisions:[first,{id:b,revision:10,status:'no-match',pointIds:[]}]})).toThrow('刷新')
  expect(f.list().points).toHaveLength(1)
  expect(f.list({status:'pending'}).total).toBe(2)
  f.call({action:'review',decisions:[first,{id:b,revision:1,status:'no-match',pointIds:[]}]})
  expect(f.list({source:'suggested'}).total).toBe(0)
  expect(f.list({pointId:point.id}).total).toBe(1)
  expect(f.list({status:'no-match'}).questions[0]!.id).toBe(b)
  expect(f.store.bank.command('another','other',{action:'list',filter:{}})).toMatchObject({total:0,points:[]})
  const foreign=f.store.knowledgePoints.getOrCreate('another','math','Own')
  expect(()=>f.add('42+17=','59',[foreign.id])).toThrow()
  expect(f.list().total).toBe(2)
  f.reopen()
  expect(f.list({questionIds:[a]}).questions[0]!.points).toHaveLength(2)
})

it('resumes one activity, counts each real answer once, regrades in place, and keeps a separate correction and retry',()=>{
  const f=fixture(),first=f.store.knowledgePoints.getOrCreate(f.owner,'math','加法'),second=f.store.knowledgePoints.getOrCreate(f.owner,'math','数位对齐')
  const a=f.add('45+12','57',[first.id,second.id]), b=f.add('7+2','9'), c=f.add('9+1','10')
  const start={action:'start' as const,requestId:'try1',source:'targeted' as const,questionIds:[a,b,c]}
  const attempt=f.activity(start),[one,two]=attempt.items,attemptId=attempt.id
  expect(f.activity(start).id).toBe(attemptId)
  expect(()=>f.activity({...start,questionIds:[b]})).toThrow()
  expect(attempt.items[0]!.reference).toBeNull()
  const pause=f.activity({action:'save',attemptId,revision:1,responses:[{answerId:one!.answerId,response:'65'}],pause:true})
  f.reopen()
  expect(f.activity({action:'open',attemptId})).toEqual(pause)
  expect(()=>f.store.bank.command('other','s',{action:'open',attemptId})).toThrow()
  const submitted=f.activity({action:'submit',attemptId,revision:pause.revision,responses:[{answerId:two!.answerId,response:'9'}]})
  expect(submitted.items.map(i=>i.judgment)).toEqual(['pending','correct','blank'])
  expect(f.store.mistakes.questions()).toHaveLength(0)
  const grade=(revision:number,judgment:'correct'|'partial'|'wrong')=>f.activity({action:'grade',attemptId,revision,grades:[{answerId:one!.answerId,judgment}]})
  const marked=grade(submitted.revision,'partial')
  expect(marked.score).toBe(1.5)
  const [mistake]=f.store.mistakes.questionsWithRevision(),mistakeId=mistake!.question.id
  const edited={...mistake!.question,note:'check steps',errorReason:'carry'}
  f.store.mistakes.write('question/'+mistakeId,mistake!.revision,'notes',edited,()=>edited)
  expect(f.store.graph({action:'mistake',mistakeId}).mistakePointIds).toEqual([first.id,second.id])
  expect(f.list({source:'weak'}).total).toBe(1)
  expect(()=>grade(submitted.revision,'wrong')).toThrow()
  const correct=grade(marked.revision,'correct')
  expect(f.store.mistakes.questions()).toEqual([])
  grade(correct.revision,'wrong')
  expect(f.store.mistakes.questions()[0]).toMatchObject({id:mistakeId,note:'check steps',errorReason:'carry'})
  expect(f.db.prepare('SELECT count(*) n FROM answers').get()!.n).toBe(3)
  expect(f.db.prepare('SELECT judgment FROM answer_grade_history ORDER BY revision').all().map(r=>r.judgment)).toEqual(['partial','correct'])
  const retry=f.activity({action:'start',source:'correction',requestId:'correct',questionIds:[a],mistakeIds:[mistakeId]})
  f.activity({action:'submit',attemptId:retry.id,revision:retry.revision,responses:[{answerId:retry.items[0]!.answerId,response:'57'}]})
  expect(f.db.prepare('SELECT status FROM mistakes').get()!.status).toBe('corrected')
  const next=f.activity({action:'start',source:'redo',requestId:'again',questionIds:[a]})
  const wrong=f.activity({action:'submit',attemptId:next.id,revision:next.revision,responses:[{answerId:next.items[0]!.answerId,response:'12'}]})
  f.activity({action:'grade',attemptId:next.id,revision:wrong.revision,grades:[{answerId:next.items[0]!.answerId,judgment:'wrong'}]})
  expect(f.store.mistakes.questions()).toHaveLength(2)
  const row=f.list({mistakeId}).questions[0]!
  expect(row.answers.map(a=>a.response)).toEqual(['12','57','65'])
  expect(f.store.graph({action:'browse'}).nodes).toMatchObject([{correct:1,wrong:2},{correct:1,wrong:2}])
  const evidence=()=>f.store.answerEvidence(SessionId('session'),[])
  const scoped=(pointId:string,subject='math')=>historySummary(f.store.scopedEvidence(evidence(),[],{pointId,subject}),Date.now())
  expect(scoped(second.id)).toMatchObject({total:3,correct:1,wrong:2})
  expect(scoped(first.id,'english').total).toBe(0)
  f.call({action:'review',decisions:[{id:a,revision:row.revision,status:'linked',pointIds:[first.id]}]})
  expect(scoped(second.id).total).toBe(0)
  expect(scoped(first.id).total).toBe(3)
  const old=evidence()
  f.call({action:'review',decisions:[{id:a,revision:row.revision+1,status:'pending',pointIds:[]}]})
  expect(f.store.scopedEvidence(f.store.answerEvidence(SessionId('session'),old),[],{pointId:first.id})).toHaveLength(0)
  expect(f.store.graph({action:'browse',pointId:second.id}).focus!.questions).toEqual([])
  expect(f.db.prepare('SELECT count(*) n FROM attempts WHERE paper_id IS NULL AND workbook_section_id IS NULL').get()!.n).toBe(3)
  expect(f.list({source:'mistakes'}).total).toBe(1)
  f.reopen()
})

it('reuses bank IDs across papers, uses current answers, and preserves unkeyed questions for review',()=>{
  const f=fixture(), a=f.add('One','1'),b=f.add('Explain',''),v=f.add('Two','2',[],a)
  const create={action:'paper' as const,mode:'online' as const,title:'Quiz',requestId:'build',questionIds:[a,b]}
  const draft=f.call(create)
  if (draft.kind!=='paper') throw new Error('draft')
  expect(f.call(create)).toEqual(draft)
  const {learnerId,termId}=f.store.courseOwner()
  const receipt=f.store.exams.getVersion(draft.versionId,f.owner)
  expect(receipt.version.questions.map(q=>q.bankQuestionId)).toEqual([a,b])
  expect(receipt.version.questions[1]).toMatchObject({kind:'short-answer',acceptedAnswers:[]})
  f.store.exams.command(f.owner,learnerId,termId,'session','session',{action:'seal',paperId:draft.paperId,versionId:draft.versionId,requestId:'seal',revision:receipt.revision})
  f.call({action:'edit',id:a,revision:1,stem:'Changed',reference:'3',explanation:'',type:'fill'})
  expect(f.store.exams.getVersion(draft.versionId,f.owner).version.questions[0]).toMatchObject({prompt:'Changed',acceptedAnswers:['3']})
  expect(f.list({paperId:draft.paperId}).total).toBe(2)
  expect(f.list().total).toBe(3)
  expect(f.db.prepare('SELECT variant_of FROM questions WHERE id=?').get(v)!.variant_of).toBe(a)
  expect(f.db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('keeps unknown first answers null, rejects cross-term submissions and never recreates a corrected answer on retry',()=>{
  const f=fixture(), record={action:'record' as const,operationId:'past',subject:'math' as const,date:'',stem:'17 - 9',reference:'8',answer:null,correction:'8',judgment:'wrong' as const,note:'',errorReason:'regrouping'}
  const first=f.store.mistakes.record(record)
  expect(first.record).toMatchObject({source:'standalone',status:'active',reviewStatus:'pending',points:[]})
  expect(first.value).toMatchObject({responseEvidence:{firstResponse:null,correctedResponse:'8',firstResponseStatus:'not-recorded'}})
  expect(f.db.prepare('SELECT a.response,a.answered_at,a.corrected_response,t.paper_id,t.workbook_section_id FROM answers a JOIN attempts t ON t.id=a.attempt_id').all()).toEqual([{response:null,answered_at:null,corrected_response:'8',paper_id:null,workbook_section_id:null}])
  expect(f.db.prepare('SELECT COUNT(*) AS n FROM papers').get()?.n).toBe(0)
  if(!first.value||!('stem' in first.value)) throw new Error('expected a question')
  const amended={...first.value,note:'keep the correction'}
  const saved=f.store.mistakes.write(first.key,first.revision,'note',amended,()=>amended)
  f.reopen()
  expect(f.store.mistakes.record(record)).toEqual(saved)
  expect(()=>f.store.mistakes.record({...record,answer:'3'})).toThrow()
  expect(f.db.prepare('SELECT count(*) AS n FROM answers').get()?.n).toBe(1)
  const id=f.add('6 + 5','11')
  const foreign=JSON.stringify({...f.store.courseOwner(),termId:'summer'})
  expect(()=>f.store.bank.command(foreign,'session',{action:'start',source:'targeted',requestId:'x',questionIds:[id]})).toThrow()
  expect(f.db.prepare('SELECT count(*) AS n FROM attempts').get()?.n).toBe(1)
})

it('publishes both wrong answers on point review, rename and merge, preserves receipts and rolls back a conflicting batch',()=>{
  const f=fixture(), first=f.store.knowledgePoints.getOrCreate(f.owner,'math','同位相加'),second=f.store.knowledgePoints.getOrCreate(f.owner,'math','数位对齐')
  const id=f.add('25+16=','41')
  function wrong(requestId:string){
    const a=f.activity({action:'start',requestId,source:'targeted',questionIds:[id]}),answerId=a.items[0]!.answerId
    const review=f.activity({action:'submit',attemptId:a.id,revision:a.revision,responses:[{answerId,response:'31'}]})
    f.activity({action:'grade',attemptId:a.id,revision:review.revision,grades:[{answerId,judgment:'wrong'}]})
    return answerId
  }
  const answerIds=[wrong('one'),wrong('two')]
  const before=f.store.mistakes.changes(0), original=before.rows.filter(r=>r.record)
  expect(original.map(r=>r.record!.answerId)).toEqual(answerIds)
  const decision={id,revision:1,status:'linked' as const,pointIds:[first.id]}
  expect(()=>f.call({action:'review',decisions:[decision,{...decision,id:'nonexistent'}]})).toThrow()
  expect(f.store.mistakes.changes(before.cursor).rows).toHaveLength(0)
  let cursor=before.cursor
  const changed=(point:string,name:string)=>{
    const next=f.store.mistakes.changes(cursor)
    expect(next.rows.map(r=>r.revision)).toEqual([cursor+1,cursor+2])
    expect(next.rows.map(r=>r.record!.answerId).sort()).toEqual([...answerIds].sort())
    for(const row of next.rows){
      expect(row.operationId).toBe(original.find(r=>r.key===row.key)?.operationId)
      expect(row.record?.points).toMatchObject([{id:point,name}])
      const entry=f.store.mistakes.questionsWithRevision().find(e=>'question/'+e.question.id===row.key)!
      expect(entry.equivalentRevisions).toContain(original.find(r=>r.key===row.key)!.revision)
    }
    cursor=next.cursor
  }
  f.call({action:'review',decisions:[decision]});changed(first.id,first.name)
  f.store.graph({action:'edit',pointId:first.id,details:{name:'竖式对齐',definition:'',example:'',explanation:''}});changed(first.id,'竖式对齐')
  f.store.graph({action:'merge',aliasId:first.id,pointId:second.id});changed(second.id,second.name)
  f.reopen()
  expect(f.store.mistakes.changes(cursor).rows).toEqual([])
  expect(f.list({pointId:second.id}).questions[0]!.answers).toHaveLength(2)
  expect(f.db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})
