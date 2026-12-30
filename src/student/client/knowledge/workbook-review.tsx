import { useMemo, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { KnowledgeBook } from '../../knowledge/schema.ts'
import type { WorkbookAttributionInput, WorkbookPage } from '../../workbooks/schema.ts'
import { proposeAttributions, workbookChoices } from '../../workbooks/workbook-skills.ts'
import css from './workbooks.module.css'

type Props = { book: KnowledgeBook; page: WorkbookPage; zh: boolean; save(lessons: string[], attributions: WorkbookAttributionInput[]): void }
type Targets = Extract<WorkbookAttributionInput, { status: 'linked' }>['targets']

function selected(index: number, targets: Targets): WorkbookAttributionInput {
  return targets.length ? { index, status: 'linked', targets } : { index, status: 'pending' }
}

/** Saving a review never accepts untouched suggestions or resubmits answers. */
export function KnowledgePointReview({ book, page, zh, save }: Props) {
  const stale = page.indexHash !== book.index!.review.candidateSha256
  const available = book.index!.lessons.filter(l => !l.supplemental)
  const [scope, setScope] = useState(stale ? [] : page.lessons)
  const [items, setItems] = useState<WorkbookAttributionInput[]>(() => page.attributions.map(item => {
    if (stale) return { index: item.index, status: 'pending' }
    if (item.status === 'linked') return selected(item.index, item.targets)
    return { index: item.index, status: item.status }
  }))
  const choices = useMemo(() => workbookChoices(book).sort((a,b)=>Number(scope.includes(b.lessonId))-Number(scope.includes(a.lessonId))), [book, scope])
  const suggestions = useMemo(() => stale ? [] : proposeAttributions(book, page), [book, page, stale])
  const update = (value: WorkbookAttributionInput) => setItems(old => old.map(item => item.index === value.index ? value : item))
  const name = (id: string) => available.find(l => l.id === id)?.title
  const count = (status: WorkbookAttributionInput['status']) => items.filter(item => item.status === status).length
  const invalid = items.some(item => item.status === 'linked' && item.targets.some(t => !t.name.trim()))
  return <details className={css.fold}>
    <summary>{zh ? '逐题核对知识点' : 'Review knowledge points'} · {zh
      ? `已关联 ${count('linked')}，确认无匹配 ${count('no-match')}，待核对 ${count('pending')}`
      : `Linked ${count('linked')}, no match ${count('no-match')}, pending ${count('pending')}`}</summary>
    <div className={css.foldBody}>
      <details open={!scope.length}><summary>{zh ? '课文范围' : 'Lessons'} · {scope.map(name).join(' / ')}</summary>
        <div className={css.links}>{available.map(l => <label key={l.id}><input type="checkbox" checked={scope.includes(l.id)} onChange={e => {
          const lessons = e.target.checked ? [...scope, l.id] : scope.filter(id => id !== l.id)
          setScope(lessons)
        }}/>{l.unit} · {l.title}</label>)}</div>
      </details>
      {page.questions.map((q, index) => {
        const decision = items[index]!
        const targets = decision.status === 'linked' ? decision.targets : []
        const suggestion = suggestions[index]
        const replace = (position: number, target: Targets[number]) => update(selected(index, targets.map((t, i) => i === position ? target : t)))
        return <div className={css.question} key={index}>
          <label>{q.number} · {q.prompt}<select value={decision.status} onChange={e => {
            const value = e.target.value
            if (value === 'pending' || value === 'no-match') return update({ index, status: value })
            if (value === 'new') return update(selected(index, [...targets, { name: '', lessonId: scope.length === 1 ? scope[0] : undefined }]))
            const { name, lessonId, conceptId } = choices[Number(value)]!
            update(selected(index, [...targets, { name, lessonId, conceptId }]))
          }}>
            <option value="pending">{zh ? '待核对' : 'Pending review'}</option>
            <option value="no-match">{zh ? '确认无对应知识点' : 'Confirm no matching knowledge point'}</option>
            {targets.length > 0 && <option value="linked" disabled>{zh ? `已关联 ${targets.length} 个知识点` : `Linked points (${targets.length})`}</option>}
            <optgroup label={zh ? '添加知识点' : 'Add knowledge point'} disabled={targets.length >= 20}>
              {choices.map((c, i) => <option key={i} value={i} disabled={targets.some(t => t.conceptId === c.conceptId)}>{name(c.lessonId)} · {c.name}</option>)}
              <option value="new">{zh ? '手动输入知识点' : 'Enter a knowledge point'}</option>
            </optgroup>
          </select></label>
          {decision.status === 'pending' && suggestion?.status === 'linked' && suggestion.targets.every(t => !t.lessonId || scope.includes(t.lessonId)) &&
            <div className={css.row}><span>{zh ? '建议' : 'Suggested'} · {suggestion.targets.map(t => t.name).join(' / ')}</span>
              <Button size="sm" onClick={() => update(suggestion)}>{zh ? '采纳建议' : 'Apply suggestion'}</Button></div>}
          {targets.map((target, position) => <div className={css.row} key={position}>
            {target.conceptId ? <span>{target.lessonId && name(target.lessonId)} · {target.name}</span> : <>
              <label>{zh ? '知识点名称' : 'Knowledge point'}<input maxLength={300} value={target.name} onChange={e => replace(position, { name: e.target.value, lessonId: target.lessonId })}/></label>
              <label>{zh ? '所属课文' : 'Lesson'}<select value={target.lessonId ?? ''} onChange={e => replace(position, { ...target, lessonId: e.target.value || undefined })}>
                <option value="">{zh ? '不限单课' : 'No single lesson'}</option>{scope.map(id => <option key={id} value={id}>{name(id)}</option>)}
              </select></label>
            </>}
            <Button size="sm" onClick={() => update(selected(index, targets.filter((_, i) => i !== position)))}>{zh ? '移除' : 'Remove'}</Button>
          </div>)}
        </div>
      })}
      <div className={css.actions}><Button size="sm" disabled={!scope.length || scope.length > 20 || invalid} onClick={() => save(scope, items)}>{zh ? '保存逐题核对' : 'Save question review'}</Button></div>
    </div>
  </details>
}
