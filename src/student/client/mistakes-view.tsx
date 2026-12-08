/** Human confirmation is the only path from recognition candidates to the notebook. */
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Button, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { Mistake, MistakeCommand, MistakeReply, MistakeRow, MistakeLink, Capture, StudentSessionId } from '../types.ts'
import { mistakeAddress, type MistakeResource } from './mistakes-resource.ts'
import { knowledgeLinks } from '../knowledge/links.ts'
import { knowledgeAddress, type KnowledgeResource } from './resource.ts'
import { NS, type Translate } from './mistakes-copy.ts'
import css from './mistakes.module.css'
export interface MistakeActions { openSession(id: string): Promise<void>; command(request: MistakeCommand): Promise<MistakeReply> }
type UseMistakes = (address: string) => ResourceSnapshot<MistakeResource>
const question = (row: MistakeRow): row is MistakeRow & { value: Mistake } => row.value !== null && row.key.startsWith('question/')
const capture = (row: MistakeRow): row is MistakeRow & { value: Capture } => row.value !== null && row.key.startsWith('batch/')
const recognitionKeys = { received: 'received', running: 'recognizing', ready: 'recognized', failed: 'recognitionFailed' } as const
const notebooks = ['math', 'chinese', 'english', 'other'] as const
const sameLink = (a: MistakeLink, b: MistakeLink) => (['bookId', 'pageId', 'lessonId', 'conceptId', 'indexSha256', 'contentSha256', 'label'] as const).every(k => a[k] === b[k])
function Text({ text, t }: { text: string; t: Translate }) { return <MarkdownText text={text} omitHtml labels={{ code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('original') }} pathImages={{ resolve: () => undefined }} /> }
function Original({ session, batchId, pageId, region, onRegion, useResource, t }: { session: StudentSessionId; batchId: string; pageId: string; region?: Mistake['regions'][number]; onRegion?: (region: Mistake['regions'][number]) => void; useResource: UseMistakes; t: Translate }) {
  const image = useResource(mistakeAddress(session, 0, { batchId, pageId }))
  const anchor = useRef<{ x: number; y: number }>(), [drag, setDrag] = useState<Mistake['regions'][number]>()
  const current = drag ?? region
  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)), y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) }
  }
  return image.value?.image ? <div>
    {onRegion && <p>{t('crop')}</p>}
    <div className={css.image} style={onRegion ? { touchAction: 'none', cursor: 'crosshair' } : undefined}
      onPointerDown={event => { if (onRegion) { anchor.current = point(event); event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault() } }}
      onPointerMove={event => { if (anchor.current) { const end = point(event), start = anchor.current; setDrag({ pageId, x: +Math.min(start.x, end.x).toFixed(3), y: +Math.min(start.y, end.y).toFixed(3), width: +Math.abs(start.x - end.x).toFixed(3), height: +Math.abs(start.y - end.y).toFixed(3) }) } }}
      onPointerUp={() => { if (drag && drag.width >= .01 && drag.height >= .01) onRegion?.(drag); anchor.current = undefined; setDrag(undefined) }}
      onPointerCancel={() => { anchor.current = undefined; setDrag(undefined) }}>
      <img draggable={false} alt={t('original')} src={`data:${image.value.image.mediaType};base64,${image.value.image.data}`} />
      {current && <div className={css.region} style={{ left: `${current.x * 100}%`, top: `${current.y * 100}%`, width: `${current.width * 100}%`, height: `${current.height * 100}%` }} />}
    </div>
    {onRegion && <Button variant="outline" size="sm" onClick={() => onRegion({ pageId, x: 0, y: 0, width: 1, height: 1 })}>{t('wholePhoto')}</Button>}
  </div> : <p role={image.failure ? 'alert' : 'status'}>{image.failure?.message ?? t('loading')}</p>
}
function LinkedPage({ session, link, useResource, t }: { session: StudentSessionId; link: MistakeLink; useResource: (address: string) => ResourceSnapshot<KnowledgeResource>; t: Translate }) {
  const catalog = useResource(knowledgeAddress(session, { kind: 'catalog' }))
  const page = catalog.value?.kind === 'catalog' ? catalog.value.books.find(b => b.book.id === link.bookId)?.pages.find(p => p.id === link.pageId) : undefined
  const resource = useResource(page ? knowledgeAddress(session, { kind: 'page', bookId: link.bookId, pageId: page.id, revision: page.revision }) : '')
  const value = resource.value?.kind === 'page' ? resource.value : undefined
  return <details><summary>{t('openBook')} · {link.label}</summary>{value ? <MarkdownText text={value.markdown} omitHtml labels={{ code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('original') }} pathImages={{ resolve: path => value.images?.[path] }} /> : <p>{resource.failure?.message ?? t('noText')}</p>}</details>
}
export function MistakePanel({ active = true, sessionId, bookId, pageIds, useResource, t, mistakeActions }: PropsRuntime<'student.mistakes'> & PropsLocale<typeof NS> & { active?: boolean; mistakeActions: (session: StudentSessionId) => MistakeActions }) {
  const [refresh, setRefresh] = useState(0), [mode, setMode] = useState<'notebook' | 'pending'>('notebook')
  const [query, setQuery] = useState(''), [subject, setSubject] = useState<Capture['subject']>(), [id, setId] = useState<string>()
  const [edit, setEdit] = useState<{ q: Mistake; revision: number }>(), [search, setSearch] = useState('')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState<MistakeCommand>()
  const [leaving, setLeaving] = useState(false), [saved, setSaved] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unlinked' | 'partial'>('all')
  const resource = useResource<'student-mistakes'>(active ? mistakeAddress(sessionId, refresh) : ''), value = resource.value
  const catalog = useResource<'student-knowledge'>(active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const rows = value?.rows ?? [], links = catalog.value?.kind === 'catalog' ? knowledgeLinks(catalog.value.books) : [], batches = rows.filter(capture), questions = rows.filter(question)
  const selected = questions.find(r => r.value.id === id), batch = batches.find(r => r.value.id === (edit?.q.batchId ?? selected?.value.batchId ?? id))
  const linkSubject = batch?.value.subject ?? subject
  const subjectLinks = links.filter(link => catalog.value?.kind === 'catalog' && catalog.value.books.some(book => book.book.id === link.bookId && book.book.subject === linkSubject))
  useEffect(() => {
    if (!edit) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [edit])
  const api = mistakeActions(sessionId)
  const retry = () => setRefresh(n => n + 1)
  async function run(action: () => Promise<void>) { setBusy(true); setError(''); try { await action(); retry() } catch (e) { setError(e instanceof Error ? e.message : t('failed')); retry() } finally { setBusy(false) } }
  function command(request: MistakeCommand) { return run(async () => { await api.command(request); setConfirm(undefined) }) }
  function start(q: Mistake, revision: number) { setId(q.id); setEdit({ q: structuredClone(q), revision }); setSearch(''); setSaved(false) }
  function create(batch: Capture, pageId: string) { start({ id: crypto.randomUUID(), batchId: batch.id, number: '', stem: '', answer: '', reference: '', note: '', judgment: 'unknown', grading: 'parent', confirmed: false, links: [], regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }] }, 0) }
  const changed = edit && (selected ? selected.revision !== edit.revision : edit.revision !== 0)
  const update = (next: Partial<Mistake>) => edit && setEdit({ ...edit, q: { ...edit.q, ...next } })
  const save = (confirmed: boolean) => edit && run(async () => { await api.command({ action: 'save', question: { ...edit.q, confirmed }, revision: edit.revision, operationId: crypto.randomUUID() }); setEdit(undefined); setSaved(confirmed) })
  const filtered = questions.filter(r => r.value.confirmed && (filter === 'all' || (filter === 'unlinked' ? !r.value.links.length : r.value.judgment === 'partial')) && (!bookId || r.value.links.some(l => l.bookId === bookId && (!pageIds?.length || pageIds.includes(l.pageId)))) && (!subject || batches.find(b => b.value.id === r.value.batchId)?.value.subject === subject) && (JSON.stringify(r.value) + batches.find(b => b.value.id === r.value.batchId)?.value.title).toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  const pending = batches.filter(b => !b.value.closed && (!subject || b.value.subject === subject) && b.value.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  const browsing = !id && !edit && !saved
  const confirmed = questions.filter(q => q.value.confirmed)
  const awaiting = questions.filter(q => !q.value.confirmed)
  const openBatches = batches.filter(b => !b.value.closed)
  function selectSubject(value?: Capture['subject']) { setSubject(value); setQuery(''); setFilter('all'); setMode('notebook'); setSaved(false) }
  return <section className={css.root} aria-label={t(bookId ? 'related' : 'shelf')}>
    {!bookId && browsing && <div className={css.metrics}>
      {([['confirmedCount', confirmed.length], ['awaitingCount', awaiting.length], ['linkedCount', confirmed.filter(q => q.value.links.length).length], ['pendingIntake', openBatches.length]] as const).map(([label, count]) => <div key={label} className={css.metric}><span>{t(label)}</span><strong>{count}</strong></div>)}
    </div>}
    <div className={!bookId && browsing ? css.workspace : undefined}>
    {!bookId && browsing && <nav className={css.subjects} aria-label={t('subjectNotebook')}><h3>{t('subjectNotebook')}</h3>
      <button aria-current={!subject} onClick={() => selectSubject()}><span>{t('allQuestions')}<small>{t('all')}</small></span><span>{confirmed.length}</span></button>
      {notebooks.filter(s => s !== 'other' || batches.some(b => b.value.subject === s)).map(s => {
        const items = questions.filter(q => batches.some(b => b.value.id === q.value.batchId && b.value.subject === s))
        const count = items.filter(q => q.value.confirmed).length
        return <button key={s} aria-current={subject === s} aria-label={t(`${s}Notebook`) + ' ' + count + ' ' + t('collected')} onClick={() => selectSubject(s)}><span>{t(s)}<small>{items.filter(q => !q.value.confirmed).length} {t('awaiting')}</small></span><span>{count}</span></button>
      })}
    </nav>}
    <div className={!bookId && browsing ? css.panel : undefined}>
    <div className={css.toolbar}><h2>{t(bookId ? 'related' : subject ? `${subject}Notebook` : 'allQuestions')}</h2><Button variant="outline" size="sm" disabled={busy} onClick={retry}>{t('refresh')}</Button>
      {subject && !id && !edit && <Button variant="outline" size="sm" onClick={() => { setSubject(undefined); setQuery(''); setFilter('all'); setMode('notebook'); setSaved(false) }}>{t('backShelf')}</Button>}
      {(id || edit) && <Button variant="outline" onClick={() => { if (edit) setLeaving(true); else { setId(undefined); setSaved(false) } }}>{t('back')}</Button>}
    </div>
    {(error || resource.failure) && <p role="alert">{error || resource.failure?.message}</p>}
    {confirm && <div className={css.row} role="alert"><p>{t(confirm.action === 'finish' ? 'finishPrompt' : 'deletePrompt')}</p><div className={css.toolbar}><Button disabled={busy} onClick={() => void command(confirm)}>{t(confirm.action === 'finish' ? 'finish' : 'remove')}</Button><Button variant="outline" onClick={() => setConfirm(undefined)}>{t('cancel')}</Button></div></div>}
    {leaving && <div role="alert"><p>{t('discardPrompt')}</p><Button variant="outline" onClick={() => { setEdit(undefined); setLeaving(false) }}>{t('discard')}</Button><Button onClick={() => setLeaving(false)}>{t('continueEdit')}</Button></div>}
    {saved ? <div className={css.success} role="status"><h3>{t('collectedInto')} {t(`${batch?.value.subject ?? subject ?? 'other'}Notebook`)}</h3><p>{t('savedHint')}</p><p>{t('shelf')} / {t(`${batch?.value.subject ?? subject ?? 'other'}Notebook`)}</p><Button onClick={() => { setSaved(false); setId(undefined); setMode('notebook') }}>{t('returnNotebook')}</Button><Button variant="outline" onClick={() => setSaved(false)}>{t('viewQuestion')}</Button></div> : edit ? <>
      <p>{t('correct')}</p>{changed && <div role="alert"><p>{t('changed')}</p>{selected && <details open><summary>{t('useCurrent')}</summary>{(['stem', 'answer', 'reference', 'note'] as const).map(field => <section key={field}><h3>{t(field)}</h3><Text text={selected.value[field]} t={t} /></section>)}{selected.value.links.map((link, index) => <p key={index}>{link.label}</p>)}</details>}<Button variant="outline" onClick={() => setEdit(undefined)}>{t('useCurrent')}</Button>{selected && <Button variant="outline" onClick={() => setEdit({ ...edit, revision: selected.revision })}>{t('useDraft')}</Button>}</div>}
      <div className={css.compare}><div className={css.fields}>{edit.q.regions.map((region, index) => <Original key={region.pageId + ":" + index} session={sessionId} batchId={edit.q.batchId} pageId={region.pageId} region={region} onRegion={next => update({ regions: edit.q.regions.map((r, n) => n === index ? next : r) })} useResource={useResource<'student-mistakes'>} t={t} />)}</div>
        <div className={css.fields}>{(['number', 'stem', 'answer', 'reference', 'note'] as const).map(field => <label key={field}>{t(field)}<textarea rows={field === 'stem' ? 5 : 2} maxLength={field === 'number' ? 40 : 8000} value={edit.q[field]} onChange={e => update({ [field]: e.target.value })} /></label>)}
          <label>{t('correct')}<select value={edit.q.judgment} onChange={e => update({ judgment: e.target.value as Mistake['judgment'] })}>{(['unknown', 'wrong', 'partial'] as const).map(k => <option key={k} value={k}>{t(k)}</option>)}</select></label>
          <select aria-label={t('teacher')} value={edit.q.grading} onChange={e => update({ grading: e.target.value as Mistake['grading'] })}>{(['teacher', 'parent', 'self'] as const).map(k => <option key={k} value={k}>{t(k)}</option>)}</select>
          <p>{t('regions')}</p>{batch?.value.pages.map((page, index) => <label key={page.id}><span><input type="checkbox" checked={edit.q.regions.some(r => r.pageId === page.id)} onChange={e => update({ regions: e.target.checked ? [...edit.q.regions, { pageId: page.id, x: 0, y: 0, width: 1, height: 1 }] : edit.q.regions.filter(r => r.pageId !== page.id) })} /> {t('photo')} {index + 1}</span></label>)}
          <details><summary>{t('preciseCrop')}</summary>{edit.q.regions.map((region, i) => <fieldset key={region.pageId + ":" + i}><legend>{t('photo')} {i + 1}</legend>{(['x', 'y', 'width', 'height'] as const).map(axis => <label key={axis}>{t(axis)}<input type="number" min={axis === 'width' || axis === 'height' ? 0.001 : 0} max={1} step={0.01} value={region[axis]} onChange={e => update({ regions: edit.q.regions.map((r, n) => n === i ? { ...r, [axis]: Number(e.target.value) } : r) })} /></label>)}</fieldset>)}</details>
          <label>{t('linkSearch')}<input value={search} onChange={e => setSearch(e.target.value)} /></label>
          {edit.q.links.map((link, i) => <div key={i}>{link.label} {catalog.value?.kind === 'catalog' && !links.some(l => sameLink(l, link)) && t('stale')} <Button size="sm" variant="outline" onClick={() => update({ links: edit.q.links.filter((_, n) => n !== i) })}>{t('remove')}</Button></div>)}
          {(search ? subjectLinks.filter(l => l.label.toLocaleLowerCase().includes(search.toLocaleLowerCase())) : subjectLinks).slice(0, 30).map((link, i) => <Button key={i} variant="outline" size="sm" disabled={edit.q.links.some(l => sameLink(l, link)) || edit.q.links.length >= 20} onClick={() => update({ links: [...edit.q.links, link] })}>{link.label}</Button>)}
          <div className={css.toolbar}><Button disabled={busy || !!changed || !edit.q.stem.trim() || edit.q.judgment === 'unknown' || !edit.q.regions.length} onClick={() => void save(true)}>{t(edit.q.confirmed ? 'save' : 'confirm')}</Button>{!edit.q.confirmed && <Button variant="outline" disabled={busy || !!changed || !edit.q.regions.length} onClick={() => void save(false)}>{t('draft')}</Button>}<Button variant="outline" onClick={() => setLeaving(true)}>{t('cancel')}</Button></div>
        </div>
      </div>
    </> : selected ? <>
      <h3>{batch?.value.title} · {selected.value.number}</h3>
      <div className={css.toolbar}><Button onClick={() => start(selected.value, selected.revision)}>{t('edit')}</Button><Button variant="outline" onClick={() => setConfirm({ action: 'delete', id: selected.value.id, revision: selected.revision, operationId: crypto.randomUUID() })}>{t('remove')}</Button></div>
      <div className={css.compare}><div>{selected.value.regions.map((region, index) => <Original key={region.pageId + ":" + index} session={sessionId} batchId={selected.value.batchId} pageId={region.pageId} region={region} useResource={useResource<'student-mistakes'>} t={t} />)}</div><div>{(['stem', 'answer', 'reference', 'note'] as const).map(field => <section key={field}><h3>{t(field)}</h3><Text text={selected.value[field]} t={t} /></section>)}
        {!selected.value.links.length && <p>{t('unlinked')}</p>}{selected.value.links.map((link, i) => <div key={i}>{catalog.value?.kind === 'catalog' && !links.some(l => sameLink(l, link)) && <p>{t('stale')}</p>}<LinkedPage session={sessionId} link={link} useResource={useResource<'student-knowledge'>} t={t} /></div>)}</div></div>
    </> : batch ? <>
      <h3>{batch.value.title}</h3>{!batch.value.closed && <Button variant="outline" onClick={() => setConfirm({ action: 'finish', id: batch.value.id, revision: batch.revision, operationId: crypto.randomUUID() })}>{t('finish')}</Button>}
      {!batch.value.closed && <div className={css.toolbar}><Button disabled={busy || !batch.value.pages.length || batch.value.pages.some(page => page.state === 'running')} onClick={() => void command({ action: 'recognize-paper', id: batch.value.id, pageIds: batch.value.pages.map(page => page.id), revision: batch.revision, operationId: crypto.randomUUID() })}>{t('retry')}</Button><p>{t('paperHint')}</p></div>}
      {batch.value.pages.map((page, index) => <div className={css.row} key={page.id}><details><summary>{t('original')} · {index + 1}</summary><Original session={sessionId} batchId={batch.value.id} pageId={page.id} useResource={useResource<'student-mistakes'>} t={t} /></details><p role="status">{t(recognitionKeys[page.state])}{page.model && ` · ${page.model.provider} / ${page.model.model}`}{page.startedAt && <> · {t('started')} <time dateTime={new Date(page.startedAt).toISOString()}>{new Date(page.startedAt).toLocaleTimeString()}</time></>}</p>{page.error && <p role="alert">{page.error}</p>}<div className={css.toolbar}>{page.sessionId ? <Button variant="outline" onClick={() => { void api.openSession(page.sessionId!).catch(reason => setError(String(reason))) }}>{t('openSession')}</Button> : page.state !== 'received' && <span>{t('legacySession')}</span>}{!batch.value.closed && <><Button variant="outline" onClick={() => create(batch.value, page.id)}>{t('manual')}</Button></>}</div></div>)}
      {questions.filter(q => q.value.batchId === batch.value.id).map(q => <Button key={q.key} variant="outline" onClick={() => setId(q.value.id)}>{q.value.number} · {q.value.stem.slice(0, 100)} · {t(q.value.confirmed ? 'title' : 'unknown')}</Button>)}
    </> : <>
      <div className={css.toolbar}><Button variant={mode === 'notebook' ? 'primary' : 'outline'} onClick={() => setMode('notebook')}>{t('title')}</Button>{!bookId && <Button variant={mode === 'pending' ? 'primary' : 'outline'} onClick={() => setMode('pending')}>{t('pending')}</Button>}<input aria-label={t('search')} placeholder={t('search')} value={query} onChange={e => setQuery(e.target.value)} /></div>
      {mode === 'notebook' && <div className={css.toolbar}>{(['all', 'unlinked', 'partial'] as const).map(value => <Button key={value} size="sm" variant={filter === value ? 'primary' : 'outline'} onClick={() => setFilter(value)}>{t(value === 'all' ? 'allQuestions' : value)}</Button>)}</div>}
      <div className={css.list}>{mode === 'notebook' ? filtered.length ? filtered.map(row => <article className={css.questionRow} key={row.key}>
        <div><Text text={row.value.stem.slice(0, 500)} t={t} /><small>{batches.find(b => b.value.id === row.value.batchId)?.value.title} · {row.value.number}</small>
          <div className={css.metadata}><span>{t(row.value.judgment)}</span>{row.value.links.length ? row.value.links.map((l, i) => <span key={i}>{l.label}{catalog.value?.kind === 'catalog' && !links.some(current => sameLink(current, l)) && ' · ' + t('stale')}</span>) : <span>{t('unlinked')}</span>}</div>
        </div><div className={css.rowActions}><Button size="sm" variant="outline" onClick={() => setId(row.value.id)}>{t('viewQuestion')}</Button><Button size="sm" variant="outline" onClick={() => start(row.value, row.revision)}>{t('edit')} · {row.value.number}</Button></div>
      </article>) : <p>{t('empty')}</p> : pending.length ? pending.map(row => <Button key={row.key} variant="outline" onClick={() => setId(row.value.id)}>{row.value.title}</Button>) : <p>{t('noPending')}</p>}</div>
    </>}
    </div>
    {!bookId && browsing && <aside className={css.intake} aria-label={t('pendingIntake')}><h3>{t('pendingIntake')}</h3>
      {pending.length ? pending.map(row => <article key={row.key}><strong>{row.value.title}</strong><p>{row.value.pages.length} {t('photo')} · {questions.filter(q => q.value.batchId === row.value.id && !q.value.confirmed).length} {t('awaiting')}</p>
        {row.value.pages.some(p => p.state === 'failed') && <p>{t('recognitionFailed')} · {row.value.pages.filter(p => p.state === 'failed').length}</p>}
        <Button variant="outline" size="sm" aria-label={t('reviewIntake') + ' · ' + row.value.title} onClick={() => setId(row.value.id)}>{t('reviewIntake')}</Button>
      </article>) : <p>{t('noPending')}</p>}
    </aside>}
    </div>
  </section>
}
