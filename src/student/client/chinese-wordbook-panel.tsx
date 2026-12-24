/** Workbench Chinese wordbook; review material reaches the tutor only through a real answer. */
import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useProgressiveList } from './use-progressive-list.ts'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ChineseWordCategory, ChineseWordEntry, ChineseWordReviewMode, ChineseWordSource, ExtractedChineseWordCandidate, StudentSessionId, TutoringSelection } from '../types.ts'
import type { LearningStatus } from '../profile/schema.ts'
import { selectChineseDailyReviewBatch } from '../chinese-wordbook/review-state.ts'
import { chineseGradeDefaults } from '../chinese-wordbook/grade-band.ts'
import { findLookalikeGroup, lookupHanziInfo, parsePolyphoneReadings } from '../chinese-wordbook/hanzi-info.ts'
import type { ChineseWordbookActions } from './chinese-wordbook-actions.ts'
import type { Translate } from './locales.ts'
import { useTextSpeaker, type SpeakText } from './english-speech.ts'
import { NOTEBOOK_STATUS_BADGES, notebookBadgeTone, useNotebookPanel } from './use-notebook-panel.ts'
import { NotebookBookLessonFilters, NotebookImporter, NotebookRemoveButton, ProgressiveListFooter } from './notebook-importer.tsx'
import css from './workbench.module.css'

const CATEGORY_KEYS = { 'char-read': 'zhCatCharRead', 'char-write': 'zhCatCharWrite', word: 'zhCatWord', polyphone: 'zhCatPolyphone', sentence: 'zhCatSentence' } as const satisfies Record<ChineseWordCategory, Parameters<Translate>[0]>
const MODE_KEYS = { recognize: 'zhModeRecognize', dictate: 'zhModeDictate', sentence: 'zhModeSentence' } as const satisfies Record<ChineseWordReviewMode, Parameters<Translate>[0]>

type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
  synthesizeSpeech?: SpeakText | undefined; states?: Record<string, LearningStatus> | undefined; learnerGrade?: string | undefined
  active: boolean; actions: ChineseWordbookActions
  startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void
  openExams?(): void; notify(message: string, success: boolean): void; t: Translate
}

/** List, extract, edit and review captured Chinese characters, words, polyphones and sentences. */
export function ChineseWordbookPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, openExams, notify, t, synthesizeSpeech, states = {}, learnerGrade }: Props) {
  const gradeDefaults = chineseGradeDefaults(learnerGrade)
  const speech = useTextSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined)
  useEffect(() => { if (!visible || !active) speech.stop() }, [visible, active, sessionId])
  const [categoryFilter, setCategoryFilter] = useState<'all' | ChineseWordCategory>('all')
  const [reviewMode, setReviewMode] = useState<ChineseWordReviewMode>(gradeDefaults.defaultWordbookReviewMode)
  useEffect(() => { setReviewMode(gradeDefaults.defaultWordbookReviewMode) }, [gradeDefaults.band])
  const [pinyin, setPinyin] = useState(''), [meaning, setMeaning] = useState(''), [note, setNote] = useState('')
  const {
    entries, shown, setRefresh, query, setQuery, bookFilter, setBookFilter, lessonFilter, setLessonFilter,
    selected, setSelected, toggleSelected, canCheck, editing, setEditing, removing, setRemoving, busy, error,
    books, sourceIndexSha, sourceOf, bookOptions, lessonOptions, group, sameGroup, save, remove, practiceSelection,
  } = useNotebookPanel<ChineseWordSource, ChineseWordEntry>({
    subject: 'chinese', useResource, sessionId, visible, active, emptyFallbackKey: 'zhWordsEmpty',
    searchText: entry => `${entry.term} ${entry.pinyin} ${entry.meaning} ${entry.note}`,
    extraFilter: entry => categoryFilter === 'all' || entry.category === categoryFilter,
    listEntries: async () => (await actions.command(sessionId, { action: 'list' })).entries ?? [],
    updateEntry: async (entry, reqId) => (await actions.command(sessionId, { action: 'update', requestId: reqId, id: entry.id, revision: entry.revision, pinyin, meaning, note })).entry,
    removeEntry: async (entry, reqId) => { await actions.command(sessionId, { action: 'remove', requestId: reqId, id: entry.id, revision: entry.revision }) },
    startTutoring, notify, t,
  })
  const daily = selectChineseDailyReviewBatch(entries, states, sourceIndexSha)
  const practiceWords = (recommended = false) => {
    if (recommended ? !daily : !group || !sameGroup || !group.current || !group.source.indexSha256) return
    return practiceSelection(recommended ? { kind: 'chinese-wordbook', ...daily!, mode: reviewMode } : { kind: 'chinese-wordbook', bookId: group!.source.bookId, lessonId: group!.source.lessonId, indexSha256: group!.source.indexSha256!, entryIds: selected, mode: reviewMode })
  }
  const paged = useProgressiveList(shown, [query, categoryFilter, bookFilter, lessonFilter], 30)

  return <div className={css.stack}>
    <div className={css.between}><h2>{t('zhWordsTitle')}</h2><div className={css.filters}><small>{t('zhWordsCount').replace('{n}', String(entries.length))}</small>{openExams && <Button size="sm" variant="outline" onClick={openExams}>{t('zhOpenDictationPaper')}</Button>}<Button size="sm" variant="ghost" disabled={busy} onClick={() => setRefresh(v => v + 1)}>{t('wbRefresh')}</Button></div></div>
    <p className={css.muted}>{t('wordsHint')}</p>
    {gradeDefaults.band !== 'unknown' && <small className={css.muted}>{t('zhGradeBandHint').replace('{stage}', gradeDefaults.writingStageLabel)}</small>}
    <NotebookImporter<ExtractedChineseWordCandidate> books={books} subject="chinese" busy={busy} shell="toggle" hideWhenEmpty closeOnSave keyOf={item => `${item.category}:${item.term}`}
      extract={async (bookId, lessonId) => (await actions.command(sessionId, { action: 'extract', bookId, ...(lessonId ? { lessonId } : {}) })).candidates ?? []}
      save={async (items, requestId) => { await actions.command(sessionId, { action: 'add-batch', requestId, items: items.map(item => ({ term: item.term, category: item.category, ...(item.pinyin ? { pinyin: item.pinyin } : {}), ...(item.meaning ? { meaning: item.meaning } : {}), source: item.source })) }); notify(t('zhWordsImportSelected'), true) }}
      onImported={() => setRefresh(v => v + 1)} labels={{ title: t('zhWordsImport'), help: t('zhWordsImportHelp'), bookLabel: t('zhWordsImportBook'), extract: t('zhWordsExtract'), empty: t('zhWordsCandidatesEmpty'), importSelected: t('zhWordsImportSelected') }} t={t}
      renderCandidate={(item, { checked, disabled, toggle }) => <label><input type="checkbox" checked={checked} disabled={disabled} onChange={e => toggle(e.target.checked)} /><strong>{item.term}</strong> <small>[{t(CATEGORY_KEYS[item.category])}]</small>{item.pinyin && <small> {item.pinyin}</small>}{item.meaning && <small> · {item.meaning}</small>}{item.alreadySaved && <small> ({t('wordsAlreadySaved')})</small>}</label>} />
    <input type="search" className={css.input} aria-label={t('zhWordsSearch')} placeholder={t('zhWordsSearch')} value={query} onChange={e => setQuery(e.target.value)} />
    <div className={css.filters} role="group" aria-label={t('zhCatFilter')}>
      <Button size="sm" variant={categoryFilter === 'all' ? 'primary' : 'ghost'} aria-pressed={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')}>{t('wbAll')}</Button>
      {(Object.keys(CATEGORY_KEYS) as ChineseWordCategory[]).map(cat => <Button key={cat} size="sm" variant={categoryFilter === cat ? 'primary' : 'ghost'} aria-pressed={categoryFilter === cat} onClick={() => setCategoryFilter(cat)}>{t(CATEGORY_KEYS[cat])}</Button>)}
    </div>
    {!!bookOptions.length && <div className={css.filters}><NotebookBookLessonFilters className={css.input} bookOptions={bookOptions} lessonOptions={lessonOptions} bookFilter={bookFilter} lessonFilter={lessonFilter} onBookChange={v => { setBookFilter(v); setLessonFilter('all') }} onLessonChange={setLessonFilter} t={t} /></div>}
    {startTutoring && <div className={css.section}>
      <div className={css.filters} role="group" aria-label={t('zhReviewMode')}>
        {(Object.keys(MODE_KEYS) as ChineseWordReviewMode[]).map(mode => <Button key={mode} size="sm" variant={reviewMode === mode ? 'primary' : 'outline'} aria-pressed={reviewMode === mode} onClick={() => setReviewMode(mode)}>{t(MODE_KEYS[mode])}</Button>)}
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
      const info = sourceOf(entry), status = states[entry.id] ?? 'unknown'
      return <article key={entry.id} className={css.card}>
        <div className={css.between}>
          <label><input type="checkbox" aria-label={entry.term} checked={selected.includes(entry.id)} disabled={busy || !canCheck(entry, info, true)} onChange={e => toggleSelected(entry.id, e.target.checked)} /> <strong>{entry.term}</strong>{entry.pinyin && <small> · {entry.pinyin}</small>}</label>
          <div className={css.filters}>
            <span className={css.badge}>{t(CATEGORY_KEYS[entry.category])}</span>
            <span className={`${css.badge} ${notebookBadgeTone(status)}`}>{t(NOTEBOOK_STATUS_BADGES[status])}</span>
            {([false, true] as const).map(slow => <Button key={String(slow)} size="sm" variant="ghost" aria-pressed={speech.playingKey === entry.id + slow} onClick={() => void speech.speak(entry.id + slow, entry.term, { slow, language: 'zh' })}>{t(speech.playingKey === entry.id + slow ? 'speechStop' : slow ? 'speechSlow' : 'speechRead')}</Button>)}
          </div>
        </div>
        {editing === entry.id ? <div className={css.form}>
          <label>{t('zhPinyin')}<input className={css.input} maxLength={200} value={pinyin} onChange={e => setPinyin(e.target.value)} /></label>
          <label>{t('wordsMeaning')}<textarea className={css.input} maxLength={1000} value={meaning} onChange={e => setMeaning(e.target.value)} /></label>
          <label>{t('zhNote')}<input className={css.input} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
          <div className={css.filters}><Button size="sm" variant="primary" disabled={busy} onClick={() => void save(entry)}>{t('wordsSave')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(undefined)}>{t('wordsCancel')}</Button></div>
        </div> : <>
          <p>{entry.meaning || <span className={css.muted}>{t('wordsMeaningEmpty')}</span>}</p>
          {entry.note && <small className={css.muted}>{entry.note}</small>}
          {entry.category !== 'sentence' && <HanziReferenceCard entry={entry} defaultOpen={gradeDefaults.defaultExpandHanziCard && entry.category === 'char-write'} t={t} />}
          {info.current && info.source.sentence && <small className={css.muted}>{t('wordsSentence')}：{info.source.sentence}</small>}
          <small className={css.muted}>{t('wordsSource')}：{info.label} · {t('wordsCapturedAt')} {new Date(entry.createdAt).toLocaleDateString()}</small>
          {!info.current && <p role="status">{t('wordsStale')}</p>}
          <div className={css.filters}>
            {startTutoring && info.current && info.source.indexSha256 && <Button size="sm" variant="primary" disabled={busy} onClick={() => void practiceSelection({ kind: 'chinese-wordbook', bookId: info.source.bookId, lessonId: info.source.lessonId, indexSha256: info.source.indexSha256!, entryIds: [entry.id], mode: reviewMode })}>{t('practiceOne')}</Button>}
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(entry.id); setPinyin(entry.pinyin); setMeaning(entry.meaning); setNote(entry.note); setRemoving(undefined) }}>{t('wordsEdit')}</Button>
            {openKnowledgeLesson && info.book && <Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, info.source.bookId, info.source.lessonId)}>{t('listeningBackLesson')}</Button>}
            <NotebookRemoveButton confirming={removing === entry.id} busy={busy} onRequest={() => setRemoving(entry.id)} onConfirm={() => void remove(entry)} onCancel={() => setRemoving(undefined)} t={t} />
          </div>
        </>}
      </article>
    })}
    <ProgressiveListFooter paged={paged} t={t} />
  </div>
}

function HanziReferenceCard({ entry, defaultOpen, t }: { entry: ChineseWordEntry; defaultOpen: boolean; t: Translate }) {
  const hanChars = [...new Set([...entry.term].filter(char => /[㐀-鿿豈-﫿]/u.test(char)))].slice(0, 6)
  const polyphones = entry.category === 'polyphone' ? parsePolyphoneReadings(entry.pinyin, entry.meaning) : []
  const infos = hanChars.map(char => ({ char, info: lookupHanziInfo(char), lookalike: findLookalikeGroup(char) }))
  if (!polyphones.length && !infos.some(item => item.info || item.lookalike) && entry.category !== 'char-write') return null
  return <details open={defaultOpen}><summary>{t('zhHanziCardToggle')}</summary><div className={css.stack}>
    {polyphones.length > 0 && <div><small className={css.muted}>{t('zhPolyphoneTitle')}</small><div className={css.filters}>{polyphones.map((item, idx) => <span key={`${item.pinyin}:${idx}`} className={css.badge}>{item.pinyin}{item.examples ? ` · ${item.examples}` : ''}</span>)}</div></div>}
    {infos.map(({ char, info, lookalike }) => <div key={char} className={css.card}>
      <div className={css.between}>
        <strong style={{ display: 'inline-grid', placeItems: 'center', width: 34, height: 34, border: '1px solid currentColor', fontSize: 20 }}>{char}</strong>
        {info ? <small>{t('zhHanziRadical')}：{info.radical} · {t('zhHanziStructure')}：{info.structure} · {t('zhHanziStrokes').replace('{n}', String(info.strokes))}</small> : <small className={css.muted}>{t('zhHanziNotIndexed')}</small>}
      </div>
      {info && <small className={css.muted}>{t('zhHanziStrokeOrder')}：{info.strokeOrder}</small>}
      {lookalike && <small>{t('zhLookalikeTitle')}：{lookalike.chars.join(' / ')} — {lookalike.tip}</small>}
    </div>)}
  </div></details>
}
