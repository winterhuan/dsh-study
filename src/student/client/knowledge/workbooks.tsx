import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudentSessionId, WorkbookCommand, WorkbookPage, WorkbookQuestion, WorkbookReply, WorkbookSummary } from '../../types.ts'
import type { KnowledgeBook } from '../../knowledge/schema.ts'
import type { Translate } from './copy.ts'
import css from './workbooks.module.css'

/** Session-scoped calls use the existing student remote boundary. */
export type WorkbookAction = (id: StudentSessionId, command: WorkbookCommand, signal: AbortSignal) => Promise<WorkbookReply>
interface Props {
  books: KnowledgeBook[]
  sessionId: StudentSessionId
  t: Translate
  workbook: WorkbookAction
  lessonId?: string
  audio?: ReactNode
  mistakes?: ReactNode
  manage?: () => void
  notify?: ((message:string, success:boolean)=>void) | undefined
  onRefresh?: () => void
}

const labels = {correct:'wbCorrect', wrong:'wbWrong', pending:'wbPending', unclear:'wbUnclear', blank:'wbBlank', none:'wbNone'} as const
const progress = (t:Translate,d:number,n:number,w:number) => t('wbProgress').replace('{d}',String(d)).replace('{n}',String(n)).replace('{w}',String(w))
const states = { photo:'wbPhotoOnly', edit:'wbNext', review:'wbNext', draft:'wbContinuing', ready:'wbOpen', complete:'wbDone' } as const
const maxSize = 20 * 1024 * 1024
const types = 'image/jpeg,image/png,image/webp'
function image(file: File,t:Translate):Promise<string>{
  if(file.size>maxSize||!file.size||!types.split(',').includes(file.type))throw new Error(t('wbSize'))
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result).split(',')[1]!)
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
}
function blank(i:number):WorkbookQuestion{
  return {number:String(i+1),prompt:'',reference:'',response:'',status:'blank',teacher:'none'}
}
function suggested(q:WorkbookQuestion):WorkbookQuestion['status'] {
  if(!q.response.trim())return 'blank'
  const byKey=q.reference.trim()?q.reference.trim()===q.response.trim()?'correct':'wrong':undefined
  if(q.teacher==='unclear'||(byKey&&q.teacher!=='none'&&q.teacher!==byKey))return 'pending'
  return q.teacher!=='none'?q.teacher:byKey==='correct'?'correct':'pending'
}
function prepare(p:WorkbookPage){
  return {...p,questions:p.questions.map(q=>q.status==='pending'?{...q,status:suggested(q)}:q)}
}

/** Keep each directory and draft bound to the workspace and selected lesson. */
export function Workbooks({books,sessionId,t,workbook,lessonId,audio,mistakes,manage,notify,onRefresh}:Props){
  const eligible=books.filter(b=>b.book.enabled!==false&&b.book.subject!=='other'&&b.indexState==='current'&&b.index)
  const [catalog,setCatalog]=useState<WorkbookReply>({})
  const [selectedBookId,setBookId]=useState(eligible[0]?.book.id??'')
  const bookId=eligible.some(b=>b.book.id===selectedBookId)?selectedBookId:eligible[0]?.book.id??''
  const [selected,setSelected]=useState('')
  const [page,setPage]=useState<WorkbookPage>()
  const [title,setTitle]=useState('')
  const [filter,setFilter]=useState('')
  const [files,setFiles]=useState<File[]>([])
  const [start,setStart]=useState(1)
  const [mode,setMode]=useState<'view'|'edit'|'answer'|'history'>('view')
  const [photo,setPhoto]=useState('')
  const [src,setSrc]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [confirm,setConfirm]=useState<'retake'|'save'>()
  const [saved,setSaved]=useState(0)
  const ref=useRef<AbortController|null>(null)
  const fileInput=useRef<HTMLInputElement>(null)
  const all=catalog.books??[]
  const workbooks=all.filter(w=>w.bookId===bookId&&!w.archived)
  const pages=(catalog.pages??[]).filter(p=>workbooks.some(w=>w.id===p.workbookId)&&(!lessonId||p.lessons.includes(lessonId)))
  const workbookId=workbooks.find(w=>w.id===selected)?.id??workbooks.find(w=>pages.some(p=>p.workbookId===w.id))?.id??workbooks[0]?.id
  const current=workbooks.find(w=>w.id===workbookId)
  const rows=pages.filter(p=>p.workbookId===workbookId)
  const book=eligible.find(b=>b.book.id===bookId)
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
    setPage(undefined);setPhoto('');setSrc('');setMode('view');setConfirm(undefined);setError('')
  }
  function display(p:WorkbookPage,next?:typeof mode){
    setPage(prepare(p));setConfirm(undefined)
    const view=next??(['photo','edit','review'].includes(p.state)?'edit':'view')
    setMode(view)
    setPhoto(view==='edit'?p.sourceId:'')
  }
  function open(id:string){
    run(async signal=>{
      const data=await call({action:'page',pageId:id},signal)
      if(data.page)display(data.page)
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
      setSaved(0)
      try{
        for(const file of files){
          signal.throwIfAborted()
          const data=await call({action:'upload',workbookId,number:start+added.length,data:await image(file,t)},signal)
          if(data.page)added.push(data.page)
          setSaved(added.length)
        }
        setFiles([]);setStart(start+added.length)
        if(fileInput.current)fileInput.current.value=''
        if(recognize)for(const p of added){
          if(p.state==='photo')await call({action:'recognize',pageId:p.id,revision:p.revision},signal)
        }
      }finally{if(!signal.aborted)await refresh(signal)}
    })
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
  const chooseBook=(id:string)=>{close();setBookId(id);setSelected('');setFiles([]);setSaved(0);setStart(1)}
  const listRow=(r:WorkbookSummary)=>{
    const names=lessons.filter(l=>r.lessons.includes(l.id)).map(l=>l.title).join(' · ')
    if(filter&&![r.title,names,current?.title,String(r.number)].join(' ').toLowerCase().includes(filter.toLowerCase()))return null
    return <div key={r.id} className={css.row}><div><strong>{t('wbHeader').replace('{n}',String(r.number))}　{r.title||names}</strong>
      <p>{r.title?names:''} {r.total?progress(t,r.done,r.total,r.wrong):''}</p>
      {r.indexHash&&r.indexHash!==book?.index?.review.candidateSha256&&<p>{t('wbStale')}</p>}
      {r.written>r.done&&<small>{t('wbMixed').replace('{n}',String(r.written))} {r.marked?t('wbChecked'):''}</small>}</div>
      {cmd(t(states[r.state]),()=>open(r.id),r.state==='ready'||r.state==='draft')}</div>
  }
  const pageTitle=page?t('wbHeader').replace('{n}',String(page.number)):''
  const chosen=current&&<div className={css.row}><select aria-label={t('workbooks')} value={current.id} onChange={e=>{close();setSelected(e.target.value);setFiles([]);setStart(1);setSaved(0)}}>
    {workbooks.map(w=><option key={w.id} value={w.id}>{w.title}</option>)}</select>
    {!lessonId&&cmd(t('wbOff'),()=>mutate({action:'archive',workbookId:current.id,archived:true}))}</div>
  const directory=<>
    {!lessonId&&<><div className={css.row}><label>{t('wbSelect')}<select value={bookId} onChange={e=>chooseBook(e.target.value)}>{eligible.map(b=><option key={b.book.id} value={b.book.id}>{b.book.title}</option>)}</select></label>
      <label>{t('wbName')}<input value={title} maxLength={120} onChange={e=>setTitle(e.target.value)}/></label>
      {cmd(t('wbCreate'),()=>{const id=crypto.randomUUID();run(async signal=>{await call({action:'create',title,bookId,id},signal);await refresh(signal);setSelected(id);setTitle('');setFiles([]);setStart(1)})},true,!title.trim()||!book)}</div>
      {all.filter(w=>w.archived&&w.bookId===bookId).map(w=><div className={css.row} key={w.id}>{w.title} · {t('wbArchived')}{cmd(t('wbOn'),()=>mutate({action:'archive',workbookId:w.id,archived:false}))}</div>)}</>}
    {chosen}
    {!current&&<div className={css.row}>{t(lessonId?'wbNoBook':'wbNoWork')}{manage&&cmd(t('wbCreate'),manage)}</div>}
    {current&&!lessonId&&<details open={!rows.length} className={css.importer}><summary>{t('wbNew')}</summary>
      <div className={css.row}><label>{t('wbStart')}<input type="number" min={1} max={9999} value={start} onChange={e=>setStart(Number(e.target.value))}/></label>
      <label>{t('wbPhotos')}<input key={current.id} ref={fileInput} type="file" accept={types} multiple onChange={e=>{setFiles(Array.from(e.target.files??[]));setSaved(0)}}/></label>
      <label>{t('wbCamera')}<input type="file" capture="environment" accept={types} onChange={e=>{setFiles(Array.from(e.target.files??[]));setSaved(0);if(fileInput.current)fileInput.current.value=''}}/></label></div>
      <small>{t('wbUploadHelp')}</small>
      {!!files.length&&<ol start={start}>{files.map((f,i)=><li key={i}>{f.name}</li>)}</ol>}
      <p>{t('wbVision')}</p><div className={css.row}>{cmd(t('wbKeep'),()=>upload(false),true,!files.length)}{cmd(t('wbAuto'),()=>upload(true),false,!files.length)}</div>
    </details>}
    {saved>0&&<p role="status">{t('wbPartial').replace('{n}',String(saved))}</p>}
    {current&&<><div className={css.row}><h3>{t('wbDirectory')}</h3>{rows.length>3&&<input type="search" placeholder={t('wbFilter')} value={filter} onChange={e=>setFilter(e.target.value)}/>}</div>
    {lessonId&&!rows.length&&<div className={css.row}>{t('wbNoPages')}{manage&&cmd(t('wbNew'),manage)}</div>}
    {rows.map(listRow)}</>}
  </>
  function detail(p:WorkbookPage){
    const done=new Set(p.results.filter(r=>r.round===p.round).map(r=>r.index))
    const edit=mode==='edit', answering=mode==='answer', stale=p.indexHash!==book?.index?.review.candidateSha256
    const outstanding=p.questions.filter((_,i)=>!done.has(i))
    const wrong=outstanding.filter(q=>q.status==='wrong').length
    const skipped=outstanding.filter(q=>q.status==='blank').length
    const locked=p.state==='review'||!!p.results.length
    const patch=(changes:Partial<WorkbookPage>)=>{setConfirm(undefined);setPage({...p,...changes})}
    const change=(i:number,changes:Partial<WorkbookQuestion>)=>{
      const q={...p.questions[i]!,...changes}
      if(changes.response!==undefined||changes.teacher!==undefined||changes.reference!==undefined)q.status=suggested(q)
      patch({questions:p.questions.map((v,j)=>j===i?q:v)})
    }
    const write={pageId:p.id,revision:p.revision}
    const save=(final:boolean)=>{if(!p.lessons.length||!p.questions.length||!book?.index){setError(t('wbInput'));return}
      mutate({action:'save',...write,number:p.number,lessons:p.lessons,indexHash:book.index.review.candidateSha256,title:p.title,date:p.date,questions:p.questions,confirm:final},final?'view':'edit')}
    const answer=(submit:boolean)=>mutate({action:'answer',...write,answers:p.questions.map(q=>q.response),submit},submit?'edit':'view')
    const showImage=<div className={css.stack}>
      <div className={css.row}>{cmd(t('wbShow'),()=>setPhoto(photo?'':p.sourceId))}
      {photo&&<select aria-label={t('wbImage')} value={photo} onChange={e=>setPhoto(e.target.value)}>{p.photos.map((v,i)=><option key={v.id} value={v.id}>{v.id===p.answerKey?t('wbKeyPhoto'):t('wbImage')} {i+1}</option>)}</select>}</div>
      {photo&&src&&<a href={src} target="_blank" rel="noreferrer"><img className={css.photo} alt={pageTitle} src={src}/></a>}
    </div>
    return <><div className={css.row}><h3>{current?.title} · {pageTitle}</h3>{cmd(t('wbBack'),close)}</div>
    {stale&&p.indexHash&&<p role="alert">{t('wbStale')}</p>}
    {p.questions.length>0&&<p>{progress(t,done.size,p.questions.length,p.results.filter(r=>r.round===p.round&&r.question.status==='wrong').length)}</p>}
    {edit?<div className={css.stack}>
      {showImage}
      {p.state==='photo'&&<><p>{t('wbVision')}</p><div className={css.row}>{cmd(t('wbRecognize'),()=>mutate({action:'recognize',...write},'edit'),true)}
      {!p.questions.length&&cmd(t('wbManual'),()=>patch({questions:[blank(0)],state:'edit'}))}</div></>}
      {p.state!=='review'&&p.state!=='complete'&&<details><summary>{t('wbPhotos')}</summary>{photoField(t('wbPhoto'),'work')}{photoField(t('wbKey'),'key')}</details>}
      <div className={css.row}><label>{t('wbNumber')}<input type="number" min={1} max={9999} value={p.number} onChange={e=>patch({number:Number(e.target.value)})}/></label>
      <label>{t('wbBookTitle')}<input value={p.title} maxLength={240} onChange={e=>patch({title:e.target.value})}/></label></div>
      <details open={!p.lessons.length||stale}><summary>{t('wbLesson')} · {lessons.filter(l=>p.lessons.includes(l.id)).map(l=>l.title).join(' / ')}</summary>
        <div className={css.links}>{lessons.map(l=><label key={l.id}><input type="checkbox" checked={p.lessons.includes(l.id)} onChange={e=>patch({lessons:e.target.checked?[...p.lessons,l.id]:p.lessons.filter(v=>v!==l.id)})}/>{l.unit} · {l.title}</label>)}</div>
      </details>
      {p.submitted===null&&<label>{t('wbDate')}<input type="date" value={p.date} onChange={e=>patch({date:e.target.value})}/></label>}
      {p.questions.map((q,i)=>done.has(i)?<p key={i}>{q.number} · {t(labels[q.status])} · {q.prompt}</p>:<div key={i} className={css.question}>
        <div className={css.row}><label>{t('wbQuestion')}<input value={q.number} readOnly={locked} maxLength={40} onChange={e=>change(i,{number:e.target.value})}/></label>
          {!locked&&cmd(t('wbRemove'),()=>patch({questions:p.questions.filter((_,j)=>i!==j)}))}</div>
        <label>{t('wbPrompt')}<textarea readOnly={locked} value={q.prompt} onChange={e=>change(i,{prompt:e.target.value})}/></label>
        <div className={css.row}><label>{t('wbHand')}<input value={q.response} onChange={e=>change(i,{response:e.target.value})}/></label>
        <label>{t('wbReference')}<input value={q.reference} onChange={e=>change(i,{reference:e.target.value})}/></label></div>
        <div className={css.row}><label>{t('wbMark')}<select value={q.teacher} onChange={e=>{const teacher=e.target.value;if(teacher==='correct'||teacher==='wrong'||teacher==='none'||teacher==='unclear')change(i,{teacher})}}>
          {(['none','correct','wrong','unclear'] as const).map(v=><option value={v} key={v}>{t(labels[v])}</option>)}</select></label>
        <label>{t('wbDecision')}<select value={q.status} onChange={e=>{const status=e.target.value;if(status==='blank'||status==='correct'||status==='wrong'||status==='pending')change(i,{status})}}>
          {(['blank','pending','unclear','correct','wrong'] as const).map(v=><option value={v} key={v} disabled={v==='unclear'||(v==='blank'?!!q.response.trim():!q.response.trim())}>{t(labels[v])}</option>)}</select></label></div>
        {q.reference.trim()&&q.response.trim()&&['correct','wrong'].includes(q.teacher)&&(q.teacher==='correct')!==(q.reference.trim()===q.response.trim())&&<p>{t('wbConflict')}</p>}
      </div>)}
      {!locked&&cmd(t('wbAddQ'),()=>patch({questions:[...p.questions,blank(p.questions.length)]}),false,p.questions.length>=100)}
      {!!p.questions.length&&<div className={css.actions}>{confirm==='save'?<><span>{t('wbConfirm').replace('{w}',String(wrong)).replace('{n}',String(skipped))}</span>{cmd(t('wbCancel'),()=>setConfirm(undefined))}{cmd(t('wbFinal'),()=>save(true),true)}</>:<>{cmd(t('wbSave'),()=>save(false))}{cmd(t('wbCheck'),()=>setConfirm('save'),true)}</>}</div>}
    </div>:mode==='history'?<>
      {cmd(t('wbCurrent'),()=>setMode('view'))}
      {p.results.map(r=><div className={css.question} key={r.round+'-'+r.index}><small>{t('wbDates').replace('{n}',String(r.round+1))} · {r.at?new Date(r.at).toLocaleDateString():t('wbUnknown')}</small><h3>{r.question.number}　{r.question.prompt}</h3>
        <p>{t(labels[r.question.status])} · {r.question.response}</p>{r.question.reference&&<p>{t('wbReference')} · {r.question.reference}</p>}</div>)}
    </>:<>
      {!answering&&<div className={css.row}>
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
  return <section className={css.root} aria-label={t('workbooks')}>
    <div className={css.row}><h2>{t(lessonId?'practiceBook':'workbooks')}</h2>{cmd(t('wbRetry'),()=>{if(!eligible.length)onRefresh?.();run(async signal=>{await refresh(signal);if(page){const result=await call({action:'page',pageId:page.id},signal);if(result.page)display(result.page)}})})}</div>
    {error&&<p role="alert" className={css.alert}>{error}</p>}
    {busy&&<progress aria-label={t('loading')}/>}
    <fieldset disabled={busy}>{!eligible.length?<p>{t('wbNeedBook')}</p>:page?detail(page):directory}</fieldset>
    {audio}{mistakes}
  </section>
}
