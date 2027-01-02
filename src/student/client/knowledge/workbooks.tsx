import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudentSessionId, WorkbookCommand, WorkbookPage, WorkbookQuestion, WorkbookReply, WorkbookSummary, WorkbookPaperReply, WorkbookPaperRequest } from '../../types.ts'
import type { KnowledgeBook } from '../../knowledge/schema.ts'
import type { WorkbookIssue, WorkbookJob, WorkbookOrganization, WorkbookPlan } from '../../workbooks/intake-schema.ts'
import { useProgressiveList } from '../use-progressive-list.ts'
import { readFileAsBase64 } from '../client-utils.tsx'
import type { Translate } from './copy.ts'
import css from './workbooks.module.css'
import { KnowledgePointReview } from './workbook-review.tsx'
import { AssignMaterials } from './materials.tsx'
import { AssignQuestions, SectionPractice } from './workbook-sections.tsx'
import { questionRound, settled, type WorkbookSection, type SectionItem } from '../../workbooks/schema.ts'
import { isUnassignedAssessment } from '../../workbooks/intake-schema.ts'

/** Session-scoped calls use the existing student remote boundary. */
export type WorkbookAction = (id: StudentSessionId, command: WorkbookCommand, signal: AbortSignal) => Promise<WorkbookReply>
interface Props {
  books: KnowledgeBook[]
  sessionId: StudentSessionId
  t: Translate
  workbook: WorkbookAction
  openWorkbookPaper?: ((sessionId: StudentSessionId, request: WorkbookPaperRequest) => Promise<WorkbookPaperReply>) | undefined
  lessonId?: string
  audio?: ReactNode
  mistakes?: ReactNode
  manage?: () => void
  notify?: ((message:string, success:boolean)=>void) | undefined
  onRefresh?: () => void
}

const labels = {correct:'wbCorrect', wrong:'wbWrong',partial:'wbPartlyCorrect', pending:'wbPending', unclear:'wbUnclear', blank:'wbBlank', none:'wbNone'} as const
type CopyKey=Parameters<Translate>[0]
const progress = (t:Translate,d:number,n:number,w:number) => t('wbProgress').replace('{d}',String(d)).replace('{n}',String(n)).replace('{w}',String(w))
const states = { photo:'wbPhotoOnly', edit:'wbNext', review:'wbNext', draft:'wbContinuing', ready:'wbStateReady', complete:'wbDone' } as const
const maxSize = 20 * 1024 * 1024
const types = 'image/jpeg,image/png,image/webp'
function image(file: File, t: Translate): Promise<string> {
  if (file.size > maxSize || !file.size || !types.split(',').includes(file.type)) throw new Error(t('wbSize'))
  return readFileAsBase64(file)
}
function blank(i:number):WorkbookQuestion{
  return {number:String(i+1),prompt:'',reference:'',response:'',status:'blank',teacher:'none'}
}
function suggested(q:WorkbookQuestion):WorkbookQuestion['status'] {
  if(!q.response.trim())return 'blank'
  if(q.responseEvidence?.correctedResponse)return q.teacher==='wrong'?'wrong':'pending'
  const byKey=q.reference.trim()?q.reference.trim()===q.response.trim()?'correct':'wrong':undefined
  if(q.teacher==='unclear'||(byKey&&q.teacher!=='none'&&q.teacher!==byKey))return 'pending'
  return q.teacher!=='none'?q.teacher:byKey==='correct'?'correct':'pending'
}
function prepare(p:WorkbookPage){
  return {...p,questions:p.questions.map(q=>q.status==='pending'?{...q,status:suggested(q)}:q)}
}

/** Keep each directory and draft bound to the workspace and selected lesson. */
export function Workbooks({books,sessionId,t,workbook,openWorkbookPaper,lessonId,audio,mistakes,manage,notify,onRefresh}:Props){
  const eligible=books.filter(b=>b.book.enabled!==false&&b.book.subject!=='other'&&b.indexState==='current'&&b.index)
  const [catalog,setCatalog]=useState<WorkbookReply>({})
  const [selectedBookId,setBookId]=useState(eligible[0]?.book.id??'')
  const bookId=eligible.some(b=>b.book.id===selectedBookId)?selectedBookId:eligible[0]?.book.id??''
  const [selected,setSelected]=useState('')
  const [page,setPage]=useState<WorkbookPage>()
  const [practice,setPractice]=useState<{section:WorkbookSection;items:SectionItem[]}>()
  const [scans,setScans]=useState(false)
  const [dirty,setDirty]=useState(false)
  const [report,setReport]=useState<{id:string;message:string}>()
  const zh=t('wbDone')==='已完成'
  const [title,setTitle]=useState('')
  const [filter,setFilter]=useState('')
  const [stateFilter,setStateFilter]=useState<'all'|'ready'|'complete'|'edit'|'photo'>('all')
  const [files,setFiles]=useState<File[]>([])
  const [start,setStart]=useState(1)
  const [mode,setMode]=useState<'view'|'edit'|'answer'|'history'|'intake'>('view')
  const [photo,setPhoto]=useState('')
  const [src,setSrc]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [confirm,setConfirm]=useState<'retake'|'save'>()
  const [saved,setSaved]=useState(0)
  const [selectedPages,setSelectedPages]=useState<string[]>([])
  const [plan,setPlan]=useState<WorkbookPlan>()
  const [planKind,setPlanKind]=useState<'organize'|'transcribe'>('organize')
  const [planPageIds,setPlanPageIds]=useState<string[]>([])
  const [intakeDraft,setIntakeDraft]=useState<WorkbookOrganization>()
  const [acceptedIssues,setAcceptedIssues]=useState<WorkbookIssue[]>([])
  const [retryUncertain,setRetryUncertain]=useState(false)
  const ref=useRef<AbortController|null>(null)
  const fileInput=useRef<HTMLInputElement>(null)
  const all=catalog.books??[]
  const workbooks=all.filter(w=>w.bookId===bookId&&!w.archived)
  const book=eligible.find(b=>b.book.id===bookId)
  const pages=(catalog.pages??[]).flatMap(p=>{
    if(!workbooks.some(w=>w.id===p.workbookId))return []
    if(!lessonId)return [p]
    if(!p.lessons.includes(lessonId)||p.indexHash!==book?.index?.review.candidateSha256)return []
    const counts=p.byLesson?.[lessonId]
    return counts?.total===0?[]:[{...p,...counts}]
  })
  const workbookId=workbooks.find(w=>w.id===selected)?.id??workbooks.find(w=>pages.some(p=>p.workbookId===w.id))?.id??workbooks[0]?.id
  const current=workbooks.find(w=>w.id===workbookId)
  const sections=(catalog.sections??[]).filter(s=>s.workbookId===workbookId&&(!lessonId||s.lessons.includes(lessonId)))
  const showScans=!sections.length||(!lessonId&&scans)
  const rows=pages.filter(p=>p.workbookId===workbookId)
  const intakeRows=catalog.intake??[]
  const intakeById=new Map(intakeRows.map(row=>[row.pageId,row]))
  const jobs=(catalog.jobs??[]).filter(job=>job.workbookId===workbookId)
  const problems=(catalog.problems?.[workbookId??'']??[])
  const lessons=book?.index?.lessons.filter(l=>!l.supplemental)??[]
  const call=(c:WorkbookCommand,signal:AbortSignal)=>workbook(sessionId,c,signal)
  function run(task:(signal:AbortSignal)=>Promise<void>){
    if(ref.current)return
    const ctl=new AbortController()
    ref.current=ctl;setBusy(true);setError('')
    void task(ctl.signal).catch((e:unknown)=>{if(!ctl.signal.aborted)setError(e instanceof Error?e.message:t('wbFailed'))}).finally(()=>{
      if(ref.current===ctl){ref.current=null;setBusy(false)}
    })
  }
  async function refresh(signal:AbortSignal){
    const data=await call({action:'list'},signal)
    signal.throwIfAborted()
    setCatalog(data)
    return data
  }
  useEffect(()=>{
    run(async signal=>{await refresh(signal)})
    return ()=>{ref.current?.abort();ref.current=null}
  },[sessionId])
  useEffect(()=>{
    setSrc('')
    if(!page||!photo)return
    const ctl=new AbortController()
    void call({action:'image',pageId:page.id,photoId:photo},ctl.signal).then(data=>{
      if(!ctl.signal.aborted&&data.image)setSrc('data:'+data.image.mediaType+';base64,'+data.image.data)
    }).catch((e:unknown)=>{if(!ctl.signal.aborted)setError(e instanceof Error?e.message:t('wbFailed'))})
    return ()=>ctl.abort()
  },[page?.id,photo])
  function close(){
    setPractice(undefined)
    setPage(undefined);setPhoto('');setSrc('');setMode('view');setConfirm(undefined);setError('');setIntakeDraft(undefined);setPlan(undefined)
  }
  function display(p:WorkbookPage,next?:typeof mode){
    setPractice(undefined)
    setDirty(false)
    setPage(prepare(p));setConfirm(undefined)
    const view=next??(['photo','edit','review'].includes(p.state)?'edit':'view')
    setMode(view)
    setPhoto('')
  }
  function open(id:string){
    run(async signal=>{
      const data=await call({action:'page',pageId:id},signal)
      if(data.page)display(data.page)
    })
  }
  function openSection(section:WorkbookSection, command?:Extract<WorkbookCommand,{action:'section-work'}>){
    run(async signal=>{
      const data=await call(command??{action:'section',workbookId:section.workbookId,sectionId:section.id},signal)
      if(data.sectionItems)setPractice({section,items:data.sectionItems})
      if(command){await refresh(signal);notify?.(t('wbStored'),true)}
    })
  }
  function launchPaper(pageIds:string[],firstMode:'online'|'paper'){
    if(!openWorkbookPaper||!book||!current||!pageIds.length)return
    run(async signal=>{
      signal.throwIfAborted()
      await openWorkbookPaper(sessionId,{
        requestId:crypto.randomUUID(),
        paperId:crypto.randomUUID(),
        bookId:book.book.id,
        workbookId:current.id,
        ...(lessonId?{lessonId}:{}),
        pageIds:pageIds.slice(0,20),
        firstMode,
        startNow:true,
        onlyUnfinished:true,
      })
    })
  }
  function mutate(c:WorkbookCommand,next?:typeof mode){
    run(async signal=>{
      const data=await call(c,signal)
      if(data.page)display(data.page,next)
      await refresh(signal)
      notify?.(t('wbStored'),true)
    })
  }
  function upload(recognize:boolean){
    if(!workbookId)return
    run(async signal=>{
      const added:WorkbookPage[]=[]
      const batchId=crypto.randomUUID()
      setSaved(0)
      try{
        for(const file of files){
          signal.throwIfAborted()
          const data=await call({action:'upload',workbookId,number:start+added.length,data:await image(file,t),batchId,requestId:crypto.randomUUID(),captureSeq:start+added.length},signal)
          if(data.page)added.push(data.page)
          setSaved(added.length)
        }
        setFiles([]);setStart(start+added.length)
        if(fileInput.current)fileInput.current.value=''
        if(added.length){
          await call({action:'preflight',workbookId},signal)
          if(recognize){
            const selected=added.filter(p=>p.state==='photo').map(p=>p.id)
            if(selected.length){const response=await call({action:'plan',workbookId,kind:'organize',pageIds:selected},signal);if(response.plan){setPlan(response.plan);setPlanKind('organize');setPlanPageIds(selected)}}
          }
        }
      }finally{if(!signal.aborted)await refresh(signal)}
    })
  }
  function selectEligible(kind:'organize'|'transcribe'){
    const selected=rows.filter(row=>{
      const intake=intakeById.get(row.id)
      return kind==='organize'?row.state==='photo'&&!!intake?.preflight&&intake.approval==='pending':canTranscribe(row)
    }).map(row=>row.id)
    return selected
  }
  function previewPlan(kind:'organize'|'transcribe',ids=selectedPages){
    if(!workbookId||!ids.length)return
    run(async signal=>{
      const result=await call({action:'plan',workbookId,kind,pageIds:ids},signal)
      if(result.plan){setPlan(result.plan);setPlanKind(kind);setPlanPageIds(ids)}
    })
  }
  function confirmPlan(){
    if(!workbookId||!plan)return
    run(async signal=>{
      const result=await call({action:'queue',workbookId,kind:planKind,pageIds:planPageIds,requestId:crypto.randomUUID(),indexHash:book?.index?.review.candidateSha256??'',retryUncertain:false},signal)
      setPlan(undefined);setSelectedPages([]);setCatalog(result);notify?.(t('wbStored'),true)
    })
  }
  function runPreflight(){
    if(!workbookId)return
    run(async signal=>{await call({action:'preflight',workbookId},signal);await refresh(signal)})
  }
  function openIntake(id:string){
    run(async signal=>{
      const result=await call({action:'page',pageId:id},signal)
      if(!result.page)return
      display(result.page,'edit');setMode('intake')
      setPhoto(result.page.photos.find(item => item.id === result.page?.sourceId)?.id ?? '')
      const record=intakeById.get(id)
      const warnings=record?.preflight?.warnings.length?['quality' as const]:[]
      const duplicates=record?.preflight?.duplicateOf?['duplicate' as const]:[]
      const initial=record?.organization
        ?{...record.organization,duplicateOf:record.organization.duplicateOf??record.preflight?.duplicateOf??null,issues:[...new Set([...record.organization.issues,...warnings,...duplicates])]}
        :{role:'practice' as const,section:'main',printedPage:'',title:'',lessons:[],duplicateOf:record?.preflight?.duplicateOf??null,answerFor:[],handwriting:'unclear' as const,marks:'unclear' as const,issues:[...warnings,...duplicates],evidence:record?.preflight?.similarTo?'与相邻照片版面高度相似，需对照原图确认':'需对照原图核对页面类型、页码与课文关联'}
      setIntakeDraft(structuredClone(initial));setAcceptedIssues(record?.acceptedIssues??[])
    })
  }
  function saveIntake(){
    if(!page||!intakeDraft)return
    const record=intakeById.get(page.id)
    if(!record)return
    run(async signal=>{
      const accepted=[...new Set([...acceptedIssues,...intakeDraft.issues])]
      const organization={...intakeDraft,section:intakeDraft.section.trim()||'main',evidence:intakeDraft.evidence.trim()||t('wbManualApproved')}
      const response=await call({action:'intake-save',pageId:page.id,revision:page.revision,intakeRevision:record.revision,organization,acceptIssues:accepted},signal)
      if(response.intake)setCatalog(value=>({...value,intake:[...(value.intake??[]).filter(row=>row.pageId!==page.id),...response.intake!]}))
      await refresh(signal)
      setMode('view')
    })
  }
  function jobCommand(job:WorkbookJob,action:'pause'|'resume'){
    if(!workbookId)return
    run(async signal=>{
      const result=await call(action==='pause'?{action,workbookId,jobId:job.id}:{action,workbookId,jobId:job.id,retryUncertain},signal)
      setCatalog(result);notify?.(t('wbStored'),true)
    })
  }
  function requestRecapture(kind:WorkbookIssue,problem:{pageIds:string[];detail:string}){
    if(!workbookId)return
    const pageIds=kind==='gap'?problem.pageIds:[problem.pageIds.at(-1)!].filter(Boolean)
    run(async signal=>{
      await call({action:'recapture-create',workbookId,kind:kind as 'gap'|'number'|'order'|'spread'|'quality'|'review',pageIds,detail:problem.detail||t(issueNames[kind])},signal)
      await refresh(signal)
      notify?.(t('wbRecaptureRequested'),true)
    })
  }
  function canTranscribe(row:WorkbookSummary){
    const record=intakeById.get(row.id), org=record?.organization
    const unresolved=[...(org?.issues??[]),...(record?.preflight?.warnings.length?['quality' as const]:[]),...(record?.preflight?.duplicateOf?['duplicate' as const]:[])]
    return row.state==='photo'&&!!record&&record.pageRevision===row.revision&&record.approval!=='pending'&&!!org&&['practice','test'].includes(org.role)&&!org.duplicateOf&&(org.lessons.length>0||isUnassignedAssessment(org))&&!!org.printedPage&&record.indexHash===book?.index?.review.candidateSha256&&unresolved.every(issue=>record.acceptedIssues.includes(issue)||issue==='lesson'&&isUnassignedAssessment(org))
  }
  function append(role:'work'|'key',file:File){
    if(!page)return
    run(async signal=>{
      const data=await call({action:'append',pageId:page.id,revision:page.revision,data:await image(file,t),role},signal)
      if(data.page)display(data.page,'edit')
      await refresh(signal)
    })
  }
  const cmd=(label:string,act:()=>void,primary=false,disabled=false)=><Button variant={primary?'primary':'outline'} size="sm" disabled={disabled||busy} onClick={act}>{label}</Button>
  const photoField=(label:string,role:'work'|'key')=><label>{label}<input type="file" accept={types} onChange={e=>{const f=e.currentTarget.files?.[0];if(f)append(role,f);e.currentTarget.value=''}}/></label>
  const chooseBook=(id:string)=>{close();setBookId(id);setSelected('');setStateFilter('all');setFilter('');setFiles([]);setSaved(0);setStart(1)}
  const readyCount=rows.filter(r=>r.state==='ready'||r.state==='draft').length
  const doneCount=rows.filter(r=>r.state==='complete').length
  const editCount=rows.filter(r=>r.state==='edit'||r.state==='review').length
  const photoCount=rows.filter(r=>r.state==='photo').length
  const hasPendingIntake=rows.some(r=>{const intake=intakeById.get(r.id);return r.state==='photo'&&(!intake?.preflight||intake.approval==='pending')})
  const matchesState=(r:WorkbookSummary)=>stateFilter==='all'||(stateFilter==='ready'?r.state==='ready'||r.state==='draft':stateFilter==='edit'?r.state==='edit'||r.state==='review':r.state===stateFilter)
  const visibleRows=rows.filter(r=>{
    if(!matchesState(r))return false
    if(!filter)return true
    const names=lessons.filter(l=>r.lessons.includes(l.id)).map(l=>l.title).join(' · ')
    return [r.title,names,current?.title,String(r.number)].join(' ').toLowerCase().includes(filter.toLowerCase())
  })
  const pagedRows=useProgressiveList(visibleRows,[bookId,workbookId,stateFilter,filter,lessonId],30)
  const practicePages=rows.filter(r=>r.total>0&&(r.state==='ready'||r.state==='draft'||r.state==='complete'))
  const unfinishedPages=practicePages.filter(r=>r.done<r.total)
  const paperPages=(unfinishedPages.length?unfinishedPages:practicePages).slice(0,20)
  const paperCount=paperPages.reduce((sum,r)=>sum+Math.max(0,r.total-r.done),0)||paperPages.reduce((sum,r)=>sum+r.total,0)
  const canStartPaper=!!openWorkbookPaper&&!!book&&!!current&&paperPages.length>0
  const openPage=(r:WorkbookSummary)=>open(r.id)
  const listRow=(r:WorkbookSummary)=>{
    const names=lessons.filter(l=>r.lessons.includes(l.id)).map(l=>l.title).join(' · ')
    const intake=intakeById.get(r.id), org=intake?.organization
    const tone=r.state==='complete'?'success':r.state==='ready'||r.state==='draft'?'info':r.state==='edit'||r.state==='review'?'warn':'neutral'
    return <div key={r.id} className={css.pageRow}>
      {!lessonId&&<label className={css.pageSelect}><input type="checkbox" checked={selectedPages.includes(r.id)} onChange={event=>setSelectedPages(ids=>event.target.checked?[...new Set([...ids,r.id])]:ids.filter(id=>id!==r.id))} aria-label={t('wbHeader').replace('{n}',String(r.number))}/></label>}
      <div className={css.pageInfo}>
        <div className={css.pageTitleLine}>
          <strong>{t('wbHeader').replace('{n}',String(r.number))}{r.title?`　${r.title}`:names&&!lessonId?`　${names}`:''}</strong>
          <span className={css.statePill} data-tone={tone}>{t(states[r.state])}</span>
        </div>
        <div className={css.pageSubLine}>
          {org?.printedPage&&<span>{org.section} · {org.printedPage}</span>}
          {r.title&&names&&!lessonId&&<span>{names}</span>}
          {r.total>0&&<span>{progress(t,r.done,r.total,r.wrong)}</span>}
          {!lessonId&&intake&&intake.approval==='pending'&&<span>{t(intake.preflight?'wbNeedsReview':'wbNoPreflight')}</span>}
          {r.written>r.done&&<span>{t('wbMixed').replace('{n}',String(r.written))}{r.marked?` · ${t('wbChecked')}`:''}</span>}
        </div>
        {r.indexHash&&r.indexHash!==book?.index?.review.candidateSha256&&<p className={css.warnNote}>{t('wbStale')}</p>}
        {!!intake?.message&&<p className={css.warnNote}>{intake.message}</p>}
      </div>
      <div className={css.pageActions}>
        {lessonId&&openWorkbookPaper&&r.total>0&&(r.state==='ready'||r.state==='draft'||r.state==='complete')
          ? <>{cmd(t('wbStartPaper'),()=>launchPaper([r.id],'online'),true)}{cmd(t('wbPageManage'),()=>openPage(r))}</>
          : cmd(r.state==='photo'&&intake?.preflight&&intake.approval==='pending'&&!lessonId?t('wbReviewIntake'):t(states[r.state]),()=>r.state==='photo'&&intake?.preflight&&!lessonId?openIntake(r.id):open(r.id),r.state==='ready'||r.state==='draft')}
        {lessonId&&canTranscribe(r)&&cmd(t('wbTranscribe'),()=>previewPlan('transcribe',[r.id]),true)}
      </div>
    </div>
  }
  const issueNames:Record<WorkbookIssue,CopyKey>={duplicate:'wbIssueDuplicate',number:'wbIssueNumber',gap:'wbIssueGap',order:'wbIssueOrder',spread:'wbIssueSpread',quality:'wbIssueQuality',lesson:'wbIssueLesson',review:'wbIssueReview',handwriting:'wbIssueHandwriting'}
  const roleNames:Record<WorkbookOrganization['role'],CopyKey>={practice:'wbRolePractice',test:'wbRoleTest',answer_key:'wbRoleAnswer',cover:'wbRoleCover',toc:'wbRoleToc',blank:'wbRoleBlank',foreign:'wbRoleForeign',spread:'wbRoleSpread'}
  const jobsByState:Record<WorkbookJob['state'],CopyKey>={queued:'wbJobQueued',organizing:'wbJobRunning',recognizing:'wbJobRunning',reviewing:'wbJobRunning',idle:'wbJobIdle',paused:'wbJobPaused',failed:'wbJobFailed'}
  const pageTitle=page?t('wbHeader').replace('{n}',String(page.number)):''
  const chosen=current&&<div className={css.selectorField}><select aria-label={t('workbooks')} value={current.id} onChange={e=>{close();setSelected(e.target.value);setStateFilter('all');setFiles([]);setStart(1);setSaved(0)}}>
    {workbooks.map(w=><option key={w.id} value={w.id}>{w.title}</option>)}</select>
    {!lessonId&&cmd(t('wbOff'),()=>mutate({action:'archive',workbookId:current.id,archived:true}))}</div>
  const directory=<>
    {!lessonId&&<div className={css.selectorCard}>
      <div className={css.selectorTop}>
        <label className={css.selectorBook}>{t('wbSelect')}<select value={bookId} onChange={e=>chooseBook(e.target.value)}>{eligible.map(b=><option key={b.book.id} value={b.book.id}>{b.book.title}</option>)}</select></label>
        {chosen}
      </div>
      <details open={!current} className={css.fold}>
        <summary>{t('wbAddBookSection')}</summary>
        <div className={css.foldBody}>
          <div className={css.row}><label>{t('wbName')}<input value={title} maxLength={120} onChange={e=>setTitle(e.target.value)}/></label>
          {cmd(t('wbCreate'),()=>{const id=crypto.randomUUID();run(async signal=>{await call({action:'create',title,bookId,id},signal);await refresh(signal);setSelected(id);setTitle('');setFiles([]);setStart(1)})},true,!title.trim()||!book)}</div>
          {all.filter(w=>w.archived&&w.bookId===bookId).map(w=><div className={css.row} key={w.id}>{w.title} · {t('wbArchived')}{cmd(t('wbOn'),()=>mutate({action:'archive',workbookId:w.id,archived:false}))}</div>)}
        </div>
      </details>
    </div>}
    {lessonId&&chosen}
    {!!sections.length&&<>
      <div className={css.row}><h3>{zh?'练习章节':'Practice sections'}</h3>
        {!lessonId&&cmd(scans?(zh?'返回章节':'Back to sections'):(zh?'管理扫描资料':'Manage scans'),()=>setScans(!scans))}
      </div>
      {!showScans&&<div className={css.lessonPageList}>
        <strong>{progress(t,sections.reduce((n,s)=>n+s.done,0),sections.reduce((n,s)=>n+s.total,0),sections.reduce((n,s)=>n+s.wrong,0))}</strong>
        {sections.map(s=><div key={s.id} className={css.pageRow}>
          <div className={css.pageInfo}><strong>{s.scope.kind==='pending'&&!zh?'Unassigned':s.title}</strong>
            <span className={css.pageSubLine}>{progress(t,s.done,s.total,s.wrong)}</span></div>
          {!s.total||s.editing||s.scope.kind==='pending'?cmd(t('wbPageManage'),()=>open(s.pageIds.find(id=>rows.some(r=>r.id===id&&r.state==='edit'))??s.pageIds[0]!)):
            cmd(t(s.review?'wbCheck':s.done===s.total?'wbDone':s.written||s.done?'wbContinuing':'wbOpen'),()=>openSection(s),s.done<s.total)}
        </div>)}
        {lessonId&&canStartPaper&&<div className={css.toolButtons}>{cmd(t('wbStartLessonPaper').replace('{n}',String(paperCount)),()=>launchPaper(paperPages.map(r=>r.id),'online'))}{cmd(t('wbPrintLessonPaper'),()=>launchPaper(paperPages.map(r=>r.id),'paper'))}</div>}
      </div>}
    </>}
    {showScans&&<>
    {!lessonId&&current&&book?.index&&rows.length>0&&<div className={css.row}>
      {cmd(zh?'核对历史关联':'Reconcile historical links',()=>run(async signal=>{
        const {reconciled}=await call({action:'reconcile',workbookId:current.id,indexHash:book.index!.review.candidateSha256},signal)
        if(reconciled){
          const {sources,pages,unresolved}=reconciled
          setReport({id:current.id,message:zh?`补回 ${sources} 道错题来源，更新 ${pages} 页，${unresolved} 页待核对`:`${sources} sources restored, ${pages} pages updated, ${unresolved} pages need review`})
        }
        await refresh(signal)
      }))}
      {report?.id===current.id&&<span role="status">{report.message}</span>}
    </div>}
    {!current&&<div className={css.emptyCard}>{t(lessonId?'wbNoBook':'wbNoWork')}{manage&&cmd(t('wbCreate'),manage)}</div>}
    {current&&!lessonId&&rows.length>0&&<div className={css.metrics}>
      {([['wbStatTotal', rows.length], ['wbStatDone', doneCount], ['wbStatReady', readyCount], ['wbStatPending', editCount], ['wbStatPhoto', photoCount]] as const).map(([key, count]) => <div key={key}><span>{t(key)}</span><strong>{count}</strong></div>)}
    </div>}
    {current&&!lessonId&&<>
      {jobs.map(job=><div className={css.noticeCard} key={job.id}><div><strong>{t(jobsByState[job.state])} · {job.items.filter(item=>item.phase==='done').length}/{job.items.length}</strong>{!!job.message&&<p>{job.message}</p>}</div>
        {job.state==='paused'||job.state==='failed'?<>{job.items.some(item=>['blocked','running'].includes(item.phase))&&<label><input type="checkbox" checked={retryUncertain} onChange={event=>setRetryUncertain(event.target.checked)}/>{t('wbRetryCharge')}</label>}{cmd(t('wbResume'),()=>jobCommand(job,'resume'),true,!retryUncertain&&job.items.some(item=>['blocked','running'].includes(item.phase)))}</>:!['idle'].includes(job.state)&&cmd(t('wbPause'),()=>jobCommand(job,'pause'))}</div>)}
      {problems.length>0&&<div className={css.noticeCard}><h3>{t('wbIssue')}</h3>{[...new Set(problems.map(problem=>problem.kind))].map(kind=>{const issue=problems.find(problem=>problem.kind===kind)!;const canRequest=['gap','number','order','spread','quality','review'].includes(kind);return <div className={css.row} key={kind}><strong>{t(issueNames[kind])} · {new Set(problems.filter(problem=>problem.kind===kind).flatMap(problem=>problem.pageIds)).size}</strong><div className={css.pageActions}>{cmd(t('wbReviewIntake'),()=>{const first=issue.pageIds[0];if(first)openIntake(first)})}{canRequest&&cmd(t('wbRequestRecapture'),()=>requestRecapture(kind,issue))}</div></div>})}</div>}
      <div className={css.toolsGroup}>
        <details open={hasPendingIntake} className={css.fold}>
          <summary>{t('wbBatchTools')}{selectedPages.length>0?` · ${t('wbSelected').replace('{n}',String(selectedPages.length))}`:''}</summary>
          <div className={css.foldBody}>
            <div className={css.toolButtons}>{cmd(t('wbPreflight'),runPreflight)}{cmd(t('wbSelectAll'),()=>setSelectedPages(selectEligible('organize')))}{cmd(t('wbTrial'),()=>previewPlan('organize',selectEligible('organize').slice(0,5)))}{cmd(t('wbOrganize'),()=>previewPlan('organize',selectedPages.length?selectedPages:selectEligible('organize')))}{cmd(t('wbTranscribe'),()=>previewPlan('transcribe',selectedPages.length?selectedPages:selectEligible('transcribe')))}<small>{t('wbSelected').replace('{n}',String(selectedPages.length))}</small></div>
          </div>
        </details>
        <details open={!rows.length} className={css.fold}>
          <summary>{t('wbNew')}</summary>
          <div className={css.foldBody}>
            <div className={css.row}><label>{t('wbStart')}<input type="number" min={1} max={9999} value={start} onChange={e=>setStart(Number(e.target.value))}/></label>
            <label>{t('wbPhotos')}<input key={current.id} ref={fileInput} type="file" accept={types} multiple onChange={e=>{setFiles(Array.from(e.target.files??[]));setSaved(0)}}/></label>
            <label>{t('wbCamera')}<input type="file" capture="environment" accept={types} onChange={e=>{setFiles(Array.from(e.target.files??[]));setSaved(0);if(fileInput.current)fileInput.current.value=''}}/></label></div>
            <small>{t('wbUploadHelp')}</small>
            {!!files.length&&<ol start={start}>{files.map((f,i)=><li key={i}>{f.name}</li>)}</ol>}
            <p>{t('wbVision')}</p><div className={css.toolButtons}>{cmd(t('wbKeep'),()=>upload(false),true,!files.length)}{cmd(t('wbAuto'),()=>upload(true),false,!files.length)}</div>
          </div>
        </details>
      </div>
    </>}
    {saved>0&&<p role="status">{t('wbPartial').replace('{n}',String(saved))}</p>}
    {current&&<div className={lessonId?css.lessonDirectory:css.directoryCard}>
      <div className={css.directoryHead}>
        <div className={css.row}><h3>{t('wbDirectory')}</h3>{rows.length>3&&<input className={css.filterInput} type="search" placeholder={t('wbFilter')} value={filter} onChange={e=>setFilter(e.target.value)}/>}</div>
        {!lessonId&&rows.length>0&&<div className={css.stateFilters} role="group" aria-label={t('wbFilterState')}>
          {([
            ['all', t('wbFilterAll'), rows.length],
            ['ready', t('wbStatReady'), readyCount],
            ['complete', t('wbStatDone'), doneCount],
            ['edit', t('wbStatPending'), editCount],
            ['photo', t('wbStatPhoto'), photoCount],
          ] as const).map(([key, label, count])=><Button key={key} size="sm" variant={stateFilter===key?'primary':'outline'} aria-pressed={stateFilter===key} onClick={()=>setStateFilter(key)}>{label} ({count})</Button>)}
        </div>}
      </div>
      {lessonId&&!rows.length&&<div className={css.row}>{t('wbNoPages')}{manage&&cmd(t('wbNew'),manage)}</div>}
      {lessonId&&canStartPaper&&<div className={css.noticeCard}>
        <div><strong>{t('wbStartLessonPaper').replace('{n}',String(paperCount))}</strong><p>{t('wbPaperHint')}</p></div>
        <div className={css.pageActions}>{cmd(t('wbStartLessonPaper').replace('{n}',String(paperCount)),()=>launchPaper(paperPages.map(r=>r.id),'online'),true)}{cmd(t('wbPrintLessonPaper'),()=>launchPaper(paperPages.map(r=>r.id),'paper'))}</div>
      </div>}
      {!lessonId&&rows.length>0&&!visibleRows.length&&<p className={css.emptyInline}>{t('searchEmpty')}</p>}
      <div className={lessonId?css.lessonPageList:css.pageList}>{pagedRows.visible.map(listRow)}</div>
      {pagedRows.hasMore&&<div className={css.row}>{cmd(`${t('wbShowMore')} · ${pagedRows.visibleCount}/${pagedRows.total}`,pagedRows.showMore)}{cmd(t('wbShowAll'),pagedRows.showAll)}</div>}
    </div>}
    </>}
  </>
  function detail(p:WorkbookPage){
    const done=settled(p)
    const edit=mode==='edit', answering=mode==='answer', stale=p.indexHash!==book?.index?.review.candidateSha256
    const outstanding=p.questions.filter((_,i)=>!done.has(i))
    const wrong=outstanding.filter(q=>q.status==='wrong'||q.status==='partial').length
    const skipped=outstanding.filter(q=>q.status==='blank').length
    const locked=p.state==='review'||!!p.results.length
    const patch=(changes:Partial<WorkbookPage>)=>{setDirty(true);setConfirm(undefined);setPage({...p,...changes})}
    const change=(i:number,changes:Partial<WorkbookQuestion>)=>{
      const q={...p.questions[i]!,...changes}
      if(changes.response!==undefined||changes.teacher!==undefined||changes.reference!==undefined)q.status=suggested(q)
      patch({questions:p.questions.map((v,j)=>j===i?q:v)})
    }
    const write={pageId:p.id,revision:p.revision}
    const save=(final:boolean)=>{if(!p.questions.length||!book?.index){setError(t('wbInput'));return}
      mutate({action:'save',...write,number:p.number,lessons:p.lessons,indexHash:book.index.review.candidateSha256,title:p.title,date:p.date,questions:p.questions,confirm:final},final?'view':'edit')}
    const answer=(submit:boolean)=>mutate({action:'answer',...write,answers:p.questions.map(q=>q.response),submit},submit?'edit':'view')
    const historyPhoto=p.photos.find(item=>item.id===p.sourceId)??p.photos[0]
    const showImage=historyPhoto&&<div className={css.stack}>
      <div className={css.row}>{cmd(t('wbShow'),()=>setPhoto(photo?'':historyPhoto.id))}
      {photo&&<select aria-label={t('wbImage')} value={photo} onChange={e=>setPhoto(e.target.value)}>{p.photos.map((v,i)=><option key={v.id} value={v.id}>{v.id===p.answerKey?t('wbKeyPhoto'):t('wbImage')} {i+1}</option>)}</select>}</div>
      {photo&&src&&<a href={src} target="_blank" rel="noreferrer"><img className={css.photo} alt={pageTitle} src={src}/></a>}
    </div>
    const organization=intakeById.get(p.id)?.organization
    const shownTitle=organization?.printedPage?`${current?.title} · ${organization.section} · ${organization.printedPage}`:`${current?.title} · ${pageTitle}`
    return <><div className={css.row}><h3>{shownTitle}</h3>{cmd(t('wbBack'),close)}</div>
    {stale&&p.indexHash&&<p role="alert">{t('wbStale')}</p>}
    {!dirty&&!lessonId&&book?.index&&p.questions.length>0&&p.state!=='draft'&&p.state!=='photo'&&(edit||mode==='view')&&<KnowledgePointReview key={`${p.id}:${p.revision}:${book.index.review.candidateSha256}`} book={book} page={p} zh={zh} save={(lessons,attributions)=>mutate({action:'review-skills',...write,indexHash:book.index!.review.candidateSha256,lessons,attributions},mode)}/>}
    {!dirty&&!lessonId&&book?.index&&!!p.questions.length&&(edit||mode==='view')&&<AssignQuestions key={`${p.id}:${p.revision}`} page={p} lessons={lessons} units={(catalog.units??[]).filter(u=>u.bookId===bookId)} zh={zh} t={t} save={assignments=>mutate({action:'assign',...write,assignments,indexHash:book.index!.review.candidateSha256},mode)}/>}
    {!dirty&&!lessonId&&!!p.questions.length&&(edit||mode==='view')&&<AssignMaterials key={p.id+'/'+p.revision} page={p} pages={rows} zh={zh} save={(index,pageIds)=>mutate({action:'materials',...write,index,pageIds},mode)}/>}
    {p.questions.length>0&&<p>{progress(t,done.size,p.questions.length,p.results.filter(r=>r.round===questionRound(p,r.index)&&(r.question.status==='wrong'||r.question.status==='partial')).length)}</p>}
    {mode==='intake'&&intakeDraft?<div className={css.stack}>
      {showImage}
      <div className={css.row}><label>{t('wbRole')}<select value={intakeDraft.role} onChange={event=>{const role=event.target.value as WorkbookOrganization['role'];setIntakeDraft({...intakeDraft,role,lessons:['practice','test'].includes(role)?intakeDraft.lessons:[],answerFor:role==='answer_key'?intakeDraft.answerFor:[]})}}>{(Object.keys(roleNames) as WorkbookOrganization['role'][]).map(role=><option key={role} value={role}>{t(roleNames[role])}</option>)}</select></label>
        <label>{t('wbSection')}<input value={intakeDraft.section} maxLength={80} onChange={event=>setIntakeDraft({...intakeDraft,section:event.target.value})}/></label><label>{t('wbPrintedPage')}<input value={intakeDraft.printedPage} maxLength={40} onChange={event=>setIntakeDraft({...intakeDraft,printedPage:event.target.value})}/></label></div>
      <label>{t('wbBookTitle')}<input value={intakeDraft.title} maxLength={240} onChange={event=>setIntakeDraft({...intakeDraft,title:event.target.value})}/></label>
      {(intakeDraft.role==='practice'||intakeDraft.role==='test')&&<details open><summary>{t('wbLesson')}</summary><div className={css.links}>{lessons.map(lesson=><label key={lesson.id}><input type="checkbox" checked={intakeDraft.lessons.includes(lesson.id)} onChange={event=>setIntakeDraft({...intakeDraft,lessons:event.target.checked?[...new Set([...intakeDraft.lessons,lesson.id])]:intakeDraft.lessons.filter(id=>id!==lesson.id)})}/>{lesson.unit} · {lesson.title}</label>)}</div></details>}
      {(intakeDraft.role==='practice'||intakeDraft.role==='test')&&<label>{t('wbDuplicateOf')}<select value={intakeDraft.duplicateOf??''} onChange={event=>setIntakeDraft({...intakeDraft,duplicateOf:event.target.value||null})}><option value="">{t('wbStateNone')}</option>{rows.filter(row=>row.id!==p.id).map(row=><option key={row.id} value={row.id}>{t('wbHeader').replace('{n}',String(row.number))} · {intakeById.get(row.id)?.organization?.printedPage||''}</option>)}</select></label>}
      {intakeDraft.role==='spread'&&intakeById.get(p.id)?.approval==='manual'&&<div className={css.row}>{cmd(t('wbSplitLeftRight'),()=>run(async signal=>{await call({action:'split-spread',pageId:p.id,revision:p.revision,intakeRevision:intakeById.get(p.id)!.revision,axis:'vertical'},signal);await refresh(signal);close()}))}{cmd(t('wbSplitTopBottom'),()=>run(async signal=>{await call({action:'split-spread',pageId:p.id,revision:p.revision,intakeRevision:intakeById.get(p.id)!.revision,axis:'horizontal'},signal);await refresh(signal);close()}))}</div>}
      {intakeDraft.role==='answer_key'&&<div className={css.stack}>{intakeDraft.answerFor.map((range,index)=><div className={css.row} key={index}>
        <label>{t('wbSection')}<input value={range.section} onChange={event=>setIntakeDraft({...intakeDraft,answerFor:intakeDraft.answerFor.map((item,i)=>i===index?{...item,section:event.target.value}:item)})}/></label>
        <label>{t('wbRangeStart')}<input type="number" min={1} value={range.from} onChange={event=>setIntakeDraft({...intakeDraft,answerFor:intakeDraft.answerFor.map((item,i)=>i===index?{...item,from:Math.max(1,Number(event.target.value))}:item)})}/></label>
        <label>{t('wbRangeEnd')}<input type="number" min={1} value={range.to} onChange={event=>setIntakeDraft({...intakeDraft,answerFor:intakeDraft.answerFor.map((item,i)=>i===index?{...item,to:Math.max(1,Number(event.target.value))}:item)})}/></label>
        {cmd(t('wbRemoveRange'),()=>setIntakeDraft({...intakeDraft,answerFor:intakeDraft.answerFor.filter((_,i)=>i!==index)}))}
      </div>)}{cmd(t('wbAddRange'),()=>setIntakeDraft({...intakeDraft,answerFor:[...intakeDraft.answerFor,{section:intakeDraft.section||'main',from:1,to:1}]}))}</div>}
      <div className={css.row}>{([['handwriting', 'wbHandwriting'], ['marks', 'wbMarks']] as const).map(([field, label]) => <label key={field}>{t(label)}<select value={intakeDraft[field]} onChange={event => setIntakeDraft({ ...intakeDraft, [field]: event.target.value as WorkbookOrganization['handwriting'] })}>{(['none', 'present', 'unclear'] as const).map(value => <option key={value} value={value}>{t(value === 'none' ? 'wbStateNone' : value === 'present' ? 'wbStatePresent' : 'wbStateUnclear')}</option>)}</select></label>)}</div>
      {intakeDraft.issues.length>0&&<fieldset className={css.issueList}><legend>{t('wbIssue')}</legend>{intakeDraft.issues.map(issue=><label key={issue}><input type="checkbox" checked={acceptedIssues.includes(issue)} onChange={event=>setAcceptedIssues(items=>event.target.checked?[...new Set([...items,issue])]:items.filter(value=>value!==issue))}/>{t(issueNames[issue])} · {t('wbAcceptIssue')}</label>)}</fieldset>}
      <label>{t('wbEvidence')}<textarea value={intakeDraft.evidence} maxLength={3000} onChange={event=>setIntakeDraft({...intakeDraft,evidence:event.target.value})}/></label>
      <div className={css.actions}>{cmd(t('wbSaveIntake'),saveIntake,true)}</div>
    </div>:edit?<div className={css.stack}>
      {showImage}
      {p.state==='photo'&&<><p>{t('wbVision')}</p><div className={css.row}>{(()=>{const summary=(catalog.pages??[]).find(row=>row.id===p.id);return summary&&canTranscribe(summary)
        ?cmd(t('wbTranscribe'),()=>previewPlan('transcribe',[p.id]),true)
        :cmd(t('wbReviewIntake'),()=>openIntake(p.id),true)})()}
      {!p.questions.length&&cmd(t('wbManual'),()=>patch({questions:[blank(0)],state:'edit'}))}</div></>}
      {p.state!=='review'&&p.state!=='complete'&&<details><summary>{t('wbPhotos')}</summary>{photoField(t('wbPhoto'),'work')}{photoField(t('wbKey'),'key')}</details>}
      <div className={css.row}><label>{t('wbNumber')}<input type="number" min={1} max={9999} value={p.number} onChange={e=>patch({number:Number(e.target.value)})}/></label>
      <label>{t('wbBookTitle')}<input value={p.title} maxLength={240} onChange={e=>patch({title:e.target.value})}/></label></div>
      {!p.results.length&&<details open={!p.lessons.length||stale}><summary>{t('wbLesson')} · {lessons.filter(l=>p.lessons.includes(l.id)).map(l=>l.title).join(' / ')}</summary>
        <div className={css.links}>{lessons.map(l=><label key={l.id}><input type="checkbox" checked={p.lessons.includes(l.id)} onChange={e=>patch({lessons:e.target.checked?[...p.lessons,l.id]:p.lessons.filter(v=>v!==l.id)})}/>{l.unit} · {l.title}</label>)}</div>
      </details>}
      {p.submitted===null&&<label>{t('wbDate')}<input type="date" value={p.date} onChange={e=>patch({date:e.target.value})}/></label>}
      {p.questions.map((q,i)=>done.has(i)?<p key={i}>{q.number} · {t(labels[q.status])} · {q.prompt}</p>:<div key={i} className={css.question}>
        <div className={css.row}><label>{t('wbQuestion')}<input value={q.number} readOnly={locked} maxLength={40} onChange={e=>change(i,{number:e.target.value})}/></label>
          {!locked&&cmd(t('wbRemove'),()=>patch({questions:p.questions.filter((_,j)=>i!==j)}))}</div>
        <label>{t('wbPrompt')}<textarea readOnly={locked} value={q.prompt} onChange={e=>change(i,{prompt:e.target.value})}/></label>
        <div className={css.row}><label>{t('wbHand')}<input value={q.response} onChange={e=>change(i,{response:e.target.value})}/></label>
        <label>{t('wbReference')}<input value={q.reference} onChange={e=>change(i,{reference:e.target.value})}/></label></div>
        {q.responseEvidence && <p>{t('wbFirst')} · {q.responseEvidence.firstResponse ?? t('wbUnknownFirst')} {q.responseEvidence.correctedResponse && <>{t('wbCorrection')} · {q.responseEvidence.correctedResponse}</>}</p>}
        <div className={css.row}><label>{t('wbMark')}<select value={q.teacher} onChange={e=>{const teacher=e.target.value;if(teacher==='correct'||teacher==='wrong'||teacher==='none'||teacher==='unclear')change(i,{teacher})}}>
          {(['none','correct','wrong','unclear'] as const).map(v=><option value={v} key={v}>{t(labels[v])}</option>)}</select></label>
        <label>{t('wbDecision')}<select value={q.status} onChange={e=>{const status=e.target.value;if(status==='blank'||status==='correct'||status==='wrong'||status==='partial'||status==='pending')change(i,{status})}}>
          {(['blank','pending','unclear','correct','partial','wrong'] as const).map(v=><option value={v} key={v} disabled={v==='unclear'||(v==='blank'?!!q.response.trim():!q.response.trim())}>{t(labels[v])}</option>)}</select></label></div>
        {q.reference.trim()&&q.response.trim()&&['correct','wrong'].includes(q.teacher)&&(q.teacher==='correct')!==(q.reference.trim()===q.response.trim())&&<p>{t('wbConflict')}</p>}
      </div>)}
      {!locked&&cmd(t('wbAddQ'),()=>patch({questions:[...p.questions,blank(p.questions.length)]}),false,p.questions.length>=100)}
      {!!p.questions.length&&<div className={css.actions}>{confirm==='save'?<><span>{t('wbConfirm').replace('{w}',String(wrong)).replace('{n}',String(skipped))}</span>{cmd(t('wbCancel'),()=>setConfirm(undefined))}{cmd(t('wbFinal'),()=>save(true),true)}</>:<>{cmd(t('wbSave'),()=>save(false))}{cmd(t('wbCheck'),()=>setConfirm('save'),true)}</>}</div>}
    </div>:mode==='history'?<>
      {cmd(t('wbCurrent'),()=>setMode('view'))}
      {[...p.results].sort((a,b)=>b.round-a.round||a.index-b.index).map(r=><div className={css.question} key={r.round+'-'+r.index}><small>{t('wbDates').replace('{n}',String(r.round+1))} · {r.at?new Date(r.at).toLocaleDateString():t('wbUnknown')}</small><h3>{r.question.number}　{r.question.prompt}</h3>
        <p>{t(labels[r.question.status])} · {r.question.response}</p>{r.question.reference&&<p>{t('wbReference')} · {r.question.reference}</p>}</div>)}
    </>:<>
      {!answering&&openWorkbookPaper&&p.questions.length>0&&p.state!=='review'&&<div className={css.row}>
        {cmd(t('wbStartPaper'),()=>launchPaper([p.id],'online'),true,stale)}
        {cmd(t('wbPageManage'),()=>display(p,p.state==='photo'||p.state==='edit'||p.state==='review'?'edit':'view'))}
        {!!p.results.length&&cmd(t('wbHistory'),()=>setMode('history'))}
      </div>}
      {!answering&&!(openWorkbookPaper&&p.questions.length>0&&p.state!=='review')&&<div className={css.row}>
        {p.state==='complete'?(confirm==='retake'?<>{t('wbConfirmRetake')}{cmd(t('wbCancel'),()=>setConfirm(undefined))}{cmd(t('wbRetake'),()=>mutate({action:'retake',...write},'answer'),true)}</>:cmd(t('wbRetake'),()=>setConfirm('retake'),true,stale)):
        cmd(p.state==='draft'?t('wbContinuing'):done.size?t('wbRemaining').replace('{n}',String(outstanding.length)):t('wbOpen'),()=>{setMode('answer');setPhoto('')},true,stale)}
        {!!p.results.length&&cmd(t('wbHistory'),()=>setMode('history'))}
      </div>}
      {!answering&&<details><summary>{t('wbParent')}</summary>{showImage}
        {p.state!=='draft'&&cmd(t('wbEdit'),()=>display(p,'edit'))}
        {p.state==='ready'&&photoField(t('wbPhoto'),'work')}</details>}
      {p.questions.map((q,i)=>done.has(i)&&answering?null:<div className={css.question} key={i}><h3>{q.number}　{q.prompt}</h3>
        {answering?<textarea aria-label={q.number+' '+t('wbAnswer')} placeholder={t('wbAnswer')} value={q.response} onChange={e=>change(i,{response:e.target.value})}/>:done.has(i)&&<p>{t('wbDone')}</p>}</div>)}
      {answering&&<div className={css.actions}>{cmd(t('wbSave'),()=>answer(false))}{cmd(t('wbSubmit'),()=>answer(true),true)}</div>}
    </>}
    </>
  }
  const initialLoading=busy&&catalog.books===undefined
  return <section className={`${css.root} study-surface`} aria-label={t('workbooks')}>
    <div className={css.row}><h2>{t(lessonId?'practiceBook':'workbooks')}</h2>{cmd(t('wbRetry'),()=>{if(!eligible.length)onRefresh?.();run(async signal=>{await refresh(signal);if(page){const result=await call({action:'page',pageId:page.id},signal);if(result.page)display(result.page)}})})}</div>
    {error&&<p role="alert" className={css.alert}>{error}</p>}
    {initialLoading?<div className={css.loading} aria-busy="true" aria-label={t('loading')}><span/></div>:<fieldset disabled={busy}>{!eligible.length?<p>{t('wbNeedBook')}</p>:page?detail(page):practice?
      <SectionPractice key={practice.section.id+practice.items.map(i=>i.revision).join(',')} {...practice} t={t} zh={zh} read={async(pageId,photoId,signal)=>(await call({action:'image',pageId,photoId},signal)).image} submit={c=>openSection(practice.section,c)} back={close} open={open}/>:directory}</fieldset>}
    {plan&&<div className={css.question}><strong>{t('wbPlanTitle')}</strong><p>{t('wbModelCalls').replace('{n}',String(plan.scanCalls))}</p><p>{t('wbReviewCalls').replace('{min}',String(plan.minReviewCalls)).replace('{max}',String(plan.maxReviewCalls))} · {plan.reviewModel}</p><p>{t('wbReviewReserve').replace('{n}',(plan.maxReviewCalls*plan.reviewReserveUsd).toFixed(2))}</p>{!plan.configured&&<p role="alert">{t('wbBudgetUnavailable')}</p>}
      {cmd(t('wbQueue'),confirmPlan,true,!plan.configured)}{cmd(t('wbCancel'),()=>setPlan(undefined))}</div>}
    {audio}{mistakes}
  </section>
}
