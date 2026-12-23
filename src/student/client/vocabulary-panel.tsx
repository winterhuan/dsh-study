/** Workbench vocabulary notebook; review material reaches the tutor only through a real answer. */
import { currentSource, lessonSource } from '../notebooks/sources.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { EnglishWordReviewMode, StudentSessionId, TutoringSelection, VocabularyEntry, VocabularySource } from '../types.ts'
import type { LearningStatus } from '../profile/schema.ts'
import type { ExtractedVocabularyCandidate } from '../vocabulary/extract.ts'
import { englishGradeDefaults } from '../vocabulary/grade-band.ts'
import { phonicsFamilyKeys } from '../vocabulary/phonics.ts'
import { selectDailyReviewBatch } from '../vocabulary/review-state.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { VocabularyActions } from './vocabulary-actions.ts'
import { knowledgeAddress } from './resource.ts'
import type { Translate } from './locales.ts'
import { useEnglishSpeaker, type SpeakEnglish } from './english-speech.ts'
import { PhonicsChips } from './phonics-chips.tsx'
import { useProgressiveList } from './use-progressive-list.ts'
import css from './workbench.module.css'

type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
  synthesizeSpeech?: SpeakEnglish | undefined
  states?: Record<string, LearningStatus> | undefined
  learnerGrade?: string | undefined
  active: boolean
  actions: VocabularyActions
  startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void
  notify(message: string, success: boolean): void
  t: Translate
}

/** List, edit and review captured terms; only an actual tutor answer becomes evidence. */
export function VocabularyPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t, synthesizeSpeech, states = {}, learnerGrade }: Props) {
  const gradeDefaults = englishGradeDefaults(learnerGrade)
  const speech = useEnglishSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined)
  useEffect(() => { if (!visible || !active) speech.stop() }, [visible, active, sessionId])
  const [entries, setEntries] = useState<VocabularyEntry[]>([])
  const [refresh, setRefresh] = useState(0), [query, setQuery] = useState('')
  const [bookFilter, setBookFilter] = useState('all'), [lessonFilter, setLessonFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'focus' | 'unpracticed' | 'stable'>('all')
  const [reviewMode, setReviewMode] = useState<EnglishWordReviewMode>(gradeDefaults.defaultWordReviewMode)
  useEffect(() => { setReviewMode(gradeDefaults.defaultWordReviewMode) }, [gradeDefaults.band])
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState<string>(), [meaning, setMeaning] = useState(''), [reading, setReading] = useState(''), [note, setNote] = useState('')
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
    return !!currentSource(books, 'english', source)
  }
  function sourceOf(entry: VocabularyEntry) {
    const preferred = entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter) && isCurrentSource(source))
      ?? entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter))
      ?? entry.sources.find(source => isCurrentSource(source))
      ?? entry.sources[0]!
    const book = books?.find(item => item.book.id === preferred.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId)
    const resolved = lessonSource(books ?? [], 'english', entry.sources, { bookId: preferred.bookId, lessonId: preferred.lessonId })
    return { source: resolved ?? preferred, book, current: !!resolved, label: [book?.book.title ?? preferred.bookId, lesson?.title ?? preferred.lessonId].join(' · ') }
  }
  const bookOptions = [...new Map(entries.flatMap(entry => entry.sources.map(source => [source.bookId, books?.find(item => item.book.id === source.bookId)?.book.title ?? source.bookId] as const))).entries()]
  const lessonOptions = [...new Map(entries.flatMap(entry => entry.sources.filter(source => bookFilter === 'all' || source.bookId === bookFilter).map(source => {
    const book = books?.find(item => item.book.id === source.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === source.lessonId)
    return [source.lessonId, lesson?.title ?? source.lessonId] as const
  }))).entries()]
  const shown = entries.filter(entry => {
    const text = `${entry.term} ${entry.meaning} ${entry.reading} ${entry.note}`.toLocaleLowerCase()
    if (query.trim() && !text.includes(query.trim().toLocaleLowerCase())) return false
    if (bookFilter !== 'all' && !entry.sources.some(source => source.bookId === bookFilter)) return false
    if (lessonFilter !== 'all' && !entry.sources.some(source => (bookFilter === 'all' || source.bookId === bookFilter) && source.lessonId === lessonFilter)) return false
    const status = states[entry.id] ?? 'unknown'
    if (statusFilter === 'focus' && status !== 'weak' && status !== 'assisted' && status !== 'review' && status !== 'uncertain') return false
    if (statusFilter === 'unpracticed' && status !== 'unknown') return false
    if (statusFilter === 'stable' && status !== 'stable' && status !== 'progress') return false
    return true
  })
  const chosen = entries.filter(entry => selected.includes(entry.id))
  const group = chosen.length ? sourceOf(chosen[0]!) : undefined
  const sameGroup = !!group && chosen.every(entry => entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source)))
  async function save(entry: VocabularyEntry) {
    if (busy) return
    const key = `update:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      const reply = await actions.command(sessionId, { action: 'update', requestId: requestId(key), id: entry.id, revision: entry.revision, meaning, reading, note })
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
  const daily = selectDailyReviewBatch(entries, states, source => currentSource(books, 'english', source)?.source.indexSha256 ?? false)
  const badges = { unknown: 'wordsUnknown', weak: 'wordsWeak', assisted: 'wordsAssisted', uncertain: 'wordsUncertain', review: 'wordsReview', progress: 'wordsProgress', stable: 'wordsStable' } as const
  const badgeTone = (status: string) => status === 'weak' ? css.badgeError : status === 'assisted' || status === 'uncertain' || status === 'review' ? css.badgeWarn : status === 'stable' ? css.badgeSuccess : status === 'progress' ? css.badgeInfo : ''
  const phonicsIndex = useMemo(() => {
    const index = new Map<string, Array<{ id: string; term: string }>>()
    for (const candidate of entries) {
      const keys = phonicsFamilyKeys(candidate.term)
      if (!keys.length) continue
      const currentLessons = new Set<string>()
      for (const item of candidate.sources) {
        if (isCurrentSource(item)) currentLessons.add(`${item.bookId}\0${item.lessonId}`)
      }
      for (const lessonKey of currentLessons) {
        for (const k of keys) {
          const bucketKey = `${lessonKey}\0${k}`
          const list = index.get(bucketKey)
          if (list) list.push({ id: candidate.id, term: candidate.term })
          else index.set(bucketKey, [{ id: candidate.id, term: candidate.term }])
        }
      }
    }
    return index
  }, [entries, books])
  function sameLessonPhonicsPeers(entry: VocabularyEntry, source: VocabularySource): string[] {
    const keys = phonicsFamilyKeys(entry.term)
    if (!keys.length) return []
    const lessonKey = `${source.bookId}\0${source.lessonId}`
    const seen = new Set<string>([entry.id])
    const peers: string[] = []
    for (const k of keys) {
      for (const candidate of phonicsIndex.get(`${lessonKey}\0${k}`) ?? []) {
        if (seen.has(candidate.id)) continue
        seen.add(candidate.id)
        peers.push(candidate.term)
        if (peers.length >= 4) return peers
      }
    }
    return peers
  }
  async function practiceSelection(selection: TutoringSelection) {
    if (busy || !startTutoring) return
    const key = JSON.stringify(selection)
    if (practice.current?.key !== key) practice.current = { key, id: crypto.randomUUID() }
    setBusy(true); setError('')
    try { await startTutoring(sessionId, selection, practice.current.id); practice.current = undefined; notify(t('wbSent'), true) }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }
  async function practiceWords(recommended = false) {
    if (!recommended && (!group || !sameGroup || !group.current || !group.source.indexSha256)) return
    if (recommended && !daily) return
    const selection: TutoringSelection = recommended
      ? { kind: 'vocabulary', ...daily!, mode: reviewMode }
      : { kind: 'vocabulary', bookId: group!.source.bookId, lessonId: group!.source.lessonId, indexSha256: group!.source.indexSha256!, entryIds: selected, mode: reviewMode }
    await practiceSelection(selection)
  }
  const paged = useProgressiveList(shown, [query, bookFilter, lessonFilter, statusFilter], 30)
  return <div className={css.stack}>
    <div className={css.between}><h2>{t('wordsTitle')}</h2><div className={css.filters}><small>{t('wordsCount').replace('{n}', String(entries.length))}</small><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRefresh(value => value + 1)}>{t('wbRefresh')}</Button></div></div>
    <p className={css.muted}>{t('wordsHint')}</p>
    <section className={css.card} aria-label={t('wordsDaily')}><h3>{t('wordsDaily')}</h3>
      <p>{t('wordsDailyHelp')}</p>
      <div className={css.filters} role="group" aria-label={t('wordsReviewMode')}>
        {([
          ['listen-phonics', 'wordsModePhonics'],
          ['spell', 'wordsModeSpell'],
          ['context', 'wordsModeContext'],
        ] as const).map(([mode, label]) => <Button key={mode} size="sm" variant={reviewMode === mode ? 'primary' : 'outline'} aria-pressed={reviewMode === mode} onClick={() => setReviewMode(mode)}>{t(label)}</Button>)}
      </div>
      {daily ? <><p>{t('wordsDaily')}: {daily.entryIds.map(id => entries.find(entry => entry.id === id)!.term).join(' · ')}</p><Button disabled={busy || !startTutoring} onClick={() => void practiceWords(true)}>{t('wordsDailyStart')} · {daily.entryIds.length}</Button></> : <p>{t('wordsNoSource')}</p>}
    </section>
    <VocabularyImport key={sessionId} {...{ sessionId, actions, t, books, busy }} imported={() => setRefresh(value => value + 1)} />
    {speech.error && <p role="alert">{t('speechFailed')}</p>}
    {error && <p role="alert" className={css.notice}>{error}</p>}
    <input className={css.input} type="search" aria-label={t('wordsSearch')} placeholder={t('wordsSearch')} value={query} onChange={event => setQuery(event.target.value)} />
    <div className={css.filters}>
      {bookOptions.length > 0 && <>
        <select aria-label={t('wordsBookFilter')} value={bookFilter} onChange={event => { setBookFilter(event.target.value); setLessonFilter('all') }}><option value="all">{t('wordsAllBooks')}</option>{bookOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
        <select aria-label={t('wordsLessonFilter')} value={lessonFilter} onChange={event => setLessonFilter(event.target.value)}><option value="all">{t('wordsAllLessons')}</option>{lessonOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
      </>}
      {entries.length > 0 && <select aria-label={t('wordsStatusFilter')} value={statusFilter} onChange={event => setStatusFilter(event.target.value as typeof statusFilter)}>
        <option value="all">{t('wordsStatusAll')}</option>
        <option value="focus">{t('wordsStatusFocus')}</option>
        <option value="unpracticed">{t('wordsStatusUnpracticed')}</option>
        <option value="stable">{t('wordsStatusStable')}</option>
      </select>}
    </div>
    {chosen.length > 0 && <section className={css.card} aria-label={t('wordsPractice')}>
      <p>{t('wordsPracticeHelp')}</p>
      {group && sameGroup && <small className={css.muted}>{t('wordsSameLessonOnly').replace('{lesson}', group.label)}</small>}
      {!sameGroup || !group?.current || !group.source.indexSha256 ? <p role="status">{t('wordsMixed')}</p> : null}
      <div className={css.between}>
        <Button disabled={busy || !startTutoring || !sameGroup || !group?.current || !group.source.indexSha256} onClick={() => void practiceWords()}>{t('wordsPractice')} · {selected.length}</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setSelected([])}>{t('wordsClearSelection')}</Button>
      </div>
    </section>}
    {busy && !entries.length && <div className={css.loading} aria-busy="true" aria-label={t('wordsTitle')}><span /></div>}
    {!entries.length && !busy && <p className={css.notice}>{t('wordsEmpty')}</p>}
    {paged.visible.map(entry => {
      const source = sourceOf(entry)
      const status = states[entry.id] ?? 'unknown'
      const peers = sameLessonPhonicsPeers(entry, source.source)
      const isSelected = selected.includes(entry.id)
      const matchesGroup = !group || entry.sources.some(item => item.bookId === group.source.bookId && item.lessonId === group.source.lessonId && isCurrentSource(item))
      const canCheck = isSelected || (selected.length < 10 && source.current && matchesGroup)
      return <article className={css.card} key={entry.id}>
        <div className={css.between}><span className={`${css.badge} ${badgeTone(status)}`} data-status={status}>{t(badges[status])}</span><small>{source.label}</small></div>
        <label><input type="checkbox" aria-label={t('wordsSelect')} checked={isSelected} disabled={busy || !canCheck} onChange={event => setSelected(previous => event.target.checked ? [...previous, entry.id] : previous.filter(id => id !== entry.id))} /> <strong>{entry.term}</strong>{entry.reading && <small> /{entry.reading}/</small>}</label>
        <PhonicsChips term={entry.term} t={t} />
        {peers.length > 0 && <small className={css.muted}>{t('wordsPhonicsFamily')}: {peers.join(' · ')}</small>}
        <div className={css.filters}>{([{ key: entry.id, text: entry.term, slow: false, label: 'speechRead' }, { key: entry.id + ':slow', text: entry.term, slow: true, label: 'speechSlow' }, ...(source.current && source.source.sentence ? [{ key: entry.id + ':example', text: source.source.sentence, slow: false, label: 'speechExample' }] : [])] as const).map(item => <Button key={item.key} size="sm" variant="outline" aria-pressed={speech.playingKey === item.key} onClick={() => void speech.speak(item.key, item.text, { slow: item.slow })}>{t(speech.playingKey === item.key ? 'speechStop' : item.label as 'speechRead' | 'speechSlow' | 'speechExample')}</Button>)}</div>
        {editing === entry.id ? <form className={css.form} onSubmit={event => { event.preventDefault(); void save(entry) }}>
          <label>{t('wordsMeaning')}<textarea rows={3} maxLength={1000} value={meaning} disabled={busy} onChange={event => setMeaning(event.target.value)} /></label>
          <label>{t('wordsReading')}<input maxLength={120} value={reading} disabled={busy} onChange={event => setReading(event.target.value)} /></label>
          <label>{t('wordsNote')}<input maxLength={1000} value={note} disabled={busy} onChange={event => setNote(event.target.value)} /></label>
          <div className={css.between}><Button size="sm" type="submit" disabled={busy}>{t('wordsSave')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(undefined)}>{t('wordsCancel')}</Button></div>
        </form> : <>
          <p>{entry.meaning || t('wordsMeaningEmpty')}</p>
          {source.current && source.source.sentence && <small>{t('wordsSentence')}: {source.source.sentence}</small>}
          <small className={css.muted}>{t('wordsCapturedAt')} · {new Date(entry.createdAt).toLocaleString()}</small>
          {entry.note && <small>{entry.note}</small>}
          {!source.current && <p role="status" className={css.notice}>{t('wordsStale')}</p>}
          <div className={css.filters}>
            {startTutoring && source.current && source.source.indexSha256 && <Button size="sm" variant="primary" disabled={busy} onClick={() => void practiceSelection({ kind: 'vocabulary', bookId: source.source.bookId, lessonId: source.source.lessonId, indexSha256: source.source.indexSha256!, entryIds: [entry.id], mode: reviewMode })}>{t('practiceOne')}</Button>}
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(entry.id); setMeaning(entry.meaning); setReading(entry.reading); setNote(entry.note) }}>{t('wordsEdit')}</Button>
            {openKnowledgeLesson && <Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, source.source.bookId, source.source.lessonId)}>{t('wordsSource')}</Button>}
            {removing === entry.id ? <><Button size="sm" variant="outline" disabled={busy} onClick={() => void remove(entry)}>{t('wordsRemove')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(undefined)}>{t('wordsCancel')}</Button></> : <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(entry.id)}>{t('wordsRemove')}</Button>}
          </div>
        </>}
      </article>
    })}
    {paged.hasMore && <div className={css.filters}><Button size="sm" variant="outline" onClick={paged.showMore}>{t('listShowMore')} · {paged.visibleCount}/{paged.total}</Button><Button size="sm" variant="ghost" onClick={paged.showAll}>{t('listShowAll')}</Button></div>}
  </div>
}


function VocabularyImport({ sessionId, actions, t, books, busy, imported }: { sessionId: StudentSessionId; actions: VocabularyActions; t: Translate; books: KnowledgeBook[] | undefined; busy: boolean; imported(): void }) {
  const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState('')
  const [candidates, setCandidates] = useState<(ExtractedVocabularyCandidate & { checked: boolean })[]>([])
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [extracted, setExtracted] = useState(false)
  const generation = useRef(0), receipt = useRef<{ key: string; id: string } | undefined>(undefined)
  useEffect(() => () => { generation.current++ }, [])
  const available = books?.filter(book => book.book.subject === 'english' && book.book.enabled !== false && book.indexState === 'current') ?? []
  const book = available.find(book => book.book.id === bookId)
  function reset() { generation.current++; setCandidates([]); setExtracted(false); setPending(false); setError(''); receipt.current = undefined }
  async function extract() {
    if (!book || pending) return
    const version = ++generation.current
    setPending(true); setError('')
    try {
      const reply = await actions.command(sessionId, { action: 'extract', bookId, ...(lessonId ? { lessonId } : {}) })
      if (generation.current !== version) return
      setCandidates((reply.candidates ?? []).map((item, index, all) => ({ ...item, checked: !item.alreadySaved && all.slice(0, index).filter(candidate => !candidate.alreadySaved).length < 50 }))); setExtracted(true); receipt.current = undefined
    } catch (reason) { if (generation.current === version) setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { if (generation.current === version) setPending(false) }
  }
  const selected = candidates.filter(candidate => candidate.checked)
  async function save() {
    if (pending || !selected.length || selected.length > 50) return
    const items = selected.map(({ term, reading, meaning, source }) => ({ term, ...(reading !== undefined ? { reading } : {}), ...(meaning !== undefined ? { meaning } : {}), source }))
    const key = JSON.stringify(items)
    if (receipt.current?.key !== key) receipt.current = { key, id: crypto.randomUUID() }
    const version = generation.current
    setPending(true); setError('')
    try {
      await actions.command(sessionId, { action: 'add-batch', requestId: receipt.current.id, items })
      if (generation.current !== version) return
      setCandidates(previous => previous.map(item => item.checked ? { ...item, checked: false, alreadySaved: true } : item)); receipt.current = undefined; imported()
    } catch (reason) { if (generation.current === version) setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { if (generation.current === version) setPending(false) }
  }
  return <details className={css.card}><summary>{t('wordsImport')}</summary>
    <div className={css.form}>
      <p className={css.muted}>{t('wordsImportHelp')}</p>
      <label>{t('wordsImportBook')}<select value={bookId} disabled={pending} onChange={event => { reset(); setBookId(event.target.value); setLessonId('') }}><option value="">{t('wordsChooseBook')}</option>{available.map(item => <option key={item.book.id} value={item.book.id}>{item.book.title}</option>)}</select></label>
      <label>{t('wordsImportLesson')}<select value={lessonId} disabled={pending} onChange={event => { reset(); setLessonId(event.target.value) }}><option value="">{t('wordsAllLessons')}</option>{book?.index?.lessons.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <div><Button size="sm" variant="outline" disabled={pending || busy || !book} onClick={() => void extract()}>{t('wordsExtract')}</Button></div>
      {extracted && !candidates.length && <p className={css.notice}>{t('wordsCandidatesEmpty')}</p>}
      {candidates.map((item, index) => <div className={css.card} key={item.term}>
        <label><input type="checkbox" checked={item.checked} disabled={pending || (!item.checked && selected.length >= 50)} onChange={event => setCandidates(previous => previous.map((value, at) => at === index ? { ...value, checked: event.target.checked } : value))} /> <strong>{item.term}</strong> {item.alreadySaved && <small className={css.badge}>{t('wordsAlreadySaved')}</small>}</label>
        <label>{t('wordsMeaning')} · {item.term}<input className={css.input} maxLength={1000} value={item.meaning ?? ''} disabled={pending} onChange={event => setCandidates(previous => previous.map((value, at) => at === index ? { ...value, meaning: event.target.value } : value))} /></label>
        <label>{t('wordsReading')} · {item.term}<input className={css.input} maxLength={120} value={item.reading ?? ''} disabled={pending} onChange={event => setCandidates(previous => previous.map((value, at) => at === index ? { ...value, reading: event.target.value } : value))} /></label>
        {item.source.sentence && <small className={css.muted}>{item.source.sentence}</small>}
      </div>)}
      {candidates.length > 0 && <Button size="sm" variant="primary" disabled={pending || busy || !selected.length} onClick={() => void save()}>{t('wordsImportSelected')} · {selected.length}</Button>}
      {error && <p role="alert" className={css.notice}>{error}</p>}
    </div>
  </details>
}
