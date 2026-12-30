import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbookMaterial, WorkbookPage, WorkbookReply, WorkbookSummary } from '../../workbooks/schema.ts'
import css from './workbooks.module.css'

export type ReadScan = (pageId:string, photoId:string, signal:AbortSignal)=>Promise<WorkbookReply['image']>

/** Loading one source must leave the question and the unsaved response mounted. */
type ScanLabels = { primary:string; extra:string; hide:string; unavailable:string; retry:string; loading:string }
export function QuestionMaterials({materials,read,zh,labels}:{materials:WorkbookMaterial[]; read:ReadScan} & (
  { zh:boolean; labels?:never } | { labels:ScanLabels; zh?:never }
)) {
  const [current,setCurrent]=useState<WorkbookMaterial>()
  const [src,setSrc]=useState('')
  const [failed,setFailed]=useState(false)
  const pending=useRef<AbortController | null>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  if (!materials.length) return null
  async function show(item?:WorkbookMaterial) {
    pending.current?.abort()
    setCurrent(item);setSrc('');setFailed(false)
    if (!item) return
    if (!item.photoId) { setFailed(true);return }
    const controller=new AbortController()
    pending.current=controller
    try {
      const image=await read(item.pageId,item.photoId,controller.signal)
      if (controller.signal.aborted) return
      if (image) setSrc('data:'+image.mediaType+';base64,'+image.data)
      else setFailed(true)
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    }
  }
  const label=(item:WorkbookMaterial)=>labels ? (item.primary ? labels.primary : labels.extra+' '+item.number) : [item.primary?(zh?'原始资料':'Original scan'):(zh?'补充资料':'Additional scan'),item.number].join(' ')
  return <div className={css.stack}>
    <div className={css.toolButtons}>{materials.map(item=>{
      const opened=current?.pageId===item.pageId
      return <Button key={item.pageId} size="sm" variant="outline" aria-expanded={opened} onClick={()=>show(opened?undefined:item)}>{opened && labels ? labels.hide : label(item)}</Button>
    })}</div>
    {current && (failed?<div role="alert" className={css.toolButtons}>
      {labels?.unavailable ?? (zh?'暂时无法查看原图，仍可继续作答。':'The scan is unavailable. You can keep working.')}
      {current.photoId&&<Button size="sm" onClick={()=>show(current)}>{labels?.retry ?? (zh?'重试':'Retry')}</Button>}
    </div>:src?<img className={css.photo} src={src} alt={label(current)} onError={()=>setFailed(true)}/>:
      <small role="status">{labels?.loading ?? (zh?'正在读取原图…':'Loading scan…')}</small>)}
  </div>
}

export function AssignMaterials({page,pages,zh,save}:{
  page:WorkbookPage;pages:WorkbookSummary[];zh:boolean;save:(index:number,pageIds:string[])=>void
}) {
  const [index,setIndex]=useState(0)
  const [selected,setSelected]=useState<string[]>(page.materialPageIds?.[0]??[])
  const choices=pages.filter(p=>p.id!==page.id && p.workbookId===page.workbookId).sort((a,b)=>a.number-b.number)
  if (!choices.length) return null
  const original=page.materialPageIds?.[index]??[]
  const unchanged=original.length===selected.length&&original.every((id,i)=>selected[i]===id)
  return <details className={css.fold}><summary>{zh?'关联跨页资料':'Link scans to a question'}</summary>
    <div className={css.foldBody}>
      <label>{zh?'选择题目':'Question'}<select value={index} disabled={!unchanged} onChange={e=>{
        const next=Number(e.target.value)
        setSelected(page.materialPageIds?.[next]??[]);setIndex(next)
      }}>{page.questions.map((q,i)=><option key={i} value={i}>{q.number} · {q.prompt.slice(0,60)}</option>)}</select></label>
      <small>{zh?'按阅读顺序选择其他页。补充资料不增加题目或作答次数。':'Select other scans in reading order. A linked scan adds no new question or answer.'}</small>
      <div className={css.links}>{choices.map(p=>{
        const position=selected.indexOf(p.id)
        return <label key={p.id}><input type="checkbox" checked={position>=0} disabled={position<0&&selected.length>=100}
          onChange={()=>setSelected(position<0?[...selected,p.id]:selected.filter(id=>id!==p.id))}/>
          {position>=0&&<strong>{position+1}.</strong>}{zh?'资料':'Scan'} {p.number} · {p.title}</label>
      })}</div>
      <div className={css.toolButtons}>
        <Button size="sm" variant="primary" disabled={unchanged} onClick={()=>save(index,selected)}>{zh?'保存跨页资料':'Save linked scans'}</Button>
        {!unchanged&&<Button size="sm" variant="outline" onClick={()=>setSelected(original)}>{zh?'取消':'Cancel'}</Button>}
      </div>
    </div>
  </details>
}
