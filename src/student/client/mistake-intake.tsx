import { useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Capture, MistakeCommand } from '../types.ts'
import type { Translate } from './mistakes-copy.ts'
import css from './mistakes.module.css'

type Intake = Extract<MistakeCommand, {action:'record'}>

/** One deliberate submission creates a past answer. A retry keeps its operation ID. */
export function HistoricalMistake({subject,busy,t,save}: {
  subject: Capture['subject']|undefined; busy:boolean; t:Translate; save(command:Intake,done:()=>void):void
}) {
  const [item,setItem]=useState<Intake>()
  const close=()=>{ if (!busy) setItem(undefined) }
  const open=()=>setItem({action:'record',operationId:crypto.randomUUID(),subject:subject??'math',date:'',stem:'',answer:null,
    reference:'',judgment:'wrong',note:''})
  return <>
    <Button size="sm" variant="outline" disabled={busy} onClick={open}>{t('recordOne')}</Button>
    {item && <Modal open title={t('recordOne')} closeLabel={t('close')} onClose={close} contentClassName={css.dialogContent}
      footer={<div className={css.toolbar}>
        <Button variant="outline" disabled={busy} onClick={close}>{t('cancel')}</Button>
        <Button disabled={busy || !item.stem.trim()} onClick={()=>save(item,()=>setItem(undefined))}>{t('confirm')}</Button>
      </div>}>
      <div className={`${css.root} study-surface`}>
        <div className={css.compactRow}>
          <label>{t('recordSubject')}<select value={item.subject} onChange={e=>setItem({...item,subject:e.target.value as Intake['subject']})}>
            {(['math','chinese','english','other'] as const).map(s=><option key={s} value={s}>{t(s)}</option>)}
          </select></label>
          <label>{t('recordDate')}<input type="date" value={item.date} onChange={e=>setItem({...item,date:e.target.value})}/></label>
          <label>{t('judgment')}<select value={item.judgment} onChange={e=>setItem({...item,judgment:e.target.value==='partial'?'partial':'wrong'})}>
            <option value="wrong">{t('wrong')}</option><option value="partial">{t('partial')}</option>
          </select></label>
        </div>
        <label>{t('stem')}<textarea autoFocus rows={3} maxLength={8000} value={item.stem} onChange={e=>setItem({...item,stem:e.target.value})}/></label>
        <p className={css.notice}>{t('recordHint')}</p>
        <div className={css.compactRow}>
          <label>{t('firstResponse')}<textarea rows={2} maxLength={8000} value={item.answer??''} onChange={e=>setItem({...item,answer:e.target.value||null})}/></label>
          <label>{t('correctedResponse')}<textarea rows={2} maxLength={8000} value={item.correction??''} onChange={e=>setItem({...item,correction:e.target.value})}/></label>
        </div>
        <label>{t('reference')}<textarea rows={2} maxLength={8000} value={item.reference} onChange={e=>setItem({...item,reference:e.target.value})}/></label>
        <label>{t('reasonLabel')}<input maxLength={2000} value={item.errorReason??''} onChange={e=>setItem({...item,errorReason:e.target.value})}/></label>
        <label>{t('note')}<textarea rows={2} maxLength={8000} value={item.note} onChange={e=>setItem({...item,note:e.target.value})}/></label>
      </div>
    </Modal>}
  </>
}
