import {useState} from 'react'
import {Button} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {BankActivity,BankCommand,BankGrade} from '../../bank/schema.ts'
import {QuestionMaterials,type ReadScan} from './materials.tsx'
import css from './bank.module.css'

type Props={zh:boolean;read:ReadScan;value:BankActivity;busy:boolean;run:(command:BankCommand,close?:boolean)=>void;back:()=>void;onMistake:(id:string)=>void}
export const labels:Record<string,[string,string]>={correct:['正确','Correct'],wrong:['错误','Incorrect'],partial:['部分正确','Partial'],blank:['未作答','Blank'],
  pending:['待核对','Pending'],unknown:['无法判断','Unknown'],unreadable:['无法识别','Unreadable'],active:['作答中','In progress'],paused:['已暂停','Paused'],
  review:['待批改','Review'],graded:['已批改','Graded'],workbook:['同步练习','Workbook'],generated:['系统试卷','Generated paper'],school:['学校试卷','School paper'],
  standalone:['独立录入','Independent'],practice:['自主练习','Practice'],targeted:['专项练习','Targeted practice'],correction:['订正','Correction'],redo:['原题重做','Retry'],
  variant:['变式练习','Variant'],course:['课堂练习','Classroom'],linked:['已关联','Linked'],'no-match':['暂无对应知识点','No match']}
export function label(key:string,zh:boolean) {return labels[key]?.[zh?0:1]??key}

/** Responses are editable until submission. Later changes are grades and feedback only. */
export function BankActivityView({value,read,zh,busy,run,back,onMistake}:Props) {
  const {items,id,revision,status,score}=value
  const [responses,setResponses]=useState(()=>Object.fromEntries(items.map(q=>[q.answerId,q.response??''])))
  const [grades,setGrades]=useState<Record<string,BankGrade>>({})
  const editing=status==='paused'||status==='active'
  const payload={attemptId:id,revision,responses:items.map(q=>({answerId:q.answerId,response:responses[q.answerId]??''}))}
  const save=()=>run({action:'save',...payload,pause:true},true)
  return <div className={css.stack}>
    <div className={css.header}><h2>{label(value.source,zh)} · {items.length} {zh?'题':'questions'}</h2>
      <span>{label(status,zh)} {score!==null && ` · ${score} / ${items.length}`}</span>
      <Button size="sm" disabled={busy} onClick={editing?save:back}>{editing?(zh?'暂停并保存':'Pause and save'):(zh?'返回题库':'Back to bank')}</Button></div>
    <fieldset disabled={busy} className={css.stack}>
      {items.map((q,i)=>{
        const id=q.answerId,choice=grades[id]
        return <article className={css.entry} key={id}>
          <h3>{i+1}. {q.stem}</h3>
          <QuestionMaterials materials={q.materials} read={read} zh={zh}/>
          {editing?<label>{zh?'你的答案':'Your answer'}<textarea value={responses[id]} maxLength={8000} rows={2}
            onChange={e=>setResponses({...responses,[id]:e.target.value})}/></label>:<>
            <div className={css.row}><b>{label(q.judgment,zh)}</b><span>{q.response??(zh?'未填写':'No answer')}</span>
              {q.mistakeId && <button className={css.link} onClick={()=>onMistake(q.mistakeId!)}>{zh?'查看错题':'Open mistake'}</button>}</div>
            <p>{zh?'参考答案':'Reference'} · {q.reference||(zh?'暂无，请人工核对':'Unavailable, review manually')}</p>
            {q.explanation && <p>{q.explanation}</p>}
            {q.response?.trim() && <div className={css.row}>
              <label>{zh?'批改结果':'Grade'}<select value={choice?.judgment??q.judgment} onChange={e=>{
                const judgment=e.target.value as BankGrade['judgment']
                setGrades({...grades,[id]:{answerId:id,judgment,feedback:choice?.feedback??q.feedback??''}})
              }}>{['pending','correct','wrong','partial','unreadable'].map(j=><option key={j} value={j}>{label(j,zh)}</option>)}</select></label>
              {(choice?.judgment??q.judgment)==='partial' && <label>{zh?'得分（满分 1）':'Score out of 1'}<input type="number" min={0.01} max={0.99} step={0.01}
                value={choice?.score??(q.judgment==='partial'?q.score:0.5)??0.5} onChange={e=>setGrades({...grades,[id]:{...choice,answerId:id,judgment:'partial',score:e.target.valueAsNumber}})}/></label>}
              <label className={css.grow}>{zh?'批改说明':'Feedback'}<input maxLength={8000} value={choice?.feedback??q.feedback??''}
                onChange={e=>setGrades({...grades,[id]:{answerId:id,judgment:q.judgment as BankGrade['judgment'],...(q.score!==null&&{score:q.score}),...choice,feedback:e.target.value}})}/></label>
            </div>}
          </>}
        </article>
      })}
    </fieldset>
    <div className={css.actions}>{editing?<>
      <Button size="sm" disabled={busy} onClick={()=>run({action:'save',...payload,pause:false})}>{zh?'保存进度':'Save progress'}</Button>
      <Button variant="primary" disabled={busy} onClick={()=>run({action:'submit',...payload})}>{zh?'提交作答':'Submit answers'}</Button>
    </>:<>
      <Button size="sm" disabled={busy} onClick={back}>{zh?'返回题库':'Back to bank'}</Button>
      <Button variant="primary" disabled={busy||!Object.keys(grades).length} onClick={()=>run({action:'grade',attemptId:id,revision,grades:Object.values(grades)})}>{status==='graded'?(zh?'保存改判':'Save regrade'):(zh?'确认批改':'Confirm grades')}</Button>
    </>}</div>
  </div>
}
