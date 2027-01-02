import {useEffect,useRef,useState} from 'react'
import {Button} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {BankActivity,BankCommand,BankFilter,BankList,BankQuestion,BankReply} from '../../bank/schema.ts'
import type {LearningTarget} from '../knowledge-intent.ts'
import type {ReadScan} from './materials.tsx'
import {BankActivityView,label} from './bank-activity.tsx'
import {AddQuestion,DecidePoints,QuestionCard,SuggestedPoints,subjects} from './bank-question.tsx'
import css from './bank.module.css'

type Props={zh:boolean;read:ReadScan;target?:LearningTarget|undefined;request:(command:BankCommand)=>Promise<BankReply>;
  onPoint:(id:string)=>void;onMistake:(id:string)=>void;openVersion:(id:string)=>void}
type Editor={mode:'add';question?:BankQuestion;variant:boolean}|{mode:'review'|'suggestions';questions:BankQuestion[]}|{mode:'paper'}
const uid=()=>crypto.randomUUID()

function Filters({value,zh,data,apply}:{value:BankFilter;zh:boolean;data:BankList;apply:(f:BankFilter)=>void}) {
  const [search,setSearch]=useState(value.search??'')
  const books = new Map(data.books.filter(b => !value.subject || b.subject === value.subject).map(b => [b.id, b.title]))
  const inScope = ({ bookId }: { bookId: string }) => value.bookId ? bookId === value.bookId : books.has(bookId)
  const bookLabel = ({ bookId, title }: { bookId: string; title: string }) => value.bookId ? title : books.get(bookId) + ' · ' + title
  const workbooks = new Map(data.workbooks.filter(inScope).map(w => [w.id, bookLabel(w)]))
  const options={manual:zh?'手工录入':'Added manually',workbook:zh?'同步练习册':'Workbooks',school:zh?'学校试卷':'School papers',generated:zh?'系统试卷':'Generated papers',
    mistakes:zh?'错题':'Mistakes',weak:zh?'最近一次答错':'Last answer wrong',suggested:zh?'有知识点建议':'Suggested points',unresolved:zh?'待核对且暂无建议':'Pending without suggestions'}
  const choose=(change:BankFilter)=>apply({...value,offset:0,...change})
  return <div className={css.stack}>
    <form className={css.row} onSubmit={e=>{e.preventDefault();choose({search})}}>
      <input className={css.grow} aria-label={zh?'搜索题库':'Search bank'} type="search" maxLength={200} placeholder={zh?'输入题干或知识点':'Search questions or points'} value={search} onChange={e=>setSearch(e.target.value)}/>
      <Button size="sm" onClick={()=>choose({search})}>{zh?'搜索':'Search'}</Button>
      <select aria-label={zh?'学科':'Subject'} value={value.subject??''} onChange={e=>apply({subject:e.target.value as BankFilter['subject']||undefined,
        source:value.source,status:value.status,search:value.search})}>
        <option value="">{zh?'全部学科':'All subjects'}</option>{Object.entries(subjects(zh)).map(([key,text])=><option key={key} value={key}>{text}</option>)}
      </select>
      <select aria-label={zh?'题目来源':'Source'} value={value.source??''} onChange={e=>choose({source:e.target.value as BankFilter['source']||undefined})}>
        <option value="">{zh?'全部来源':'All sources'}</option>{Object.entries(options).map(([key,text])=><option key={key} value={key}>{text}</option>)}
      </select>
      <select aria-label={zh?'知识点核对状态':'Review status'} value={value.status??''} onChange={e=>choose({status:e.target.value as BankFilter['status']||undefined})}>
        <option value="">{zh?'全部核对状态':'All review states'}</option>{['pending','linked','no-match'].map(k=><option key={k} value={k}>{label(k,zh)}</option>)}
      </select>
      <button type="button" className={css.link} onClick={()=>{setSearch('');apply({})}}>{zh?'清除筛选':'Reset filters'}</button>
    </form>
    <details><summary>{zh?'按教材、练习章节或知识点筛选':'Textbooks, sections and knowledge points'}</summary>
      <div className={css.filters}>
        <label>{zh?'教材':'Textbook'}<select value={value.bookId??''} onChange={e=>choose({bookId:e.target.value||undefined,unitId:undefined,lessonId:undefined,workbookId:undefined,sectionId:undefined})}>
          <option value="">{zh?'全部教材':'All books'}</option>{Array.from(books, ([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
        <label>{zh?'单元':'Unit'}<select value={value.unitId??''} onChange={e=>choose({unitId:Number(e.target.value)||undefined,lessonId:undefined})}>
          <option value="">{zh?'全部单元':'All units'}</option>{data.units.filter(inScope).map(u=><option key={u.id} value={u.id}>{bookLabel(u)}</option>)}</select></label>
        <label>{zh?'课文':'Lesson'}<select value={value.lessonId??''} onChange={e=>choose({lessonId:e.target.value||undefined})}>
          <option value="">{zh?'全部课文':'All lessons'}</option>{data.lessons.filter(l=>inScope(l)&&(!value.unitId||l.unitId===value.unitId)).map(l=><option key={l.id} value={l.id}>{bookLabel(l)}</option>)}</select></label>
        <label>{zh?'练习册':'Workbook'}<select value={value.workbookId??''} onChange={e=>choose({workbookId:e.target.value||undefined,sectionId:undefined})}>
          <option value="">{zh?'全部练习册':'All workbooks'}</option>{Array.from(workbooks, ([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
        <label>{zh?'练习章节':'Section'}<select value={value.sectionId??''} onChange={e=>choose({sectionId:e.target.value||undefined})}>
          <option value="">{zh?'全部章节':'All sections'}</option>{data.sections.filter(s=>value.workbookId?s.workbookId===value.workbookId:workbooks.has(s.workbookId))
            .map(s=><option key={s.id} value={s.id}>{value.workbookId?s.title:workbooks.get(s.workbookId)+' · '+s.title}</option>)}</select></label>
        <label>{zh?'知识点':'Point'}<select value={value.pointId??''} onChange={e=>choose({pointId:e.target.value||undefined})}>
          <option value="">{zh?'全部知识点':'All points'}</option>{data.points.filter(p=>!value.subject||p.subject===value.subject).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      </div>
    </details>
  </div>
}

/** One screen for reviewing assignments and running independent, resumable practice. */
export function Bank({zh,read,target,request,onPoint,onMistake,openVersion}:Props) {
  const [filter,setFilter]=useState<BankFilter>(()=>({mistakeId:target?.mistakeId,pointId:target?.pointId,paperId:target?.paperId,questionIds:target?.questionIds}))
  const [data,setData]=useState<BankList>(),[activity,setActivity]=useState<BankActivity>(),[editor,setEditor]=useState<Editor>()
  const [selection,setSelection]=useState<BankQuestion[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failure,setFailure]=useState('')
  const [title,setTitle]=useState(zh?'专项练习':'Targeted practice'),[mode,setMode]=useState<'online'|'paper'>('online')
  const seq=useRef(0), launch=useRef<string|undefined>(undefined), panel=useRef<HTMLDivElement>(null)
  const ids=selection.map(q=>q.id)
  function show(e:Editor) {setEditor(e);setMessage('');panel.current?.scrollIntoView?.({block:'start'})}
  async function run(c:BankCommand,close=false) {
    const stamp=++seq.current
    setBusy(true);setFailure('');setMessage('')
    try {
      let result=await request(c)
      if (stamp!==seq.current) return
      if (result.kind==='paper') {setEditor(undefined);setSelection([]);openVersion(result.versionId);return}
      if (result.kind==='saved'||close) {
        const next:BankFilter=c.action==='add'&&result.kind==='saved'?{questionIds:result.questionIds}:filter
        setEditor(undefined);setSelection([])
        setMessage(close?(zh?'进度已保存':'Progress saved'):c.action==='suggest'?(zh?'已更新建议，请逐题核对':'Suggestions ready for review'):(zh?'已保存':'Saved'))
        result=await request({action:'list',filter:next})
        if (stamp!==seq.current) return
        setFilter(next)
      } else if(c.action==='list') setFilter(c.filter)
      if (result.kind==='list') {setData(result);setActivity(undefined)}
      if (result.kind==='activity') {setActivity(result.activity);setEditor(undefined);setSelection([])}
    } catch (error) {
      if (stamp===seq.current) setFailure(error instanceof Error?error.message:(zh?'请求失败，请重试':'Request failed. Try again.'))
    } finally {if (stamp===seq.current) setBusy(false)}
  }
  useEffect(()=>{
    if (target?.practice && target.questionIds?.length) {
      launch.current??=uid()
      void run({action:'start',questionIds:target.questionIds,requestId:launch.current,source:'targeted'})
    } else void run({action:'list',filter})
    return ()=>{seq.current++}
  },[])
  const back=()=>void run({action:'list',filter})
  const apply=(next:BankFilter)=>{setSelection([]);setEditor(undefined);void run({action:'list',filter:next})}
  function page(offset:number){void run({action:'list',filter:{...filter,offset}});panel.current?.scrollIntoView?.({block:'start'})}
  const mixed=selection.some(q=>q.subject!==selection[0]?.subject)
  return <div className={`${css.root} study-surface`} aria-busy={busy} ref={panel}>
    {failure&&<div role="alert" className={css.row}><p>{failure}</p><button className={css.link} onClick={back}>{zh?'重新读取':'Reload'}</button></div>}
    {message&&<p role="status">{message}</p>}
    {busy&&!data&&!activity&&<p role="status">{zh?'正在加载题库':'Loading question bank'}</p>}
    {activity?<BankActivityView read={read} key={activity.id+'/'+activity.revision} value={activity} zh={zh} busy={busy} run={run} back={back} onMistake={onMistake}/>:
      data&&<fieldset disabled={busy} className={css.stack}>
        <div className={css.header}><h2>{zh?'题库':'Question bank'} · {data.total}</h2>
          <small>{label('pending',zh)} · {data.pending}</small>
          <Button variant="primary" size="sm" onClick={()=>show({mode:'add',variant:false})}>{zh?'添加题目':'Add question'}</Button></div>
        {data.open.length>0 && <details><summary>{zh?'继续练习与查看批改':'Continue practice and review grades'} · {data.open.length}</summary>
          <div className={css.points}>{data.open.map(item=><button className={css.link} key={item.id} onClick={()=>run({action:'open',attemptId:item.id})}>
            {label(item.source,zh)} · {item.count} {zh?'题':'questions'} · {label(item.status,zh)} · {new Date(item.startedAt).toLocaleString()}</button>)}</div></details>}
        {editor?.mode==='add'?<AddQuestion key={editor.question?.id??'new'} initial={editor.question} variant={editor.variant} subject={filter.subject} zh={zh} run={run} cancel={()=>setEditor(undefined)}/>
          :editor?.mode==='suggestions'?<SuggestedPoints read={read} items={editor.questions} points={data.points} zh={zh} run={run} cancel={()=>setEditor(undefined)}/>
          :editor?.mode==='review'?<DecidePoints read={read} items={editor.questions} points={data.points} zh={zh} run={run} cancel={()=>setEditor(undefined)}/>
          :editor?.mode==='paper'?<div className={css.review}>
            <label>{zh?'试卷标题':'Paper title'}<input value={title} maxLength={160} onChange={e=>setTitle(e.target.value)}/></label>
            <label>{zh?'作答方式':'Mode'}<select value={mode} onChange={e=>setMode(e.target.value==='paper'?'paper':'online')}><option value="online">{zh?'在线作答':'Online'}</option><option value="paper">{zh?'纸面作答':'On paper'}</option></select></label>
            <div className={css.row}><Button variant="primary" size="sm" disabled={!title.trim()} onClick={()=>run({action:'paper',mode,title,requestId:uid(),questionIds:ids,bookId:filter.bookId})}>{zh?'生成试卷草稿':'Create paper draft'}</Button>
              <Button size="sm" onClick={()=>setEditor(undefined)}>{zh?'取消':'Cancel'}</Button></div></div>
          :<>
            <Filters value={filter} apply={apply} data={data} zh={zh}/>
            <div className={css.actions}>
              <button className={css.link} onClick={()=>setSelection(data.questions.every(q=>ids.includes(q.id))?selection.filter(q=>!data.questions.some(p=>p.id===q.id)):[...selection,...data.questions.filter(q=>!ids.includes(q.id))].slice(0,100))}>
                {zh?'全选本页':'Select page'} · {ids.length}/100</button>
              <Button size="sm" disabled={!ids.length} onClick={()=>run({action:'suggest',questionIds:ids})}>{zh?'生成建议':'Suggest points'}</Button>
              {selection.some(q=>q.status==='pending'&&q.candidates.length>0)&&<Button size="sm" onClick={()=>show({mode:'suggestions',questions:selection})}>{zh?'逐题核对建议':'Review suggestions'}</Button>}
              <Button size="sm" disabled={!ids.length||mixed} onClick={()=>show({mode:'review',questions:selection})}>{zh?'批量核对':'Review selection'}</Button>
              <Button size="sm" disabled={!ids.length||mixed} onClick={()=>show({mode:'paper'})}>{zh?'选题组卷':'Build paper'}</Button>
              <Button size="sm" variant="primary" disabled={!ids.length||mixed} onClick={()=>run({action:'start',source:'targeted',questionIds:ids,requestId:uid()})}>{zh?'专项练习':'Practice selected'}</Button>
              {ids.length>0&&<button className={css.link} onClick={()=>setSelection([])}>{zh?'取消选择':'Clear selection'}</button>}
              {mixed&&<small>{zh?'请按学科分别练习和组卷':'Choose a single subject for each activity'}</small>}
            </div>
            {!data.questions.length&&<p>{zh?'暂无符合筛选条件的题目。':'No questions match the current filters.'}</p>}
            {data.questions.map(q=><QuestionCard read={read} key={q.id} q={q} zh={zh} selected={ids.includes(q.id)} onPoint={onPoint} onMistake={onMistake}
              toggle={()=>setSelection(ids.includes(q.id)?selection.filter(x=>x.id!==q.id):[...selection,q].slice(0,100))}
              practice={(source,mistakeId)=>run({action:'start',source,questionIds:[q.id],requestId:uid(),...(mistakeId&&{mistakeIds:[mistakeId]})})}
              review={()=>show({mode:'review',questions:[q]})} edit={variant=>show({mode:'add',question:q,variant})}/>)}
            {data.total>data.questions.length&&<div className={css.row}>
              <Button size="sm" disabled={data.offset===0} onClick={()=>page(Math.max(0,data.offset-20))}>{zh?'上一页':'Previous'}</Button>
              <small>{data.offset+1}–{data.offset+data.questions.length} / {data.total}</small>
              <Button size="sm" disabled={data.offset+data.questions.length>=data.total} onClick={()=>page(data.offset+20)}>{zh?'下一页':'Next'}</Button></div>}
          </>}
      </fieldset>}
  </div>
}
