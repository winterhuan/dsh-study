import {useState} from 'react'
import {Button} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {BankCommand,BankQuestion,BankList,BankDecision} from '../../bank/schema.ts'
import {QuestionMaterials,type ReadScan} from './materials.tsx'
import {label} from './bank-activity.tsx'
import css from './bank.module.css'

type Subject=Exclude<BankQuestion['subject'],'other'>
type Send=(command:BankCommand)=>void
export function subjects(zh:boolean) {return {math:zh?'数学':'Math',chinese:zh?'语文':'Chinese',english:zh?'英语':'English'}}

export function AddQuestion({zh,initial,variant,subject:initialSubject,cancel,run}:{
  zh:boolean;initial?:BankQuestion|undefined;variant:boolean;subject:Subject|undefined;cancel:()=>void;run:Send
}) {
  const [subject,setSubject]=useState<Subject>(initial&&initial.subject!=='other'?initial.subject:initialSubject??'math')
  const [stem,setStem]=useState(initial?.stem??''),[reference,setReference]=useState(variant?'':initial?.reference??'')
  const [explanation,setExplanation]=useState(variant?'':initial?.explanation??''),[type,setType]=useState(initial?.type??'fill')
  const data={stem:stem.trim(),reference,explanation,type}
  return <section className={css.entry}>
    <h3>{variant?(zh?'添加变式题':'Add a variant'):initial?(zh?'修改题目':'Edit question'):(zh?'添加题目':'New question')}</h3>
    <div className={css.row}>
      <label>{zh?'学科':'Subject'}<select value={subject} disabled={!!initial} onChange={e=>setSubject(e.target.value as Subject)}>
        {Object.entries(subjects(zh)).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label>{zh?'题型':'Type'}<select value={type} onChange={e=>setType(e.target.value)}>
        <option value="fill">{zh?'填空':'Fill in'}</option><option value="short-answer">{zh?'简答':'Short answer'}</option>
        <option value="calculation">{zh?'计算':'Calculation'}</option><option value="reading">{zh?'阅读':'Reading'}</option>
      </select></label>
    </div>
    <label>{zh?'题干':'Prompt'}<textarea rows={3} maxLength={8000} value={stem} onChange={e=>setStem(e.target.value)}/></label>
    <label>{zh?'参考答案（选填）':'Reference answer (optional)'}<input value={reference} maxLength={8000} onChange={e=>setReference(e.target.value)}/></label>
    <label>{zh?'解析（选填）':'Explanation (optional)'}<textarea value={explanation} maxLength={8000} onChange={e=>setExplanation(e.target.value)}/></label>
    <div className={css.row}><Button size="sm" onClick={cancel}>{zh?'取消':'Cancel'}</Button>
      <Button size="sm" variant="primary" disabled={!data.stem||(variant&&data.stem===initial?.stem)} onClick={()=>run(initial&&!variant?
        {action:'edit',id:initial.id,revision:initial.revision,...data}:{action:'add',subject,pointIds:[],...data,...(variant&&initial&&{variantOf:initial.id})})}>
        {zh?'保存题目':'Save question'}</Button></div>
  </section>
}

type ReviewProps={zh:boolean;items:BankQuestion[];points:BankList['points'];run:Send;cancel:()=>void;read:ReadScan}

function QuestionLocation({ question }: { question: BankQuestion }) {
  return question.sections.map(section => <small key={section.id}>
    {section.workbook} / {section.title} · {section.number}
  </small>)
}

/** Every choice is local to one question. Skipping a row preserves its current review. */
export function SuggestedPoints({zh,items,run,cancel,read}:ReviewProps) {
  const [checked,setChecked]=useState(new Set<string>())
  const decisions:BankDecision[]=[]
  for (const item of items) {
    if (item.status!=='pending') continue
    const chosen=item.candidates.filter((_,i)=>checked.has(item.id+'/'+i))
    if (chosen.length) decisions.push({id:item.id,revision:item.revision,status:'linked',
      pointIds:chosen.flatMap(p=>p.id?[p.id]:[]),newPoints:chosen.filter(p=>!p.id).map(p=>p.name)})
  }
  const tooMany=decisions.some(d=>d.pointIds.length+(d.newPoints?.length??0)>20)
  return <section className={css.review}>
    <h3>{zh?'逐题核对建议':'Review suggestions by question'}</h3>
    <p>{zh?'只保存勾选的知识点。未勾选的题目保持原状。':'Only checked points will be saved. Skipped questions stay unchanged.'}</p>
    {items.map(item=><article className={css.entry} key={item.id}>
      <QuestionLocation question={item}/>
      <b>{item.stem}</b>
      <QuestionMaterials materials={item.materials} read={read} zh={zh}/>
      {item.status!=='pending'||!item.candidates.length?<small>{zh?'没有待确认的建议':'No pending suggestions'}</small>:
        item.candidates.map((p,i)=>{
          const key=item.id+'/'+i
          return <label className={css.check} key={key}><input type="checkbox" checked={checked.has(key)} onChange={()=>{
            const next=new Set(checked)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            setChecked(next)
          }}/><span>{p.name} · {p.id?'':(zh?'补充知识点 · ':'Add point · ')}{p.reason}</span></label>
        })}
    </article>)}
    {tooMany&&<p role="alert">{zh?'每道题最多关联 20 个知识点。':'Choose up to 20 points per question.'}</p>}
    <div className={css.row}>
      <Button size="sm" variant="primary" disabled={!decisions.length||tooMany} onClick={()=>run({action:'review',decisions})}>
        {zh?'保存所选关联':'Save chosen links'} · {decisions.length} {zh?'题':'questions'}</Button>
      <Button size="sm" onClick={cancel}>{zh?'取消':'Cancel'}</Button>
    </div>
  </section>
}

export function DecidePoints({zh,items,points,run,cancel,read}:ReviewProps) {
  const first=items[0]!, shared=items.length>1
  const [search,setSearch]=useState('')
  const [chosen,setChosen]=useState<string[]>(shared?[]:first.points.map(item=>item.id))
  const [extra,setExtra]=useState<string[]>([])
  const matches=points.filter(p=>p.subject===first.subject&&p.name.toLowerCase().includes(search.toLowerCase().trim()))
  const count=chosen.length+extra.length, valid=items.every(q=>q.subject===first.subject)
  const toggle=(id:string)=>setChosen(prev=>prev.includes(id)?prev.filter(p=>p!==id):[...prev,id])
  const draft=(name:string)=>setExtra(prev=>prev.includes(name)?prev.filter(p=>p!==name):[...prev,name])
  const commit=(status:BankDecision['status'])=>run({action:'review',decisions:items.map(q=>({id:q.id,revision:q.revision,status,
    pointIds:status==='linked'?chosen:[],newPoints:status==='linked'?extra:[]}))})
  return <section className={css.review}>
    <h3>{zh?'核对知识点':'Review knowledge points'} · {items.length} {zh?'题':'questions'}</h3>
    {!valid?<p>{zh?'请分学科核对。':'Review one subject at a time.'}</p>:<>
      {shared ? <details>
        <summary>{zh?'保存后将替换所选题目的全部关联。':'Saving replaces all links for the selected questions.'}</summary>
        {items.map(item => <article className={css.entry} key={item.id}>
          <QuestionLocation question={item}/><p>{item.stem}</p>
        </article>)}
      </details> : <><QuestionLocation question={first}/><p>{first.stem}</p></>}
      {!shared&&<QuestionMaterials materials={first.materials} read={read} zh={zh}/>}
      {!shared&&!!first.candidates.length&&<div className={css.row}><span>{zh?'待核对建议':'Suggestions'}</span>
        {first.candidates.map(p=><label className={css.check} key={p.id??p.name}>
          <input type="checkbox" checked={p.id?chosen.includes(p.id):extra.includes(p.name)} onChange={()=>p.id?toggle(p.id):draft(p.name)}/>{p.name} · {p.reason}</label>)}</div>}
      <div className={css.row}>
        {chosen.map(id=><button key={id} className={css.chip} onClick={()=>toggle(id)}>{points.find(p=>p.id===id)?.name} ×</button>)}
        {extra.map(name=><button key={name} className={css.chip} onClick={()=>draft(name)}>{name} ×</button>)}
      </div>
      <div className={css.row}>
        <label className={css.grow}>{zh?'搜索或新增知识点':'Find or add a point'}<input type="search" maxLength={300} value={search} onChange={e=>setSearch(e.target.value)}/></label>
        {search.trim()&&!matches.some(p=>p.name===search.trim())&&<Button size="sm" onClick={()=>{draft(search.trim());setSearch('')}}>{zh?'作为新知识点加入':'Add as a new point'}</Button>}
      </div>
      <div className={css.points}>{matches.map(p=><label key={p.id} className={css.check}><input type="checkbox" checked={chosen.includes(p.id)} onChange={()=>toggle(p.id)}/>{p.name}</label>)}</div>
    </>}
    <div className={css.row}>
      <Button size="sm" variant="primary" disabled={!valid||!count||count>20} onClick={()=>commit('linked')}>{zh?'保存关联':'Save links'} · {count}</Button>
      <Button size="sm" disabled={!valid} onClick={()=>commit('no-match')}>{zh?'确认暂无对应知识点':'Confirm no match'}</Button>
      <Button size="sm" disabled={!valid} onClick={()=>commit('pending')}>{zh?'设为待核对':'Mark pending'}</Button>
      <Button size="sm" onClick={cancel}>{zh?'取消':'Cancel'}</Button>
    </div>
  </section>
}

export function QuestionCard({zh,q,read,selected,toggle,review,edit,practice,onPoint,onMistake}:{
  zh:boolean;q:BankQuestion;read:ReadScan;selected:boolean;toggle:()=>void;review:()=>void;edit:(variant:boolean)=>void;
  practice:(source:'targeted'|'redo'|'correction'|'variant',mistakeId?:string)=>void;onPoint:(id:string)=>void;onMistake:(id:string)=>void
}) {
  const effective=q.answers.filter(a=>a.confirmed&&['correct','wrong','partial'].includes(a.judgment))
  return <article className={css.entry}>
    <div className={css.row}><label className={css.check}><input type="checkbox" checked={selected} onChange={toggle}/>
      {q.subject==='other'?(zh?'其他':'Other'):subjects(zh)[q.subject]} · {label(q.status,zh)}</label>
      <QuestionLocation question={q}/>
      {!!effective.length&&<small>{zh?'答对':'Correct'} {effective.filter(a=>a.judgment==='correct').length}/{effective.length}</small>}
    </div>
    <h3>{q.stem}</h3>
    <QuestionMaterials materials={q.materials} read={read} zh={zh}/>
    <div className={css.row}>
      {q.points.map(p=><button className={css.chip} key={p.id} onClick={()=>onPoint(p.id)}>{p.name}</button>)}
      {!!q.candidates.length&&<small>{zh?'候选':'Suggested'} · {q.candidates.map(c=>c.name).join('、')}</small>}
      <button className={css.link} onClick={review}>{zh?'核对知识点':'Review points'}</button>
      {q.manual&&<button className={css.link} onClick={()=>edit(false)}>{zh?'修改题目':'Edit question'}</button>}
      {q.subject!=='other'&&<button className={css.link} onClick={()=>edit(true)}>{zh?'添加变式题':'Add variant'}</button>}
      <Button size="sm" variant="outline" onClick={()=>practice(q.variant?'variant':'targeted')}>{zh?'练习本题':'Practice'}</Button>
    </div>
    <details><summary>{zh?'参考答案、解析与历史作答':'Reference, explanation and history'} · {q.answers.length}</summary>
      <div className={css.stack}>
        <p>{q.reference||(zh?'暂无参考答案':'No reference answer')}</p>{q.explanation&&<p>{q.explanation}</p>}
        {q.answers.map(a=><div className={css.history} key={a.id}>
          <div className={css.row}><small>{label(a.source,zh)} · {a.at===null?(zh?'日期未知':'Unknown date'):new Date(a.at).toLocaleDateString()}</small>
            <b>{label(a.judgment,zh)}</b><span>{a.response??(zh?'未记录首次答案':'Original answer unavailable')}</span>
            {a.correctedResponse&&<span>{zh?'订正':'Correction'} · {a.correctedResponse}</span>}</div>
          {a.mistakeId&&<div className={css.row}>
            <button className={css.link} onClick={()=>onMistake(a.mistakeId!)}>{zh?'查看错题':'Mistake'}</button>
            <button className={css.link} onClick={()=>practice('correction',a.mistakeId!)}>{zh?'订正':'Correct'}</button>
            <button className={css.link} onClick={()=>practice('redo',a.mistakeId!)}>{zh?'原题重做':'Retry original'}</button>
          </div>}
        </div>)}
      </div>
    </details>
  </article>
}
