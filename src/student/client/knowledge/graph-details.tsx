import { useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { GraphCommand, GraphFocus, GraphNode } from '../../knowledge/graph-schema.ts'
import { relationName, type adjacency } from './graph-map.tsx'
import css from './graph.module.css'

export type GraphActions = {
  zh: boolean
  onPractice: (questionIds: string[]) => void
  onMistake: (mistakeId: string) => void
  onLesson: (lesson: GraphFocus['lessons'][number]) => void
}

type Props = {
  zh: boolean, focus: GraphFocus, node: GraphNode, run: (command: GraphCommand) => Promise<boolean>,
}

const relations = [
  { type: 'requires', incoming: false }, { type: 'requires', incoming: true },
  { type: 'is_a', incoming: false }, { type: 'is_a', incoming: true }, { type: 'related', incoming: false },
] as const

export function GraphEditor({ zh,focus,node,nodes,links,run,open }: Props & {
  nodes: Map<string,GraphNode>, links: ReturnType<typeof adjacency>, open: (id: string) => void,
}) {
  const [editing,setEditing] = useState(false)
  const [other,setOther] = useState('')
  const [kind,setKind] = useState(0)
  const [merging,setMerging] = useState(false)
  const fields = { name: zh ? '名称' : 'Name', definition: zh ? '定义' : 'Definition', example: zh ? '例子' : 'Example', explanation: zh ? '讲解' : 'Explanation' }
  const options = [...nodes.values()].filter(n => n.id !== node.id && n.subject === node.subject)
  const relation = relations[kind]!
  const existing = links.get(node.id) ?? []
  const duplicate = existing.some(l => l.id === other && l.type === relation.type && (l.type === 'related' || l.incoming === relation.incoming))
  return <section className={css.stack}>
    {editing ? <form className={css.stack} onSubmit={async e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const value = (key: keyof typeof fields) => String(data.get(key) ?? '')
      const details = { name: value('name'), definition: value('definition'), example: value('example'), explanation: value('explanation') }
      if (await run({ action: 'edit',pointId: node.id,details })) setEditing(false)
    }}>
      <label>{fields.name}<input name="name" required maxLength={2000} pattern=".*\S.*" defaultValue={node.name}/></label>
      {(['definition','example','explanation'] as const).map(key => <label key={key}>{fields[key]}<textarea name={key} maxLength={20000} defaultValue={focus[key]}/></label>)}
      <div className={css.row}><button type="submit" className={css.save}>{zh ? '保存' : 'Save'}</button>
        <Button size="sm" type="button" onClick={() => setEditing(false)}>{zh ? '取消' : 'Cancel'}</Button></div>
    </form> : <>
      <div className={css.row}><h3>{node.name}</h3><Button size="sm" onClick={() => setEditing(true)}>{zh ? '编辑知识点' : 'Edit point'}</Button></div>
      {!!node.aliases.length && <small>{zh ? '别名' : 'Aliases'} · {node.aliases.join(' · ')}</small>}
      {(['definition','example','explanation'] as const).map(key => focus[key] && <p key={key}><small>{fields[key]} · </small>{focus[key]}</p>)}
    </>}
    <details><summary>{zh ? '核对关系与合并别名' : 'Correct relationships and merge aliases'} · {existing.length}</summary>
      <div className={css.stack}>
        {existing.map(link => <div className={css.row} key={`${link.type}:${link.id}:${link.incoming}`}>
          <small>{relationName(link,zh)}</small>
          <button className={css.link} onClick={() => open(link.id)}>{nodes.get(link.id)?.name}</button>
          <Button size="sm" onClick={() => void run({ action: 'relation',pointId: node.id,otherId: link.id,type: link.type,incoming: link.incoming,add: false })}>{zh ? '移除' : 'Remove'}</Button>
        </div>)}
        <div className={css.row}>
          <label>{zh ? '关系' : 'Relationship'}<select value={kind} onChange={e => { setKind(Number(e.target.value)); setMerging(false) }}>
            {relations.map((item,i) => <option key={i} value={i}>{relationName(item,zh)}</option>)}
          </select></label>
          <label>{zh ? '同科知识点' : 'Point in this subject'}<select value={other} onChange={e => { setOther(e.target.value); setMerging(false) }}>
            <option value="">{zh ? '选择知识点' : 'Select a point'}</option>
            {options.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select></label>
        </div>
        {merging ? <>
          <p>{zh ? `将「${nodes.get(other)?.name}」合并到「${node.name}」？保留当前内容，转入题目、课文和关系。此操作无法撤销。` : `Merge “${nodes.get(other)?.name}” into “${node.name}”? Current details take precedence. Questions, lessons and relationships move here. This cannot be undone.`}</p>
          <div className={css.row}><Button size="sm" onClick={async () => {
            if (await run({ action: 'merge',pointId: node.id,aliasId: other })) { setOther(''); setMerging(false) }
          }}>{zh ? '确认合并' : 'Confirm merge'}</Button>
            <Button size="sm" onClick={() => setMerging(false)}>{zh ? '取消' : 'Cancel'}</Button></div>
        </> : <div className={css.row}>
          <Button size="sm" disabled={!other || duplicate} onClick={() => void run({ action: 'relation',pointId: node.id,otherId: other,...relation,add: true })}>{zh ? '添加关系' : 'Add relationship'}</Button>
          <Button size="sm" disabled={!other} onClick={() => setMerging(true)}>{zh ? '合并为别名' : 'Merge as alias'}</Button>
        </div>}
      </div>
    </details>
  </section>
}

export function GraphEvidence({ node,focus,zh,run,onLesson,onPractice,onMistake }: Props & GraphActions) {
  const [selected,setSelected] = useState<string[]>([])
  const { questions,offset } = focus
  const page = (start: number) => void run({ action: 'browse',pointId: node.id,offset: start })
  const judgments = zh ? { correct: '正确',wrong: '错误',partial: '部分正确' } : { correct: 'Correct',wrong: 'Wrong',partial: 'Partially correct' }
  const sources: Record<string,string> = { practice: '练习', workbook: '练习册', generated: '系统试卷', school: '学校试卷', standalone: '独立录入', redo: '重做', variant: '变式', targeted: '专项', correction: '订正', course: '课程' }
  return <section className={css.stack}>
    <details><summary>{zh ? '教材与课文' : 'Textbooks and lessons'} · {focus.lessons.length}</summary>
      <div className={css.stack}>{focus.lessons.map(l => <button key={l.lessonId} className={css.link} onClick={() => onLesson(l)}>
        {[l.book,l.unit,l.lesson].filter(Boolean).join(' / ')}
      </button>)}</div>
    </details>
    <div className={css.row}><h3>{zh ? '关联题目' : 'Questions'} · {node.questions}</h3>
      <Button size="sm" disabled={!selected.length} onClick={() => onPractice(selected)}>{zh ? '专项练习' : 'Targeted practice'} · {selected.length}</Button>
      {!!selected.length && <Button size="sm" onClick={() => setSelected([])}>{zh ? '清空选择' : 'Clear selection'}</Button>}
    </div>
    {questions.map(q => <div className={css.question} key={q.id}>
      <label className={css.check}><input type="checkbox" checked={selected.includes(q.id)} onChange={e => setSelected(e.target.checked ? [...selected,q.id] : selected.filter(id => id !== q.id))}/>{q.stem}</label>
      <details><summary>{zh ? '已确认作答' : 'Confirmed answers'} · {q.answers.length}{q.answers[0] && ` · ${judgments[q.answers[0].judgment]}`}</summary>
        <div className={css.stack}>
          {q.answers.map(a => <div key={a.id} className={css.row}>
            <small>{zh ? sources[a.source] ?? a.source : a.source} · {judgments[a.judgment]}{a.answeredAt === null ? '' : ` · ${new Date(a.answeredAt).toLocaleDateString(zh ? 'zh-CN' : 'en-US')}`}</small>
            <p>{a.response ?? (zh ? '答案未知' : 'Answer unknown')}</p>
            {a.mistakeId && <Button size="sm" onClick={() => a.mistakeId && onMistake(a.mistakeId)}>{zh ? '查看错题' : 'Open mistake'}</Button>}
          </div>)}
          {q.reference && <p>{zh ? '参考答案' : 'Reference answer'} · {q.reference}</p>}
          {q.explanation && <p>{zh ? '解析' : 'Explanation'} · {q.explanation}</p>}
        </div>
      </details>
    </div>)}
    {(offset > 0 || node.questions > questions.length) && <div className={css.row}>
      <Button size="sm" disabled={!offset} onClick={() => page(Math.max(0,offset-20))}>{zh ? '上一页' : 'Previous'}</Button>
      <small>{offset+1}–{offset+questions.length} / {node.questions}</small>
      <Button size="sm" disabled={offset+questions.length >= node.questions} onClick={() => page(offset+questions.length)}>{zh ? '下一页' : 'Next'}</Button>
    </div>}
  </section>
}
