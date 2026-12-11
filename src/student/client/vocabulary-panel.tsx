/** Workbench vocabulary notebook; review material reaches the tutor only through a real answer. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentSessionId, TutoringSelection, VocabularyEntry, VocabularySource } from '../types.ts'
import type { VocabularyActions } from './vocabulary-actions.ts'
import { knowledgeAddress } from './resource.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
  active: boolean
  actions: VocabularyActions
  startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void
  notify(message: string, success: boolean): void
  t: Translate
}

/** List, edit and review captured terms; only an actual tutor answer becomes evidence. */
export function VocabularyPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t }: Props) {
  const [entries, setEntries] = useState<VocabularyEntry[]>([])
  const [refresh, setRefresh] = useState(0), [query, setQuery] = useState('')
  const [bookFilter, setBookFilter] = useState('all'), [lessonFilter, setLessonFilter] = useState('all')
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState<string>(), [meaning, setMeaning] = useState(''), [reading, setReading] = useState('')
  const [removing, setRemoving] = useState<string>(), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const requests = useRef(new Map<string, string>()), practice = useRef<{ key: string; id: string } | undefined>(undefined)
  const catalog = useResource<'student-knowledge'>(visible && active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const books = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined
  useEffect(() => {
    if (!visible || !active) return
    let alive = true
    setBusy(true); setError('')
    void actions.command(sessionId, { action: 'list' }).then(reply => { if (alive) setEntries(reply.entries ?? []) }).catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : t('wordsEmpty')) }).finally(() => { if (alive) setBusy(false) })
    return () => { alive = false }
  }, [visible, active, refresh, sessionId])
  function requestId(key: string) {
    if (!requests.current.has(key)) requests.current.set(key, crypto.randomUUID())
    return requests.current.get(key)!
  }
  function isCurrentSource(source: VocabularySource) {
    const book = books?.find(item => item.book.id === source.bookId)
    const page = book?.pages.find(item => item.id === source.pageId)
    return !!book && book.book.enabled !== false && !!page && page.status === 'confirmed' && page.contentSha256 === source.contentSha256 && (!source.indexSha256 || book.indexState === 'current' && book.index?.review.candidateSha256 === source.indexSha256)
  }
  function sourceOf(entry: VocabularyEntry) {
    const preferred = entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter) && isCurrentSource(source))
      ?? entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter))
      ?? entry.sources.find(source => isCurrentSource(source))
      ?? entry.sources[0]!
    const book = books?.find(item => item.book.id === preferred.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId)
    return { source: preferred, book, current: isCurrentSource(preferred), label: [book?.book.title ?? preferred.bookId, lesson?.title ?? preferred.lessonId].join(' · ') }
  }
  const bookOptions = [...new Map(entries.flatMap(entry => entry.sources.map(source => [source.bookId, books?.find(item => item.book.id === source.bookId)?.book.title ?? source.bookId] as const))).entries()]
  const lessonOptions = [...new Map(entries.flatMap(entry => entry.sources.filter(source => bookFilter === 'all' || source.bookId === bookFilter).map(source => {
    const book = books?.find(item => item.book.id === source.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === source.lessonId)
    return [source.lessonId, lesson?.title ?? source.lessonId] as const
  }))).entries()]
  const shown = entries.filter(entry => {
    const text = `${entry.term} ${entry.meaning} ${entry.reading}`.toLocaleLowerCase()
    if (query.trim() && !text.includes(query.trim().toLocaleLowerCase())) return false
    if (bookFilter !== 'all' && !entry.sources.some(source => source.bookId === bookFilter)) return false
    if (lessonFilter !== 'all' && !entry.sources.some(source => (bookFilter === 'all' || source.bookId === bookFilter) && source.lessonId === lessonFilter)) return false
    return true
  })
  const chosen = entries.filter(entry => selected.includes(entry.id))
  const group = chosen.length ? sourceOf(chosen[0]!) : undefined
  const sameGroup = !!group && chosen.every(entry => entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && source.indexSha256 === group.source.indexSha256 && isCurrentSource(source)))
  async function save(entry: VocabularyEntry) {
    if (busy) return
    const key = `update:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      const reply = await actions.command(sessionId, { action: 'update', requestId: requestId(key), id: entry.id, revision: entry.revision, meaning, reading })
      if (reply.entry) setEntries(previous => previous.map(item => item.id === entry.id ? reply.entry! : item))
      requests.current.delete(key); setEditing(undefined); notify(t('wordsSave'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }
  async function remove(entry: VocabularyEntry) {
    if (busy) return
    const key = `remove:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      await actions.command(sessionId, { action: 'remove', requestId: requestId(key), id: entry.id, revision: entry.revision })
      requests.current.delete(key); setEntries(previous => previous.filter(item => item.id !== entry.id)); setSelected(previous => previous.filter(id => id !== entry.id)); setRemoving(undefined); notify(t('wordsRemove'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }
  async function practiceWords() {
    if (!startTutoring || !group || !sameGroup || !group.current || !group.source.indexSha256) return
    const selection: TutoringSelection = { kind: 'vocabulary', bookId: group.source.bookId, lessonId: group.source.lessonId, indexSha256: group.source.indexSha256, entryIds: selected }
    const key = JSON.stringify(selection)
    if (practice.current?.key !== key) practice.current = { key, id: crypto.randomUUID() }
    setBusy(true); setError('')
    try { await startTutoring(sessionId, selection, practice.current.id); practice.current = undefined; notify(t('wbSent'), true) }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }
  return <div className={css.stack}>
    <div className={css.between}><h2>{t('wordsTitle')}</h2><div className={css.filters}><small>{t('wordsCount').replace('{n}', String(entries.length))}</small><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRefresh(value => value + 1)}>{t('wbRefresh')}</Button></div></div>
    <p className={css.muted}>{t('wordsHint')}</p>
    {error && <p role="alert" className={css.notice}>{error}</p>}
    <input className={css.input} type="search" aria-label={t('wordsSearch')} placeholder={t('wordsSearch')} value={query} onChange={event => setQuery(event.target.value)} />
    {bookOptions.length > 0 && <div className={css.filters}>
      <select aria-label={t('wordsBookFilter')} value={bookFilter} onChange={event => { setBookFilter(event.target.value); setLessonFilter('all') }}><option value="all">{t('wordsAllBooks')}</option>{bookOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
      <select aria-label={t('wordsLessonFilter')} value={lessonFilter} onChange={event => setLessonFilter(event.target.value)}><option value="all">{t('wordsAllLessons')}</option>{lessonOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
    </div>}
    {busy && !entries.length && <div className={css.loading} aria-busy="true" aria-label={t('wordsTitle')}><span /></div>}
    {!entries.length && !busy && <p className={css.notice}>{t('wordsEmpty')}</p>}
    {shown.map(entry => {
      const source = sourceOf(entry)
      return <article className={css.card} key={entry.id}>
        <div className={css.between}><label><input type="checkbox" aria-label={t('wordsSelect')} checked={selected.includes(entry.id)} disabled={busy || (!selected.includes(entry.id) && selected.length >= 10)} onChange={event => setSelected(previous => event.target.checked ? [...previous, entry.id] : previous.filter(id => id !== entry.id))} /> <strong>{entry.term}</strong>{entry.reading && <small> /{entry.reading}/</small>}</label><small>{source.label}</small></div>
        {editing === entry.id ? <form className={css.form} onSubmit={event => { event.preventDefault(); void save(entry) }}>
          <label>{t('wordsMeaning')}<textarea rows={3} maxLength={1000} value={meaning} disabled={busy} onChange={event => setMeaning(event.target.value)} /></label>
          <label>{t('wordsReading')}<input maxLength={120} value={reading} disabled={busy} onChange={event => setReading(event.target.value)} /></label>
          <div className={css.between}><Button size="sm" type="submit" disabled={busy}>{t('wordsSave')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(undefined)}>{t('wordsCancel')}</Button></div>
        </form> : <>
          <p>{entry.meaning || t('wordsMeaningEmpty')}</p>
          {source.source.sentence && <small>{t('wordsSentence')}: {source.source.sentence}</small>}
          <small className={css.muted}>{t('wordsCapturedAt')} · {new Date(entry.createdAt).toLocaleString()}</small>
          {entry.note && <small>{entry.note}</small>}
          {!source.current && <p role="status" className={css.notice}>{t('wordsStale')}</p>}
          <div className={css.filters}><Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(entry.id); setMeaning(entry.meaning); setReading(entry.reading) }}>{t('wordsEdit')}</Button>
            {openKnowledgeLesson && <Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, source.source.bookId, source.source.lessonId)}>{t('wordsSource')}</Button>}
            {removing === entry.id ? <><Button size="sm" variant="outline" disabled={busy} onClick={() => void remove(entry)}>{t('wordsRemove')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(undefined)}>{t('wordsCancel')}</Button></> : <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(entry.id)}>{t('wordsRemove')}</Button>}
          </div>
        </>}
      </article>
    })}
    {chosen.length > 0 && <section className={css.card}>
      <p>{t('wordsPracticeHelp')}</p>
      {group && sameGroup && <small className={css.muted}>{t('wordsSameLessonOnly').replace('{lesson}', group.label)}</small>}
      {!sameGroup || !group?.current || !group.source.indexSha256 ? <p role="status">{t('wordsMixed')}</p> : null}
      <div className={css.between}>
        <Button disabled={busy || !startTutoring || !sameGroup || !group?.current || !group.source.indexSha256} onClick={() => void practiceWords()}>{t('wordsPractice')} · {selected.length}</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setSelected([])}>{t('wordsClearSelection')}</Button>
      </div>
    </section>}
  </div>
}
