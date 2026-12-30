import { useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SectionItem, WorkbookAssignment, WorkbookCommand, WorkbookPage, WorkbookReply, WorkbookSection } from '../../workbooks/schema.ts'
import { QuestionMaterials, type ReadScan } from './materials.tsx'
import type { Translate } from './copy.ts'
import css from './workbooks.module.css'

type Submission = Extract<WorkbookCommand,{action:'section-work'}>

export function SectionPractice({section,items,t,zh,submit,back,open,read}: {
  section:WorkbookSection; items:SectionItem[]; read:ReadScan; t:Translate; zh:boolean
  submit:(command:Submission)=>void; back:()=>void; open:(id:string)=>void
}) {
  const [draft,setDraft]=useState(()=>items.map(({questionId,revision,question})=>({questionId,revision,response:question.response} as Submission['items'][number])))
  const [confirm,setConfirm]=useState(false)
  const complete=items.every(item=>item.phase==='complete'), review=items.some(item=>item.phase==='review')
  const send=(operation:Submission['operation'])=>submit({action:'section-work',workbookId:section.workbookId,sectionId:section.id,items:draft,operation})
  function update(i:number,fields:Partial<Submission['items'][number]>) {
    setDraft(entries=>entries.map((entry,j)=>i===j?{...entry,...fields}:entry))
  }
  return <div className={css.stack}>
    <div className={css.row}><h3>{section.title}</h3><Button size="sm" variant="outline" onClick={back}>{t('wbBack')}</Button></div>
    {items.map(({question:q,phase,questionId,pageId,materials},i)=>{
      if (review && phase!=='review' || !complete && phase==='complete') return null
      return <div key={questionId} className={css.question}>
        <h3>{q.number}　{q.prompt}</h3>
        <QuestionMaterials materials={materials} read={read} zh={zh}/>
        {phase==='edit'?<Button size="sm" variant="outline" onClick={()=>open(pageId)}>{t('wbPageManage')}</Button>:
          complete||review?<>
            <p>{t('wbAnswer')} · {q.response}</p>
            {q.reference&&<p>{t('wbReference')} · {q.reference}</p>}
            {review?<div className={css.toolButtons}>{(['correct','partial','wrong'] as const).map(judgment=><Button key={judgment} size="sm"
              variant={draft[i]!.judgment===judgment?'primary':'outline'} aria-pressed={draft[i]!.judgment===judgment}
              onClick={()=>update(i,{judgment})}>{t(judgment==='correct'?'wbCorrect':judgment==='partial'?'wbPartlyCorrect':'wbWrong')}</Button>)}</div>:
              <strong>{t(q.status==='correct'?'wbCorrect':q.status==='partial'?'wbPartlyCorrect':'wbWrong')}</strong>}
          </>:<label>{t('wbAnswer')}<textarea maxLength={8000} value={draft[i]!.response} onChange={e=>update(i,{response:e.target.value})}/></label>}
      </div>
    })}
    <div className={css.actions}>
      {complete?<>{confirm&&<><span>{t('wbConfirmRetake')}</span><Button size="sm" variant="outline" onClick={()=>setConfirm(false)}>{t('wbCancel')}</Button></>}
        <Button size="sm" variant="primary" onClick={()=>confirm?send('retake'):setConfirm(true)}>{t('wbRetake')}</Button></>:
        review?<Button size="sm" variant="primary" disabled={items.some((item,i)=>item.phase==='review'&&!draft[i]!.judgment)} onClick={()=>send('grade')}>{t('wbFinal')}</Button>:
        <><Button size="sm" variant="outline" onClick={()=>send('draft')}>{t('wbSave')}</Button>
          <Button size="sm" variant="primary" disabled={!draft.some((entry,i)=>items[i]!.phase!=='complete'&&entry.response.trim())} onClick={()=>send('submit')}>{t('wbSubmit')}</Button></>}
    </div>
    {complete && <details><summary>{zh?'管理原始资料':'Manage scans'}</summary><div className={css.toolButtons}>
      {section.pageIds.map((id,i)=><Button key={id} variant="outline" size="sm" onClick={()=>open(id)}>{t('wbPageManage')} · {i+1}</Button>)}
    </div></details>}
  </div>
}

export function AssignQuestions({page,lessons,units,zh,t,save}: {
  page:WorkbookPage; lessons:{id:string;title:string;unit:string}[]; units:NonNullable<WorkbookReply['units']>; zh:boolean; t:Translate
  save:(values:(WorkbookAssignment|null)[])=>void
}) {
  const [values,setValues]=useState(()=>page.questions.map((_,i)=>page.assignments?.[i]??null))
  const set=(i:number,value:WorkbookAssignment|null)=>setValues(rows=>rows.map((row,j)=>i===j?value:row))
  return <details className={css.fold}><summary>{zh?'逐题分配章节':'Assign questions to sections'}</summary>
    <div className={css.foldBody}>
      {page.questions.map((q,i)=>{
        const value=values[i]
        return <div key={i} className={css.stack}>
          <label>{q.number} · {q.prompt}<select aria-label={zh?`第 ${q.number} 题的练习章节`:`Section for question ${q.number}`} value={value?.kind??'auto'} onChange={e=>{
            switch (e.target.value) {
              case 'lessons': set(i,{kind:'lessons',lessons:[]});break
              case 'whole': set(i,{kind:'whole',title:zh?'期末自测':'Final assessment'});break
              case 'unit': set(i,{kind:'unit',unitId:units[0]!.unitId});break
              case 'pending': set(i,{kind:'pending'});break
              default:set(i,null)
            }
          }}>
            <option value="auto">{zh?'沿用原范围':'Original scope'}</option>
            <option value="lessons">{zh?'单课或多课':'One or more lessons'}</option>
            {!!units.length&&<option value="unit">{zh?'单元综合':'Unit review'}</option>}
            <option value="whole">{zh?'全册综合':'Whole book'}</option>
            <option value="pending">{zh?'待核对':'Unassigned'}</option>
          </select></label>
          {value?.kind==='lessons'&&<div className={css.links}>{lessons.map(l=><label key={l.id}><input type="checkbox" checked={value.lessons.includes(l.id)}
            onChange={e=>set(i,{kind:'lessons',lessons:e.target.checked?[...value.lessons,l.id]:value.lessons.filter(id=>id!==l.id)})}/>{l.unit} · {l.title}</label>)}</div>}
          {value?.kind==='unit'&&<select aria-label={zh?'单元':'Unit'} value={value.unitId} onChange={e=>set(i,{kind:'unit',unitId:Number(e.target.value)})}>{units.map(u=><option key={u.unitId} value={u.unitId}>{u.title}</option>)}</select>}
          {value?.kind==='whole'&&<input aria-label={t('wbSection')} maxLength={240} value={value.title} onChange={e=>set(i,{kind:'whole',title:e.target.value})}/>}
          {!i&&values.length>1&&<Button size="sm" variant="outline" onClick={()=>setValues(values.map(()=>value??null))}>{zh?'应用到本页所有题':'Apply to all questions'}</Button>}
        </div>
      })}
      <Button size="sm" variant="primary" disabled={values.some(v=>v?.kind==='lessons'&&!v.lessons.length||v?.kind==='whole'&&!v.title.trim())} onClick={()=>save(values)}>{t('wbSave')}</Button>
    </div>
  </details>
}
