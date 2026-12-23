/** Workbench Chinese wordbook; review material reaches the tutor only through a real answer. */
import { currentSource, lessonSource } from '../notebooks/sources.ts'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useProgressiveList } from './use-progressive-list.ts'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {
  ChineseWordCategory,
  ChineseWordEntry,
  ChineseWordReviewMode,
  ChineseWordSource,
  ExtractedChineseWordCandidate,
  StudentSessionId,
  TutoringSelection,
} from '../types.ts'
import type { LearningStatus } from '../profile/schema.ts'
import { selectChineseDailyReviewBatch } from '../chinese-wordbook/review-state.ts'
import { chineseGradeDefaults } from '../chinese-wordbook/grade-band.ts'
import { findLookalikeGroup, lookupHanziInfo, parsePolyphoneReadings } from '../chinese-wordbook/hanzi-info.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { ChineseWordbookActions } from './chinese-wordbook-actions.ts'
import { knowledgeAddress } from './resource.ts'
import type { Translate } from './locales.ts'
import { useTextSpeaker, type SpeakText } from './english-speech.ts'
import css from './workbench.module.css'

const CATEGORIES: readonly ChineseWordCategory[] = ['char-read', 'char-write', 'word', 'polyphone', 'sentence']
const CATEGORY_KEYS = {
  'char-read': 'zhCatCharRead',
  'char-write': 'zhCatCharWrite',
  word: 'zhCatWord',
  polyphone: 'zhCatPolyphone',
  sentence: 'zhCatSentence',
} as const
const REVIEW_MODES: readonly ChineseWordReviewMode[] = ['recognize', 'dictate', 'sentence']
const MODE_KEYS = {
  recognize: 'zhModeRecognize',
  dictate: 'zhModeDictate',
  sentence: 'zhModeSentence',
} as const

type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
  synthesizeSpeech?: SpeakText | undefined
  states?: Record<string, LearningStatus> | undefined
  learnerGrade?: string | undefined
  active: boolean
  actions: ChineseWordbookActions
  startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void
  openExams?(): void
  notify(message: string, success: boolean): void
  t: Translate
}

/** List, extract, edit and review captured Chinese characters, words, polyphones and sentences. */
export function ChineseWordbookPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, openExams, notify, t, synthesizeSpeech, states = {}, learnerGrade }: Props) {
  const gradeDefaults = chineseGradeDefaults(learnerGrade)
  const speech = useTextSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined)
  useEffect(() => { if (!visible || !active) speech.stop() }, [visible, active, sessionId])
  const [entries, setEntries] = useState<ChineseWordEntry[]>([])
  const [refresh, setRefresh] = useState(0), [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | ChineseWordCategory>('all')
  const [bookFilter, setBookFilter] = useState('all'), [lessonFilter, setLessonFilter] = useState('all')
  const [reviewMode, setReviewMode] = useState<ChineseWordReviewMode>(gradeDefaults.defaultWordbookReviewMode)
  useEffect(() => { setReviewMode(gradeDefaults.defaultWordbookReviewMode) }, [gradeDefaults.band])
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState<string>(), [pinyin, setPinyin] = useState(''), [meaning, setMeaning] = useState(''), [note, setNote] = useState('')
  const [removing, setRemoving] = useState<string>(), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const requests = useRef(new Map<string, string>()), practice = useRef<{ key: string; id: string } | undefined>(undefined)
  const catalog = useResource<'student-knowledge'>(visible && active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const books = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined

  useEffect(() => {
    if (!visible || !active) return
    let alive = true
    setBusy(true); setError('')
    void actions.command(sessionId, { action: 'list' })
      .then(reply => { if (alive) setEntries(reply.entries ?? []) })
      .catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : t('zhWordsEmpty')) })
      .finally(() => { if (alive) setBusy(false) })
    return () => { alive = false }
  }, [visible, active, refresh, sessionId])

  function requestId(key: string) {
    if (!requests.current.has(key)) requests.current.set(key, crypto.randomUUID())
    return requests.current.get(key)!
  }

  function isCurrentSource(source: ChineseWordSource) {
    return !!currentSource(books, 'chinese', source)
  }
  function sourceOf(entry: ChineseWordEntry) {
    const preferred = entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter) && isCurrentSource(source))
      ?? entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter))
      ?? entry.sources.find(source => isCurrentSource(source))
      ?? entry.sources[0]!
    const book = books?.find(item => item.book.id === preferred.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId)
    const resolved = lessonSource(books ?? [], 'chinese', entry.sources, { bookId: preferred.bookId, lessonId: preferred.lessonId })
    return { source: resolved ?? preferred, book, current: !!resolved, label: [book?.book.title ?? preferred.bookId, lesson?.title ?? preferred.lessonId].join(' · ') }
  }

  const bookOptions = [...new Map(entries.flatMap(entry => entry.sources.map(source => [source.bookId, books?.find(item => item.book.id === source.bookId)?.book.title ?? source.bookId] as const))).entries()]
  const lessonOptions = [...new Map(entries.flatMap(entry => entry.sources.filter(source => bookFilter === 'all' || source.bookId === bookFilter).map(source => {
    const book = books?.find(item => item.book.id === source.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === source.lessonId)
    return [source.lessonId, lesson?.title ?? source.lessonId] as const
  }))).entries()]

  const shown = entries.filter(entry => {
    if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false
    const text = `${entry.term} ${entry.pinyin} ${entry.meaning} ${entry.note}`.toLocaleLowerCase()
    if (query.trim() && !text.includes(query.trim().toLocaleLowerCase())) return false
    if (bookFilter !== 'all' && !entry.sources.some(source => source.bookId === bookFilter)) return false
    if (lessonFilter !== 'all' && !entry.sources.some(source => (bookFilter === 'all' || source.bookId === bookFilter) && source.lessonId === lessonFilter)) return false
    return true
  })

  const chosen = entries.filter(entry => selected.includes(entry.id))
  const group = chosen.length ? sourceOf(chosen[0]!) : undefined
  const sameGroup = !!group && chosen.every(entry => entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source)))

  async function save(entry: ChineseWordEntry) {
    if (busy) return
    const key = `update:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      const reply = await actions.command(sessionId, { action: 'update', requestId: requestId(key), id: entry.id, revision: entry.revision, pinyin, meaning, note })
      if (reply.entry) setEntries(previous => previous.map(item => item.id === entry.id ? reply.entry! : item))
      requests.current.delete(key); setEditing(undefined); notify(t('wordsSave'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  async function remove(entry: ChineseWordEntry) {
    if (busy) return
    const key = `remove:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      await actions.command(sessionId, { action: 'remove', requestId: requestId(key), id: entry.id, revision: entry.revision })
      requests.current.delete(key); setEntries(previous => previous.filter(item => item.id !== entry.id)); setSelected(previous => previous.filter(id => id !== entry.id)); setRemoving(undefined); notify(t('wordsRemove'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  const daily = selectChineseDailyReviewBatch(entries, states, source => currentSource(books, 'chinese', source)?.source.indexSha256 ?? false)
  const badges = { unknown: 'wordsUnknown', weak: 'wordsWeak', assisted: 'wordsAssisted', uncertain: 'wordsUncertain', review: 'wordsReview', progress: 'wordsProgress', stable: 'wordsStable' } as const
  const badgeTone = (status: string) => status === 'weak' ? css.badgeError : status === 'assisted' || status === 'uncertain' || status === 'review' ? css.badgeWarn : status === 'stable' ? css.badgeSuccess : status === 'progress' ? css.badgeInfo : ''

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
      ? { kind: 'chinese-wordbook', ...daily!, mode: reviewMode }
      : { kind: 'chinese-wordbook', bookId: group!.source.bookId, lessonId: group!.source.lessonId, indexSha256: group!.source.indexSha256!, entryIds: selected, mode: reviewMode }
    await practiceSelection(selection)
  }
  async function practiceSingleWord(entry: ChineseWordEntry, source: ChineseWordSource) {
    if (!source.indexSha256) return
    await practiceSelection({ kind: 'chinese-wordbook', bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256, entryIds: [entry.id], mode: reviewMode })
  }
  const paged = useProgressiveList(shown, [query, categoryFilter, bookFilter, lessonFilter], 30)

  return <div className={css.stack}>
    <div className={css.between}><h2>{t('zhWordsTitle')}</h2><div className={css.filters}><small>{t('zhWordsCount').replace('{n}', String(entries.length))}</small>{openExams && <Button size="sm" variant="outline" onClick={openExams}>{t('zhOpenDictationPaper')}</Button>}<Button size="sm" variant="ghost" disabled={busy} onClick={() => setRefresh(value => value + 1)}>{t('wbRefresh')}</Button></div></div>
    <p className={css.muted}>{t('wordsHint')}</p>
    {gradeDefaults.band !== 'unknown' && <small className={css.muted}>{t('zhGradeBandHint').replace('{stage}', gradeDefaults.writingStageLabel)}</small>}
    <ChineseWordImporter books={books} sessionId={sessionId} actions={actions} busy={busy} onImported={() => setRefresh(value => value + 1)} notify={notify} t={t} />
    <input type="search" className={css.input} aria-label={t('zhWordsSearch')} placeholder={t('zhWordsSearch')} value={query} onChange={event => setQuery(event.target.value)} />
    <div className={css.filters} role="group" aria-label={t('zhCatFilter')}>
      <Button size="sm" variant={categoryFilter === 'all' ? 'primary' : 'ghost'} aria-pressed={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')}>{t('wbAll')}</Button>
      {CATEGORIES.map(cat => <Button key={cat} size="sm" variant={categoryFilter === cat ? 'primary' : 'ghost'} aria-pressed={categoryFilter === cat} onClick={() => setCategoryFilter(cat)}>{t(CATEGORY_KEYS[cat])}</Button>)}
    </div>
    {!!bookOptions.length && <div className={css.filters}>
      <select className={css.input} aria-label={t('wordsBookFilter')} value={bookFilter} onChange={event => { setBookFilter(event.target.value); setLessonFilter('all') }}><option value="all">{t('wordsAllBooks')}</option>{bookOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
      <select className={css.input} aria-label={t('wordsLessonFilter')} value={lessonFilter} onChange={event => setLessonFilter(event.target.value)}><option value="all">{t('wordsAllLessons')}</option>{lessonOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
    </div>}
    {startTutoring && <div className={css.section}>
      <div className={css.filters} role="group" aria-label={t('zhReviewMode')}>
        {REVIEW_MODES.map(mode => <Button key={mode} size="sm" variant={reviewMode === mode ? 'primary' : 'outline'} aria-pressed={reviewMode === mode} onClick={() => setReviewMode(mode)}>{t(MODE_KEYS[mode])}</Button>)}
      </div>
      <div className={css.between}><small>{selected.length ? `${selected.length} / 10` : t('zhWordsPracticeHelp')}</small>
        <div className={css.filters}>
          {daily && <Button size="sm" variant="outline" disabled={busy} onClick={() => void practiceWords(true)}>{t('wordsDaily')} · {daily.entryIds.length}</Button>}
          {!!selected.length && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setSelected([])}>{t('wordsClearSelection')}</Button>}
          <Button size="sm" variant="primary" disabled={busy || !selected.length || selected.length > 10 || !sameGroup || !group?.current || !group?.source.indexSha256} onClick={() => void practiceWords(false)}>{t('wordsPractice')}</Button>
        </div>
      </div>
      {!!selected.length && group && <small className={css.muted}>{t('wordsSameLessonOnly').replace('{lesson}', group.label)}</small>}
      {!!selected.length && !sameGroup && <p role="alert">{t('zhWordsMixed')}</p>}
    </div>}
    {error && <p role="alert">{error}</p>}
    {speech.error && <p role="alert">{t('speechFailed')}</p>}
    {!shown.length && !busy && <p className={css.notice}>{t('zhWordsEmpty')}</p>}
    {paged.visible.map(entry => {
      const info = sourceOf(entry)
      const status = states[entry.id] ?? 'unknown'
      const checked = selected.includes(entry.id)
      const canCheck = info.current && !!info.source.indexSha256 && (!selected.length || checked || (selected.length < 10 && !!group && entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source))))
      return <article key={entry.id} className={css.card}>
        <div className={css.between}>
          <label><input type="checkbox" aria-label={entry.term} checked={checked} disabled={busy || !canCheck} onChange={event => setSelected(previous => event.target.checked ? [...previous, entry.id] : previous.filter(id => id !== entry.id))} /> <strong>{entry.term}</strong>{entry.pinyin && <small> · {entry.pinyin}</small>}</label>
          <div className={css.filters}>
            <span className={css.badge}>{t(CATEGORY_KEYS[entry.category])}</span>
            <span className={`${css.badge} ${badgeTone(status)}`}>{t(badges[status])}</span>
            {([false, true] as const).map(slow => <Button key={String(slow)} size="sm" variant="ghost" aria-pressed={speech.playingKey === entry.id + slow} onClick={() => void speech.speak(entry.id + slow, entry.term, { slow, language: 'zh' })}>{t(speech.playingKey === entry.id + slow ? 'speechStop' : slow ? 'speechSlow' : 'speechRead')}</Button>)}
          </div>
        </div>
        {editing === entry.id ? <div className={css.form}>
          <label>{t('zhPinyin')}<input className={css.input} maxLength={200} value={pinyin} onChange={event => setPinyin(event.target.value)} /></label>
          <label>{t('wordsMeaning')}<textarea className={css.input} maxLength={1000} value={meaning} onChange={event => setMeaning(event.target.value)} /></label>
          <label>{t('zhNote')}<input className={css.input} maxLength={1000} value={note} onChange={event => setNote(event.target.value)} /></label>
          <div className={css.filters}><Button size="sm" variant="primary" disabled={busy} onClick={() => void save(entry)}>{t('wordsSave')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(undefined)}>{t('wordsCancel')}</Button></div>
        </div> : <>
          <p>{entry.meaning || <span className={css.muted}>{t('wordsMeaningEmpty')}</span>}</p>
          {entry.note && <small className={css.muted}>{entry.note}</small>}
          {entry.category !== 'sentence' && <HanziReferenceCard entry={entry} defaultOpen={gradeDefaults.defaultExpandHanziCard && entry.category === 'char-write'} t={t} />}
          {info.current && info.source.sentence && <small className={css.muted}>{t('wordsSentence')}：{info.source.sentence}</small>}
          <small className={css.muted}>{t('wordsSource')}：{info.label} · {t('wordsCapturedAt')} {new Date(entry.createdAt).toLocaleDateString()}</small>
          {!info.current && <p role="status">{t('wordsStale')}</p>}
          <div className={css.filters}>
            {startTutoring && info.current && info.source.indexSha256 && <Button size="sm" variant="primary" disabled={busy} onClick={() => void practiceSingleWord(entry, info.source)}>{t('practiceOne')}</Button>}
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(entry.id); setPinyin(entry.pinyin); setMeaning(entry.meaning); setNote(entry.note); setRemoving(undefined) }}>{t('wordsEdit')}</Button>
            {openKnowledgeLesson && info.book && <Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, info.source.bookId, info.source.lessonId)}>{t('listeningBackLesson')}</Button>}
            {removing === entry.id
              ? <><Button size="sm" variant="primary" disabled={busy} onClick={() => void remove(entry)}>{t('wordsRemove')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(undefined)}>{t('wordsCancel')}</Button></>
              : <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(entry.id)}>{t('wordsRemove')}</Button>}
          </div>
        </>}
      </article>
    })}
    {paged.hasMore && <div className={css.filters}><Button size="sm" variant="outline" onClick={paged.showMore}>{t('listShowMore')} · {paged.visibleCount}/{paged.total}</Button><Button size="sm" variant="ghost" onClick={paged.showAll}>{t('listShowAll')}</Button></div>}
  </div>
}

function ChineseWordImporter({ books, sessionId, actions, busy, onImported, notify, t }: { books: KnowledgeBook[] | undefined; sessionId: StudentSessionId; actions: ChineseWordbookActions; busy: boolean; onImported(): void; notify(message: string, success: boolean): void; t: Translate }) {
  const available = books?.filter(book => book.book.subject === 'chinese' && book.book.enabled !== false && book.indexState === 'current') ?? []
  const [open, setOpen] = useState(false), [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState('')
  const [candidates, setCandidates] = useState<ExtractedChineseWordCandidate[]>(), [picked, setPicked] = useState<string[]>([]), [working, setWorking] = useState(false), [error, setError] = useState('')
  const batchRequest = useRef<{ key: string; id: string } | undefined>(undefined)
  const book = available.find(item => item.book.id === bookId) ?? available[0]
  if (!available.length) return null
  const lessons = book?.index?.lessons ?? []
  const keyOf = (candidate: ExtractedChineseWordCandidate) => `${candidate.category}:${candidate.term}`

  async function extract() {
    if (!book || working) return
    setWorking(true); setError('')
    try {
      const reply = await actions.command(sessionId, { action: 'extract', bookId: book.book.id, ...(lessonId ? { lessonId } : {}) })
      const list = reply.candidates ?? []
      setCandidates(list)
      setPicked(list.filter(item => !item.alreadySaved).slice(0, 50).map(keyOf))
      batchRequest.current = undefined
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setWorking(false) }
  }

  async function save() {
    if (!candidates || !picked.length || working) return
    const items = candidates
      .filter(item => picked.includes(keyOf(item)))
      .slice(0, 50)
      .map(item => ({ term: item.term, category: item.category, ...(item.pinyin ? { pinyin: item.pinyin } : {}), ...(item.meaning ? { meaning: item.meaning } : {}), source: item.source }))
    const key = JSON.stringify(items)
    if (batchRequest.current?.key !== key) batchRequest.current = { key, id: crypto.randomUUID() }
    setWorking(true); setError('')
    try {
      await actions.command(sessionId, { action: 'add-batch', requestId: batchRequest.current.id, items })
      batchRequest.current = undefined; setCandidates(undefined); setPicked([]); setOpen(false); notify(t('zhWordsImportSelected'), true); onImported()
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setWorking(false) }
  }

  return <section className={css.section}>
    <Button size="sm" variant="outline" disabled={busy || working} onClick={() => setOpen(value => !value)}>{t('zhWordsImport')}</Button>
    {open && <div className={css.card}>
      <p className={css.muted}>{t('zhWordsImportHelp')}</p>
      <div className={css.filters}>
        <select className={css.input} aria-label={t('zhWordsImportBook')} value={book?.book.id ?? ''} onChange={event => { setBookId(event.target.value); setLessonId(''); setCandidates(undefined) }}>{available.map(item => <option key={item.book.id} value={item.book.id}>{item.book.title}</option>)}</select>
        <select className={css.input} aria-label={t('wordsImportLesson')} value={lessonId} onChange={event => { setLessonId(event.target.value); setCandidates(undefined) }}><option value="">{t('wordsAllLessons')}</option>{lessons.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
        <Button size="sm" variant="outline" disabled={working || !book} onClick={() => void extract()}>{t('zhWordsExtract')}</Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {candidates && !candidates.length && <p className={css.notice}>{t('zhWordsCandidatesEmpty')}</p>}
      {!!candidates?.length && <>
        <div className={css.stack}>{candidates.map(item => {
          const itemKey = keyOf(item)
          return <label key={itemKey}>
            <input type="checkbox" checked={picked.includes(itemKey)} disabled={working || (!picked.includes(itemKey) && picked.length >= 50)} onChange={event => setPicked(previous => event.target.checked ? [...previous, itemKey] : previous.filter(key => key !== itemKey))} />
            <strong>{item.term}</strong> <small>[{t(CATEGORY_KEYS[item.category])}]</small>{item.pinyin && <small> {item.pinyin}</small>}{item.meaning && <small> · {item.meaning}</small>}{item.alreadySaved && <small> ({t('wordsAlreadySaved')})</small>}
          </label>
        })}</div>
        <Button size="sm" variant="primary" disabled={working || !picked.length} onClick={() => void save()}>{t('zhWordsImportSelected')} · {picked.length}</Button>
      </>}
    </div>}
  </section>
}

function HanziReferenceCard({ entry, defaultOpen, t }: { entry: ChineseWordEntry; defaultOpen: boolean; t: Translate }) {
  const hanChars = [...new Set([...entry.term].filter(char => /[㐀-鿿豈-﫿]/u.test(char)))].slice(0, 6)
  const polyphones = entry.category === 'polyphone' ? parsePolyphoneReadings(entry.pinyin, entry.meaning) : []
  const infos = hanChars.map(char => ({ char, info: lookupHanziInfo(char), lookalike: findLookalikeGroup(char) }))
  const hasAny = polyphones.length > 0 || infos.some(item => item.info || item.lookalike) || entry.category === 'char-write'
  if (!hasAny) return null

  return <details open={defaultOpen}>
    <summary>{t('zhHanziCardToggle')}</summary>
    <div className={css.stack}>
      {polyphones.length > 0 && <div>
        <small className={css.muted}>{t('zhPolyphoneTitle')}</small>
        <div className={css.filters}>
          {polyphones.map((item, idx) => <span key={`${item.pinyin}:${idx}`} className={css.badge}>{item.pinyin}{item.examples ? ` · ${item.examples}` : ''}</span>)}
        </div>
      </div>}
      {infos.map(({ char, info, lookalike }) => <div key={char} className={css.card}>
        <div className={css.between}>
          <strong style={{ display: 'inline-grid', placeItems: 'center', width: 34, height: 34, border: '1px solid currentColor', fontSize: 20 }}>{char}</strong>
          {info ? <small>{t('zhHanziRadical')}：{info.radical} · {t('zhHanziStructure')}：{info.structure} · {t('zhHanziStrokes').replace('{n}', String(info.strokes))}</small>
            : <small className={css.muted}>{t('zhHanziNotIndexed')}</small>}
        </div>
        {info && <small className={css.muted}>{t('zhHanziStrokeOrder')}：{info.strokeOrder}</small>}
        {lookalike && <small>{t('zhLookalikeTitle')}：{lookalike.chars.join(' / ')} — {lookalike.tip}</small>}
      </div>)}
    </div>
  </details>
}
