import { useEffect, useRef, useState } from 'react'
import { Button, IconLoadingOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { GraphCommand, GraphNode, GraphReply } from '../../knowledge/graph-schema.ts'
import { adjacency, chain, GraphMap } from './graph-map.tsx'
import { GraphEditor, GraphEvidence, type GraphActions } from './graph-details.tsx'
import css from './graph.module.css'

export type KnowledgeGraphProps = GraphActions & {
  pointId?: string | undefined
  mistakeId?: string | undefined
  request: (command: GraphCommand) => Promise<GraphReply>
  notify: (message: string, success: boolean) => void
}

/** Remount at the navigation boundary so a new entry never shows the previous point while loading. */
export function KnowledgeGraph(props: KnowledgeGraphProps) {
  return <Explorer key={JSON.stringify([props.pointId,props.mistakeId])} {...props}/>
}

function Explorer(props: KnowledgeGraphProps) {
  const { request,notify,zh,pointId,mistakeId } = props
  const [reply,setReply] = useState<GraphReply>()
  const [busy,setBusy] = useState(true)
  const [failed,setFailed] = useState<GraphCommand>()
  const [query,setQuery] = useState('')
  const [origin,setOrigin] = useState<string[]>([])
  const sequence = useRef(0)
  async function run(command: GraphCommand) {
    const ticket = ++sequence.current
    const writing = command.action !== 'browse' && command.action !== 'mistake'
    setBusy(true)
    setFailed(undefined)
    try {
      const next = await request(command)
      if (ticket !== sequence.current) return false
      setReply(next)
      if (command.action === 'mistake') setOrigin(next.mistakePointIds)
      if (command.action === 'merge') setOrigin(ids => [...new Set(ids.map(id => id === command.aliasId ? command.pointId : id))])
      if (writing) notify(zh ? '已更新知识图谱' : 'Graph updated',true)
      return true
    } catch (error) {
      if (ticket !== sequence.current) return false
      if (writing) notify(error instanceof Error && error.message ? error.message : (zh ? '未能保存更改' : 'Could not save changes'),false)
      else setFailed(command)
      return false
    } finally {
      if (ticket === sequence.current) setBusy(false)
    }
  }
  useEffect(() => {
    void run(pointId ? { action: 'browse',pointId } : mistakeId ? { action: 'mistake',mistakeId } : { action: 'browse' })
    return () => { sequence.current++ }
  },[])
  function open(id: string) {
    setQuery('')
    void run({ action: 'browse',pointId: id })
  }
  const nodes = new Map(reply?.nodes.map(n => [n.id,n]))
  const focus = reply?.focus
  const node = focus && nodes.get(focus.id)
  const filter = query.normalize('NFKC').trim().toLowerCase()
  const choices = reply?.nodes.filter(n => [n.name,...n.aliases].some(name => name.normalize('NFKC').toLowerCase().includes(filter))) ?? []
  const subjects = zh ? { math: '数学',chinese: '语文',english: '英语' } : { math: 'Math',chinese: 'Chinese',english: 'English' }
  const links = adjacency(reply?.edges ?? [])
  const review: GraphNode[] = []
  if (node) {
    for (const id of chain(links,node.id,'requires',false).keys()) {
      const prerequisite = nodes.get(id)
      if (prerequisite?.retry) review.push(prerequisite)
    }
  }
  return <div className={`${css.root} study-surface`} aria-busy={busy}>
    {busy && !reply && <div className={css.loading} role="status" aria-label={zh ? '加载中' : 'Loading'}><IconLoadingOutlineRegular size={24}/></div>}
    {failed && <div role="alert" className={css.row}>{zh ? '未能读取知识图谱' : 'Could not load the graph'}
      <Button size="sm" onClick={() => void run(failed)}>{zh ? '重试' : 'Retry'}</Button></div>}
    {reply && <fieldset disabled={busy} className={css.stack}>
      {!reply.nodes.length ? <>
        <p>{zh ? '当前档案还没有知识点' : 'No knowledge points in this profile'}</p>
        <p>{zh ? '导入课本并完成目录审核后，知识点会显示在这里' : 'Import a textbook and review its catalog to see knowledge points here'}</p>
      </> : <>
        <div className={css.row}>
          <label>{zh ? '搜索名称或别名' : 'Search names and aliases'}<input type="search" value={query} onChange={e => setQuery(e.target.value)}/></label>
          <label>{zh ? '知识点' : 'Knowledge point'} · {choices.length}<select value={choices.some(n => n.id === node?.id) ? node?.id : ''} onChange={e => open(e.target.value)}>
            <option value="" disabled>{choices.length ? (zh ? '选择知识点' : 'Choose a point') : (zh ? '没有匹配项' : 'No matches')}</option>
            {choices.map(n => <option key={n.id} value={n.id}>{subjects[n.subject]} · {n.name}{n.retry ? ` · ${zh ? '待复习' : 'Review'} ${n.retry}` : ''}</option>)}
          </select></label>
        </div>
        {origin.length > 1 && <div className={css.row}><small>{zh ? '错题关联' : 'Linked to the mistake'}</small>
          {origin.map(id => <button key={id} className={css.link} disabled={id === node?.id} onClick={() => open(id)}>{nodes.get(id)?.name}</button>)}</div>}
        {node && focus ? <>
          <GraphMap id={node.id} nodes={nodes} edges={reply.edges} links={links} zh={zh} open={open}/>
          <div className={css.row}><small>{zh ? `已确认作答 · 正确 ${node.correct} · 部分正确 ${node.partial} · 错误 ${node.wrong}` : `Confirmed answers · ${node.correct} correct · ${node.partial} partial · ${node.wrong} wrong`}</small></div>
          {node.retry > 0 && <p>{zh ? `建议复习本知识点：${node.retry} 道题最近一次确认作答未全对` : `Review this point: ${node.retry} questions were not fully correct on the last confirmed attempt`}</p>}
          {!!review.length && <div className={css.row}><small>{zh ? '建议复习的前置知识' : 'Prerequisites to review'}</small>
            {review.map(n => <button key={n.id} className={css.link} onClick={() => open(n.id)}>{n.name} · {n.retry} {zh ? '题' : n.retry === 1 ? 'question' : 'questions'}</button>)}</div>}
          <GraphEditor key={`edit:${node.id}`} zh={zh} focus={focus} node={node} nodes={nodes} links={links} open={open} run={run}/>
          <GraphEvidence key={`evidence:${node.id}`} {...props} focus={focus} node={node} run={run}/>
        </> : <p>{zh ? '这道错题尚未关联知识点' : 'This mistake has no linked knowledge points'}</p>}
      </>}
    </fieldset>}
  </div>
}
