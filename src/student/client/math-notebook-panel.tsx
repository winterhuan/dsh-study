/** Workbench math formula and method notebook; review reaches the tutor only through real answers. */
import { useMemo, useState } from 'react'
import { Button, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useProgressiveList } from './use-progressive-list.ts'
import { NOTEBOOK_STATUS_BADGES, notebookBadgeTone, useNotebookPanel } from './use-notebook-panel.ts'
import { NotebookBookLessonFilters, NotebookImporter, NotebookRemoveButton, ProgressiveListFooter } from './notebook-importer.tsx'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ExtractedMathNotebookCandidate, MathNotebookCategory, MathNotebookEntry, MathNotebookReviewMode, MathNotebookSource, StudentSessionId, TutoringSelection } from '../types.ts'
import type { LearningStatus } from '../profile/schema.ts'
import { selectMathDailyReviewBatch } from '../math-notebook/review-state.ts'
import type { MathNotebookActions } from './math-notebook-actions.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

const EMPTY_PATH_IMAGES = { resolve: () => undefined }
const CATEGORY_KEYS = { formula: 'mathCatFormula', unit: 'mathCatUnit', method: 'mathCatMethod', pitfall: 'mathCatPitfall' } as const satisfies Record<MathNotebookCategory, Parameters<Translate>[0]>
const MODE_KEYS = { recall: 'mathModeRecall', flaw: 'mathModeFlaw', apply: 'mathModeApply' } as const satisfies Record<MathNotebookReviewMode, Parameters<Translate>[0]>

type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
  states?: Record<string, LearningStatus> | undefined; active: boolean; actions: MathNotebookActions
  startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void
  notify(message: string, success: boolean): void; t: Translate
}

/** List, extract, edit and review captured math formulas, unit conversions, methods and pitfalls. */
export function MathNotebookPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t, states = {} }: Props) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | MathNotebookCategory>('all')
  const [reviewMode, setReviewMode] = useState<MathNotebookReviewMode>('recall')
  const [expression, setExpression] = useState(''), [example, setExample] = useState(''), [note, setNote] = useState('')
  const {
    entries, shown, setRefresh, query, setQuery, bookFilter, setBookFilter, lessonFilter, setLessonFilter,
    selected, setSelected, toggleSelected, canCheck, editing, setEditing, removing, setRemoving, busy, error,
    books, sourceIndexSha, sourceOf, bookOptions, lessonOptions, chosen, group, sameGroup, save, remove, practiceSelection,
  } = useNotebookPanel<MathNotebookSource, MathNotebookEntry>({
    subject: 'math', useResource, sessionId, visible, active, emptyFallbackKey: 'mathNoteEmpty',
    searchText: entry => `${entry.title} ${entry.expression} ${entry.example} ${entry.note}`,
    extraFilter: entry => categoryFilter === 'all' || entry.category === categoryFilter,
    listEntries: async () => (await actions.command(sessionId, { action: 'list' })).entries ?? [],
    updateEntry: async (entry, reqId) => (await actions.command(sessionId, { action: 'update', requestId: reqId, id: entry.id, revision: entry.revision, expression, example, note })).entry,
    removeEntry: async (entry, reqId) => { await actions.command(sessionId, { action: 'remove', requestId: reqId, id: entry.id, revision: entry.revision }) },
    startTutoring, notify, t,
  })
  const daily = selectMathDailyReviewBatch(entries, states, sourceIndexSha)
  const mdLabels = useMemo(() => ({ code: { copyLabel: t('tbCopy'), copiedLabel: t('tbCopied') }, footnotes: t('tbFootnotes') }), [t])
  const paged = useProgressiveList(shown, [query, categoryFilter, bookFilter, lessonFilter], 30)
  const practiceEntries = (recommended = false) => {
    if (recommended ? !daily : !group || !sameGroup || !group.current || !group.source.indexSha256) return
    const selection: TutoringSelection = recommended
      ? { kind: 'math-notebook', bookId: daily!.bookId, lessonId: daily!.lessonId, indexSha256: daily!.indexSha256, entryIds: daily!.entryIds, mode: reviewMode }
      : { kind: 'math-notebook', bookId: group!.source.bookId, lessonId: group!.source.lessonId, indexSha256: group!.source.indexSha256!, entryIds: chosen.map(e => e.id), mode: reviewMode }
    return practiceSelection(selection, !recommended)
  }

  return <section className={css.stack} aria-label={t('mathNoteTitle')}>
    <div className={css.between}><h2>{t('mathNoteTitle')} · {entries.length}</h2><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRefresh(v => v + 1)}>{t('wbRefresh')}</Button></div>
    <p className={css.muted}>{t('wordsHint')}</p>
    {error && <p className={css.notice} role="alert">{error}</p>}
    <div className={css.filters} role="group" aria-label={t('mathReviewMode')}>
      {(Object.keys(MODE_KEYS) as MathNotebookReviewMode[]).map(mode => <Button key={mode} size="sm" variant={reviewMode === mode ? 'primary' : 'outline'} aria-pressed={reviewMode === mode} onClick={() => setReviewMode(mode)}>{t(MODE_KEYS[mode])}</Button>)}
    </div>
    {daily && startTutoring && <article className={css.card}>
      <div className={css.between}><strong>{t('wordsDaily')} · {daily.entryIds.length}</strong><Button size="sm" variant="primary" disabled={busy} onClick={() => void practiceEntries(true)}>{t('wordsDailyStart')}</Button></div>
      <small>{t('wordsDailyHelp')}</small>
    </article>}
    <NotebookImporter<ExtractedMathNotebookCandidate> books={books} subject="math" busy={busy} shell="details" hideWhenEmpty closeOnSave countStyle="parens" keyOf={item => `${item.category}:${item.title}`}
      extract={async (bookId, lessonId) => (await actions.command(sessionId, { action: 'extract', bookId, ...(lessonId ? { lessonId } : {}) })).candidates ?? []}
      save={async (items, requestId) => { await actions.command(sessionId, { action: 'add-batch', requestId, items: items.map(item => ({ title: item.title, category: item.category, expression: item.expression, example: item.example, source: item.source })) }); notify(t('wordsSave'), true) }}
      onImported={() => setRefresh(v => v + 1)} labels={{ title: t('mathNoteImport'), help: t('mathNoteImportHelp'), bookLabel: t('mathNoteImportBook'), extract: t('mathNoteExtract'), empty: t('mathNoteCandidatesEmpty'), importSelected: t('mathNoteImportSelected'), errorFallback: t('mathNoteCandidatesEmpty') }} t={t}
      renderCandidate={(item, { checked, disabled, toggle }) => <label className={css.filters}><input type="checkbox" checked={checked} disabled={disabled} onChange={e => toggle(e.target.checked)} /><span><strong>{item.title}</strong> · {t(CATEGORY_KEYS[item.category])}{item.expression ? ` · ${item.expression.slice(0, 60)}` : ''}{item.alreadySaved ? ` (${t('wordsAlreadySaved')})` : ''}</span></label>} />
    <input className={css.input} aria-label={t('mathNoteSearch')} placeholder={t('mathNoteSearch')} value={query} onChange={e => setQuery(e.target.value)} />
    <div className={css.filters} role="group" aria-label={t('zhCatFilter')}>
      <Button size="sm" variant={categoryFilter === 'all' ? 'primary' : 'ghost'} aria-pressed={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')}>{t('wbAll')}</Button>
      {(Object.keys(CATEGORY_KEYS) as MathNotebookCategory[]).map(category => <Button key={category} size="sm" variant={categoryFilter === category ? 'primary' : 'ghost'} aria-pressed={categoryFilter === category} onClick={() => setCategoryFilter(category)}>{t(CATEGORY_KEYS[category])}</Button>)}
    </div>
    {bookOptions.length > 0 && <div className={css.filters}><NotebookBookLessonFilters className={css.input} bookOptions={bookOptions} lessonOptions={lessonOptions} bookFilter={bookFilter} lessonFilter={lessonFilter} onBookChange={v => { setBookFilter(v); setLessonFilter('all') }} onLessonChange={setLessonFilter} t={t} /></div>}
    {startTutoring && <div className={css.card}>
      <div className={css.between}><strong>{t('wordsPractice')} ({selected.length} / 10)</strong>{selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => setSelected([])}>{t('wordsClearSelection')}</Button>}</div>
      <small>{t('mathNotePracticeHelp')}</small>
      {selected.length > 0 && !sameGroup && <p role="alert">{t('mathNoteMixed')}</p>}
      <Button variant="primary" size="sm" disabled={busy || !selected.length || !sameGroup || !group?.current || !group.source.indexSha256} onClick={() => void practiceEntries(false)}>{t('wordsPractice')}</Button>
    </div>}
    {paged.visible.map(entry => {
      const info = sourceOf(entry), status = states[entry.id] ?? 'unknown'
      return <article className={css.card} key={entry.id}>
        <div className={css.between}>
          <label className={css.filters}><input type="checkbox" checked={selected.includes(entry.id)} disabled={busy || !canCheck(entry, info)} onChange={e => toggleSelected(entry.id, e.target.checked)} /><strong>{entry.title}</strong></label>
          <div className={css.filters}><span className={css.badge}>{t(CATEGORY_KEYS[entry.category])}</span><span className={`${css.badge} ${notebookBadgeTone(status)}`}>{t(NOTEBOOK_STATUS_BADGES[status])}</span></div>
        </div>
        {entry.expression ? <MarkdownText text={entry.expression} omitHtml labels={mdLabels} pathImages={EMPTY_PATH_IMAGES} /> : <p className={css.muted}>{t('wordsMeaningEmpty')}</p>}
        {entry.example && <small>{t('mathExampleLabel')}: {entry.example}</small>}
        {entry.note && <small>{entry.note}</small>}
        <div className={css.between}>
          <small>{t('wordsSource')}: {info.label}{!info.current ? ` · ${t('wordsStale')}` : ''}</small>
          {openKnowledgeLesson && info.current && <Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, info.source.bookId, info.source.lessonId)}>{t('wbLibrary')}</Button>}
        </div>
        {editing === entry.id ? <div className={css.form}>
          <label>{t('mathExpressionLabel')}<textarea rows={3} maxLength={1000} value={expression} onChange={e => setExpression(e.target.value)} /></label>
          <label>{t('mathExampleLabel')}<textarea rows={2} maxLength={1000} value={example} onChange={e => setExample(e.target.value)} /></label>
          <label>{t('zhNote')}<textarea rows={2} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
          <div className={css.filters}><Button size="sm" variant="primary" disabled={busy} onClick={() => void save(entry)}>{t('wordsSave')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(undefined)}>{t('wordsCancel')}</Button></div>
        </div> : removing === entry.id ? <div className={css.filters}>
          <NotebookRemoveButton confirming busy={busy} onRequest={() => {}} onConfirm={() => void remove(entry)} onCancel={() => setRemoving(undefined)} t={t} />
        </div> : <div className={css.filters}>
          {startTutoring && info.current && info.source.indexSha256 && <Button size="sm" variant="primary" disabled={busy} onClick={() => void practiceSelection({ kind: 'math-notebook', bookId: info.source.bookId, lessonId: info.source.lessonId, indexSha256: info.source.indexSha256!, entryIds: [entry.id], mode: reviewMode })}>{t('practiceOne')}</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(entry.id); setExpression(entry.expression); setExample(entry.example); setNote(entry.note) }}>{t('wordsEdit')}</Button>
          <NotebookRemoveButton confirming={false} busy={busy} onRequest={() => setRemoving(entry.id)} onConfirm={() => {}} onCancel={() => {}} t={t} />
        </div>}
      </article>
    })}
    <ProgressiveListFooter paged={paged} t={t} />
    {!shown.length && <p className={css.notice}>{t('mathNoteEmpty')}</p>}
  </section>
}
