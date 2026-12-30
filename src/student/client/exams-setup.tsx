/** Parent-selected textbook scope and editable question drafts. */
import { conceptOptions, entryConcepts, sameConcept } from '../exams/dictation-sources.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ChineseDictationPaperRequest, ChineseSheetStyle, ChineseWordEntry, EnglishDictationMode, EnglishDictationPaperRequest, EnglishSheetStyle, ExamGenerationRequest, ExamQuestion, ExamVersion, KnowledgeBook, Mistake, RecitationSegment, StudentSessionId, VocabularyEntry } from '../types.ts'
import { chineseGradeDefaults } from '../chinese-wordbook/grade-band.ts'
import { englishGradeDefaults } from '../vocabulary/grade-band.ts'
import { buildDeterministicMentalMathDraft, MENTAL_MATH_TEMPLATES, type MentalMathTemplate } from '../exams/mental-math.ts'
import { MATH_DIAGRAM_PRESETS, mathDiagramSchema, type MathDiagram } from '../exams/math-diagram.ts'
import { verifyMathDraftQuestions } from '../exams/math-check.ts'
import { MathDiagramSvg } from './math-diagram-svg.tsx'
import type { ExamTranslate } from './exams-copy.ts'
import type { AudioActions } from './knowledge/audio.tsx'
import type { AudioTranscript } from '../knowledge/transcript.ts'
import css from './exams.module.css'

/** Localized label keys for each exam question kind. */
export const examKindKeys = { 'single-choice': 'singleChoice', 'true-false': 'trueFalse', fill: 'fill', calculation: 'calculation', 'mental-math': 'mentalMath', 'written-calculation': 'writtenCalculation', 'word-problem': 'wordProblem', dictation: 'dictation', recitation: 'recitation', 'short-answer': 'shortAnswer' } as const
const MENTAL_TEMPLATE_KEYS: Record<MentalMathTemplate, Parameters<ExamTranslate>[0]> = { 'add-sub-20': 'tplAddSub20', 'mul-div-table': 'tplMulDivTable', 'multi-digit-add-sub': 'tplMultiAddSub', 'multi-digit-mul-div': 'tplMultiMulDiv', 'division-remainder': 'tplDivRem', 'decimal-fraction': 'tplDecFrac', 'unit-conversion': 'tplUnitConv', 'column-add-sub': 'tplColAddSub', 'column-mul-div': 'tplColMulDiv', 'fill-box': 'tplFillBox', 'compare-ops': 'tplCompareOps', 'mixed-ops': 'tplMixedOps' }
const DIAGRAM_KIND_KEYS: Record<MathDiagram['kind'], Parameters<ExamTranslate>[0]> = { clock: 'diagramClock', 'number-line': 'diagramNumberLine', 'grid-shape': 'diagramGridShape', 'labeled-shape': 'diagramLabeledShape', 'bar-model': 'diagramBarModel', 'bar-chart': 'diagramBarChart' }

/** Answer normalization rule descriptors shared between draft editing and parent review summaries. */
export const ANSWER_RULE_DEFS = [
  { key: 'caseSensitive', label: 'ruleIgnoreCase', inverted: true, mathOnly: false },
  { key: 'ignoreSpaces', label: 'ruleIgnoreSpaces', inverted: false, mathOnly: false },
  { key: 'ignorePunctuation', label: 'ruleIgnorePunctuation', inverted: false, mathOnly: false },
  { key: 'ignoreHyphen', label: 'ruleIgnoreHyphen', inverted: false, mathOnly: false },
  { key: 'contractionInsensitive', label: 'ruleIgnoreContractions', inverted: false, mathOnly: false },
  { key: 'normalizeMathOperators', label: 'ruleMathOperators', inverted: false, mathOnly: true },
  { key: 'normalizeTrailingZeros', label: 'ruleTrailingZeros', inverted: false, mathOnly: true },
  { key: 'normalizeRemainder', label: 'ruleRemainder', inverted: false, mathOnly: true },
  { key: 'equivalentFractionDecimal', label: 'ruleFractionDecimal', inverted: false, mathOnly: true },
  { key: 'normalizeUnitAlias', label: 'ruleUnitAlias', inverted: false, mathOnly: true },
] as const

function ItemPickerFieldset<T, K extends string | number>({ legend, empty, items, picked, max, layout, keyOf, renderLabel, onChange, t }: {
  legend: string; empty: string; items: readonly T[]; picked: readonly K[]; max: number; layout: 'choice' | 'stack'
  keyOf: (item: T, idx: number) => K; renderLabel: (item: T, idx: number) => ReactNode; onChange: (updater: (prev: K[]) => K[]) => void; t: ExamTranslate
}) {
  return <fieldset>
    <legend>{legend} · {t('sheetSelectedCount').replace('{n}', String(picked.length))}</legend>
    {!items.length ? <p className={css.note}>{empty}</p> : <div className={layout === 'choice' ? css.choice : css.stack}>
      {items.map((item, idx) => {
        const key = keyOf(item, idx), checked = picked.includes(key)
        return <label key={String(key)}>
          <input type="checkbox" checked={checked} disabled={!checked && picked.length >= max} onChange={e => onChange(prev => e.target.checked ? (typeof key === 'number' ? ([...prev, key] as K[]).sort((a, b) => Number(a) - Number(b)) : [...prev, key]) : prev.filter(id => id !== key))} />
          {renderLabel(item, idx)}
        </label>
      })}
    </div>}
  </fieldset>
}

/** Build a complete request from the confirmed index shown to the parent. */
export function ExamSetup({ books, busy, generate, createMentalMathDraft, createChineseSheet, listChineseWordbook, listChinesePassages, listChineseMistakes, createEnglishSheet, listEnglishWordbook, listEnglishMistakes, learnerGrade, onManageBooks, retryGeneration = false, t }: { books: KnowledgeBook[]; busy: boolean; generate(request: ExamGenerationRequest): void; createMentalMathDraft?(version: ExamVersion): void; createChineseSheet?(request: ChineseDictationPaperRequest): void; listChineseWordbook?(bookId: string): Promise<ChineseWordEntry[]>; listChinesePassages?(bookId: string, lessonId: string): Promise<RecitationSegment[]>; listChineseMistakes?(): Promise<Mistake[]>; createEnglishSheet?(request: EnglishDictationPaperRequest): void; listEnglishWordbook?(bookId: string): Promise<VocabularyEntry[]>; listEnglishMistakes?(): Promise<Mistake[]>; learnerGrade?: string | undefined; onManageBooks?: () => void; retryGeneration?: boolean; t: ExamTranslate }) {
  const gradeDefaults = chineseGradeDefaults(learnerGrade), enGradeDefaults = englishGradeDefaults(learnerGrade)
  const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState(''), [conceptIds, setConceptIds] = useState<string[] | undefined>(undefined)
  const [title, setTitle] = useState(''), [kind, setKind] = useState<'quiz' | 'exam'>('quiz'), [mode, setMode] = useState<'online' | 'paper'>('online')
  const [count, setCount] = useState(5), [points, setPoints] = useState(50), [minutes, setMinutes] = useState(0), [hints, setHints] = useState(true)
  const [kinds, setKinds] = useState<ExamQuestion['kind'][]>(['single-choice', 'fill'])
  const [mentalTemplate, setMentalTemplate] = useState<MentalMathTemplate>('add-sub-20'), [mentalCount, setMentalCount] = useState(18)
  const [setupMode, setSetupMode] = useState<'standard' | 'chinese-sheet' | 'english-sheet'>('standard')
  const [sheetSource, setSheetSource] = useState<'wordbook' | 'lesson' | 'mistakes'>('wordbook'), [sheetStyle, setSheetStyle] = useState<ChineseSheetStyle>(gradeDefaults.defaultDictationStyle)
  const [sheetMode, setSheetMode] = useState<'paper' | 'online'>('paper'), [sheetAudio, setSheetAudio] = useState(true), [sheetMask, setSheetMask] = useState<'clue' | 'blind'>('clue'), [sheetPoints, setSheetPoints] = useState(10)
  const [wordEntries, setWordEntries] = useState<ChineseWordEntry[]>([]), [pickedWordIds, setPickedWordIds] = useState<string[]>([])
  const [lessonSegments, setLessonSegments] = useState<RecitationSegment[]>([]), [pickedSegments, setPickedSegments] = useState<number[]>([])
  const [mistakeEntries, setMistakeEntries] = useState<Mistake[]>([]), [pickedMistakeIds, setPickedMistakeIds] = useState<string[]>([])
  const [enSheetSource, setEnSheetSource] = useState<'wordbook' | 'mistakes'>('wordbook'), [enSheetFormat, setEnSheetFormat] = useState<EnglishDictationMode>('listen-spell')
  const [enSheetStyle, setEnSheetStyle] = useState<EnglishSheetStyle>(enGradeDefaults.defaultDictationStyle), [enSheetMeaning, setEnSheetMeaning] = useState(true)
  const [enWordEntries, setEnWordEntries] = useState<VocabularyEntry[]>([]), [pickedEnWordIds, setPickedEnWordIds] = useState<string[]>([])
  const [enMistakeEntries, setEnMistakeEntries] = useState<Mistake[]>([]), [pickedEnMistakeIds, setPickedEnMistakeIds] = useState<string[]>([])
  const identity = useRef<{ paperId: string; requestId: string; key: string; lastRequest?: ExamGenerationRequest }>({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' })
  const sheetIdentity = useRef<{ paperId: string; requestId: string; key: string }>({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' })
  const available = books.filter(b => b.book.enabled !== false && b.indexState === 'current' && b.index)
  const book = available.find(item => item.book.id === bookId) ?? available[0]
  const lessons = book?.index?.lessons.filter(l => !l.supplemental && l.pageIds.every(id => book.pages.some(p => p.id === id && p.status === 'confirmed' && p.hasContent))) ?? []
  const lesson = lessons.find(item => item.id === lessonId) ?? lessons[0]
  const concepts = book?.index?.concepts.filter(c => c.sources.some(s => s.lessonId === lesson?.id)) ?? []
  const selected = (conceptIds ?? concepts.map(c => c.id)).filter(id => concepts.some(c => c.id === id))
  const visibleKinds: ExamQuestion['kind'][] = book?.book.subject === 'math' ? ['single-choice', 'true-false', 'fill', 'calculation', 'mental-math', 'written-calculation', 'word-problem'] : book?.book.subject === 'chinese' || book?.book.subject === 'english' ? ['single-choice', 'true-false', 'fill', 'short-answer'] : ['single-choice', 'true-false', 'fill', 'calculation']
  const isChineseBook = book?.book.subject === 'chinese' && !!createChineseSheet
  const isEnglishBook = book?.book.subject === 'english' && !!createEnglishSheet

  useEffect(() => { setSheetStyle(gradeDefaults.defaultDictationStyle) }, [gradeDefaults.band])
  useEffect(() => { setEnSheetStyle(enGradeDefaults.defaultDictationStyle) }, [enGradeDefaults.band])

  useEffect(() => {
    if ((setupMode === 'chinese-sheet' && !isChineseBook) || (setupMode === 'english-sheet' && !isEnglishBook)) { setSetupMode('standard'); return }
    if (!book) return
    let alive = true
    function loadInto<T, K>(loader: Promise<T[]>, setItems: (v: T[]) => void, setPicked: (v: K[]) => void, transform: (rows: T[]) => T[], pick: (items: T[]) => K[]) {
      void loader.then(rows => { if (!alive) return; const items = transform(rows); setItems(items); setPicked(pick(items)) })
        .catch(() => { if (alive) { setItems([]); setPicked([]) } })
    }
    if (setupMode === 'chinese-sheet') {
      if (sheetSource === 'wordbook' && listChineseWordbook) loadInto(listChineseWordbook(book.book.id), setWordEntries, setPickedWordIds, rows => rows.filter(e => entryConcepts(book, 'chinese', e, lesson?.id ?? '').length > 0), items => items.slice(0, 12).map(i => i.id))
      else if (sheetSource === 'lesson' && lesson && listChinesePassages) loadInto(listChinesePassages(book.book.id, lesson.id), setLessonSegments, setPickedSegments, rows => rows, items => items.slice(0, 4).map((_, idx) => idx))
      else if (sheetSource === 'mistakes' && listChineseMistakes) loadInto(listChineseMistakes(), setMistakeEntries, setPickedMistakeIds, rows => rows, items => items.slice(0, 12).map(i => i.id))
    } else if (setupMode === 'english-sheet') {
      if (enSheetSource === 'wordbook' && listEnglishWordbook) loadInto(listEnglishWordbook(book.book.id), setEnWordEntries, setPickedEnWordIds, rows => rows.filter(e => entryConcepts(book, 'english', e, lesson?.id ?? '').length > 0), items => items.slice(0, 12).map(i => i.id))
      else if (enSheetSource === 'mistakes' && listEnglishMistakes) loadInto(listEnglishMistakes(), setEnMistakeEntries, setPickedEnMistakeIds, rows => rows, items => items.slice(0, 12).map(i => i.id))
    }
    return () => { alive = false }
  }, [isChineseBook, isEnglishBook, setupMode, sheetSource, enSheetSource, book?.book.id, lesson?.id])

  if (!book) return <div className={css.summary}><p className={css.note}>{t('noBook')}</p>{onManageBooks && <div className={css.actions}><Button size="sm" variant="primary" onClick={onManageBooks}>{t('openManageBooks')}</Button></div>}</div>

  const bookLessonFields = <>
    <label>{t('book')}<select value={book.book.id} onChange={e => { setBookId(e.target.value); setLessonId(''); setConceptIds(undefined) }}>{available.map(item => <option key={item.book.id} value={item.book.id}>{item.book.title} · {t(item.book.subject)}</option>)}</select></label>
    <label>{t('lesson')}<select value={lesson?.id ?? ''} onChange={e => { setLessonId(e.target.value); setConceptIds(undefined) }}>{lessons.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
  </>
  const renderMistakeLabel = (item: Mistake) => <> <strong>{item.reference}</strong> <small>（{t('sheetMistakePrev').replace('{a}', item.answer || t('sheetMistakeBlank'))}）</small></>
  function submitSheet<T extends object>(fields: T, dispatch: (req: T & { paperId: string; requestId: string }) => void) {
    const key = JSON.stringify(fields)
    if (sheetIdentity.current.key && sheetIdentity.current.key !== key) sheetIdentity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key }
    sheetIdentity.current.key = key
    dispatch({ ...fields, paperId: sheetIdentity.current.paperId, requestId: sheetIdentity.current.requestId })
  }
  function renderSheetForm(cfg: { modeLabel: string; placeholder: string; radioName: string; canSubmit: boolean; submitLabel: string; onSubmit: () => void; controls: ReactNode; picker: ReactNode }) {
    return <form className={css.setup} onSubmit={e => { e.preventDefault(); cfg.onSubmit() }}>
      <section className={css.stack}>
        <div className={css.choice}><Button type="button" size="sm" variant="outline" onClick={() => setSetupMode('standard')}>{t('setupModeStandard')}</Button><Button type="button" size="sm" variant="primary" aria-pressed="true">{cfg.modeLabel}</Button></div>
        <label>{t('titleLabel')}<input maxLength={200} value={title} placeholder={cfg.placeholder} onChange={e => setTitle(e.target.value)} /></label>
        {bookLessonFields}
        {cfg.controls}
        <div className={css.fields}>
          <label>{t('sheetPointsPerItem')}<input type="number" min={1} max={100} value={sheetPoints} onChange={e => setSheetPoints(Number(e.target.value))} /></label>
          <fieldset><legend>{t('firstMode')}</legend><div className={css.choice}>{(['paper', 'online'] as const).map(v => <label key={v}><input type="radio" name={cfg.radioName} checked={sheetMode === v} onChange={() => setSheetMode(v)} />{t(v)}</label>)}</div></fieldset>
        </div>
        <label className={css.choice}><input type="checkbox" checked={sheetAudio} onChange={e => setSheetAudio(e.target.checked)} />{t('sheetIncludeAudio')}</label>
        {cfg.picker}
      </section>
      <aside className={css.summary}><p>{t('intro')}</p><p className={css.note}>{t('studentPrint')}</p><Button type="submit" disabled={!cfg.canSubmit}>{cfg.submitLabel}</Button></aside>
    </form>
  }

  if (isChineseBook && setupMode === 'chinese-sheet') {
    const selectedCount = sheetSource === 'wordbook' ? pickedWordIds.length : sheetSource === 'mistakes' ? pickedMistakeIds.length : pickedSegments.length
    const canSubmit = !busy && !!lesson && !!book.index && selectedCount > 0 && concepts.length > 0
    return renderSheetForm({
      modeLabel: t('setupModeChineseSheet'), placeholder: `${lesson?.title ?? ''} · ${t(sheetSource === 'lesson' ? 'recitation' : 'dictation')}`,
      radioName: 'zh-sheet-mode', canSubmit, submitLabel: t(busy ? 'sheetCreating' : 'sheetCreate'),
      onSubmit() {
        if (!canSubmit || !lesson || !book.index) return
        submitSheet({
          title: title.trim() || `${lesson.title} · ${t(sheetSource === 'lesson' ? 'recitation' : 'dictation')}`,
          bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256, source: sheetSource,
          style: sheetSource === 'lesson' && sheetStyle === 'pinyin-tianzi' ? 'recitation-lines' as const : sheetStyle,
          firstMode: sheetMode, includeAudioPrompt: sheetAudio, maskMode: sheetMask, pointsPerQuestion: sheetPoints,
          ...(sheetSource === 'wordbook' ? { entryIds: pickedWordIds } : sheetSource === 'mistakes' ? { mistakeIds: pickedMistakeIds } : { segmentIndexes: pickedSegments }),
        }, createChineseSheet!)
      },
      controls: <>
        <div className={css.choice}>
          <label><input type="radio" name="zh-sheet-source" checked={sheetSource === 'wordbook'} onChange={() => { setSheetSource('wordbook'); setSheetStyle(gradeDefaults.defaultDictationStyle) }} />{t('sheetSourceWordbook')}</label>
          <label><input type="radio" name="zh-sheet-source" checked={sheetSource === 'lesson'} onChange={() => { setSheetSource('lesson'); setSheetStyle('recitation-lines') }} />{t('sheetSourceLesson')}</label>
          {listChineseMistakes && <label><input type="radio" name="zh-sheet-source" checked={sheetSource === 'mistakes'} onChange={() => { setSheetSource('mistakes'); setSheetStyle('tianzi') }} />{t('sheetSourceMistakes')}</label>}
        </div>
        <label>{t('sheetStyle')}<select value={sheetStyle} onChange={e => setSheetStyle(e.target.value as ChineseSheetStyle)}>
          {sheetSource !== 'lesson' && <option value="pinyin-tianzi">{t('sheetStylePinyinTianzi')}</option>}
          <option value="tianzi">{t('sheetStyleTianzi')}</option><option value="recitation-lines">{t('sheetStyleRecitationLines')}</option>
        </select></label>
        {sheetSource === 'lesson' && <div className={css.choice}><span>{t('sheetMaskMode')}:</span>{(['clue', 'blind'] as const).map(v => <label key={v}><input type="radio" name="zh-sheet-mask" checked={sheetMask === v} onChange={() => setSheetMask(v)} />{t(v === 'clue' ? 'sheetMaskClue' : 'sheetMaskBlind')}</label>)}</div>}
      </>,
      picker: sheetSource === 'wordbook'
        ? <ItemPickerFieldset legend={t('sheetSourceWordbook')} empty={t('sheetWordbookEmpty')} items={wordEntries} picked={pickedWordIds} max={24} layout="choice" keyOf={e => e.id} renderLabel={e => <>{e.term}{e.pinyin ? `（${e.pinyin}）` : ''}</>} onChange={setPickedWordIds} t={t} />
        : sheetSource === 'mistakes'
          ? <ItemPickerFieldset legend={t('sheetSourceMistakes')} empty={t('sheetMistakesEmpty')} items={mistakeEntries} picked={pickedMistakeIds} max={24} layout="stack" keyOf={i => i.id} renderLabel={renderMistakeLabel} onChange={setPickedMistakeIds} t={t} />
          : <ItemPickerFieldset legend={t('sheetSourceLesson')} empty={t('sheetLessonEmpty')} items={lessonSegments} picked={pickedSegments} max={12} layout="stack" keyOf={(_, idx) => idx} renderLabel={(seg, idx) => <> {idx + 1}. {seg.text}</>} onChange={setPickedSegments} t={t} />,
    })
  }
  if (isEnglishBook && setupMode === 'english-sheet') {
    const selectedCount = enSheetSource === 'wordbook' ? pickedEnWordIds.length : pickedEnMistakeIds.length
    const canSubmit = !busy && !!lesson && !!book.index && selectedCount > 0 && concepts.length > 0
    return renderSheetForm({
      modeLabel: t('setupModeEnglishSheet'), placeholder: `${lesson?.title ?? ''} · ${t('setupModeEnglishSheet')}`,
      radioName: 'en-sheet-mode', canSubmit, submitLabel: t(busy ? 'enSheetCreating' : 'enSheetCreate'),
      onSubmit() {
        if (!canSubmit || !lesson || !book.index) return
        submitSheet({
          title: title.trim() || `${lesson.title} · ${t('setupModeEnglishSheet')}`,
          bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256,
          source: enSheetSource, mode: enSheetFormat, style: enSheetStyle, firstMode: sheetMode,
          includeAudioPrompt: sheetAudio, includeMeaningPrompt: enSheetMeaning, pointsPerQuestion: sheetPoints,
          ...(enSheetSource === 'wordbook' ? { entryIds: pickedEnWordIds } : { mistakeIds: pickedEnMistakeIds }),
        }, createEnglishSheet!)
      },
      controls: <>
        <div className={css.choice}>
          <label><input type="radio" name="en-sheet-source" checked={enSheetSource === 'wordbook'} onChange={() => setEnSheetSource('wordbook')} />{t('enSheetSourceWordbook')}</label>
          {listEnglishMistakes && <label><input type="radio" name="en-sheet-source" checked={enSheetSource === 'mistakes'} onChange={() => setEnSheetSource('mistakes')} />{t('enSheetSourceMistakes')}</label>}
        </div>
        <label>{t('enSheetModeLabel')}<select value={enSheetFormat} onChange={e => setEnSheetFormat(e.target.value as EnglishDictationMode)}><option value="listen-spell">{t('enSheetModeListen')}</option><option value="meaning-spell">{t('enSheetModeMeaning')}</option><option value="context-cloze">{t('enSheetModeCloze')}</option></select></label>
        <label>{t('sheetStyle')}<select value={enSheetStyle} onChange={e => setEnSheetStyle(e.target.value as EnglishSheetStyle)}><option value="four-line">{t('enSheetStyleFourLine')}</option><option value="lined">{t('enSheetStyleLined')}</option></select></label>
      </>,
      picker: <>
        {enSheetFormat === 'listen-spell' && <label className={css.choice}><input type="checkbox" checked={enSheetMeaning} onChange={e => setEnSheetMeaning(e.target.checked)} />{t('enSheetIncludeMeaning')}</label>}
        {enSheetSource === 'wordbook'
          ? <ItemPickerFieldset legend={t('enSheetSourceWordbook')} empty={t('enSheetWordbookEmpty')} items={enWordEntries} picked={pickedEnWordIds} max={24} layout="choice" keyOf={e => e.id} renderLabel={e => <>{e.term}{e.meaning ? `（${e.meaning}）` : ''}</>} onChange={setPickedEnWordIds} t={t} />
          : <ItemPickerFieldset legend={t('enSheetSourceMistakes')} empty={t('enSheetMistakesEmpty')} items={enMistakeEntries} picked={pickedEnMistakeIds} max={24} layout="stack" keyOf={i => i.id} renderLabel={renderMistakeLabel} onChange={setPickedEnMistakeIds} t={t} />}
      </>,
    })
  }

  function buildMentalDraft() {
    if (!book?.index || !lesson || !createMentalMathDraft) return
    const firstConcept = concepts.find(item => selected.includes(item.id)) ?? concepts[0]
    if (!firstConcept) return
    const source = firstConcept.sources.find(item => item.lessonId === lesson.id) ?? firstConcept.sources[0]
    const page = book.pages.find(item => item.id === source?.pageId)
    createMentalMathDraft(buildDeterministicMentalMathDraft({
      paperId: crypto.randomUUID(), title: title.trim() || `${lesson.title} · ${t(MENTAL_TEMPLATE_KEYS[mentalTemplate])}`, bookId: book.book.id, scopeTitle: lesson.title, firstMode: mode,
      rules: { kind, feedback: kind === 'quiz' ? 'per-question' : 'after-submit', timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints },
      template: mentalTemplate, count: Math.max(6, Math.min(36, mentalCount)), totalPoints: points, seed: Math.max(1, Date.now() % 2_000_000_000),
    }, {
      bookId: book.book.id, indexSha256: book.index.review.candidateSha256, lessonId: lesson.id, conceptId: firstConcept.id, conceptTitle: firstConcept.name,
      ...(source?.pageId ? { pageId: source.pageId } : {}), ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
    }))
  }
  const sheetToggle = isChineseBook ? { mode: 'chinese-sheet' as const, label: 'setupModeChineseSheet' as const } : isEnglishBook ? { mode: 'english-sheet' as const, label: 'setupModeEnglishSheet' as const } : undefined
  return <form className={css.setup} onSubmit={event => {
    event.preventDefault()
    if (!lesson || !book.index) return
    const activeKinds: ExamQuestion['kind'][] = kinds.filter(item => visibleKinds.includes(item))
    const fields = { title: title.trim() || `${lesson.title} · ${t(kind)}`, subject: book.book.subject, bookId: book.book.id, firstMode: mode, scopeTitle: lesson.title, indexSha256: book.index.review.candidateSha256,
      lessonIds: [lesson.id], conceptIds: selected, rules: { kind, feedback: kind === 'quiz' ? 'per-question' as const : 'after-submit' as const, timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints }, questionKinds: activeKinds.length ? activeKinds : ['single-choice'] as ExamQuestion['kind'][], questionCount: count, totalPoints: points }
    const key = JSON.stringify(fields)
    if (identity.current.key && identity.current.key !== key) identity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key }
    identity.current.key = key
    const request = { ...fields, paperId: identity.current.paperId, requestId: identity.current.requestId }
    identity.current.lastRequest = request; generate(request)
  }}>
    <section className={css.stack}>
      {sheetToggle && <div className={css.choice}><Button type="button" size="sm" variant="primary" aria-pressed="true" onClick={() => setSetupMode('standard')}>{t('setupModeStandard')}</Button><Button type="button" size="sm" variant="outline" onClick={() => setSetupMode(sheetToggle.mode)}>{t(sheetToggle.label)}</Button></div>}
      <label>{t('titleLabel')}<input maxLength={200} value={title} placeholder={lesson?.title} onChange={e => setTitle(e.target.value)} /></label>
      <div className={css.choice}>{(['quiz', 'exam'] as const).map(v => <label key={v}><input type="radio" name="exam-kind" checked={kind === v} onChange={() => setKind(v)} />{t(v)}</label>)}</div><p className={css.note}>{t(kind === 'quiz' ? 'quizHelp' : 'examHelp')}</p>
      {bookLessonFields}
      <fieldset><legend>{t('concepts')}</legend><div className={css.choice}>{concepts.map(c => <label key={c.id}><input type="checkbox" checked={selected.includes(c.id)} onChange={() => setConceptIds(selected.includes(c.id) ? selected.filter(id => id !== c.id) : [...selected, c.id])} />{c.name}</label>)}</div>{!concepts.length && <p>{t('noConcept')}</p>}</fieldset>
      <fieldset><legend>{t('kinds')}</legend><div className={css.choice}>{visibleKinds.map(v => <label key={v}><input type="checkbox" checked={kinds.includes(v)} onChange={() => setKinds(kinds.includes(v) ? kinds.filter(k => k !== v) : [...kinds, v])} />{t(examKindKeys[v])}</label>)}</div></fieldset>
      <div className={css.fields}><label>{t('count')}<input type="number" min={1} max={50} required value={count} onChange={e => setCount(Number(e.target.value))} /></label><label>{t('total')}<input type="number" min={count} max={10000} step={1} required value={points} onChange={e => setPoints(Number(e.target.value))} /></label><label>{t('minutes')}<input type="number" min={0} max={600} value={minutes} onChange={e => setMinutes(Number(e.target.value))} /></label></div>
      {kind === 'quiz' && <label className={css.choice}><input type="checkbox" checked={hints} onChange={e => setHints(e.target.checked)} />{t('hintAllowed')}</label>}
      <fieldset><legend>{t('firstMode')}</legend><div className={css.choice}>{(['online', 'paper'] as const).map(v => <label key={v}><input type="radio" name="exam-mode" checked={mode === v} onChange={() => setMode(v)} />{t(v)}</label>)}</div></fieldset>
      {book.book.subject === 'math' && createMentalMathDraft && <fieldset className={css.stack}><legend>{t('mentalMathTitle')}</legend>
        <p className={css.note}>{t('mentalMathHelp')}</p>
        <div className={css.fields}>
          <label>{t('mentalMathTemplate')}<select value={mentalTemplate} onChange={e => { const next = e.target.value as MentalMathTemplate; setMentalTemplate(next); setMentalCount(next === 'column-add-sub' || next === 'column-mul-div' || next === 'mixed-ops' ? 6 : 18) }}>{MENTAL_MATH_TEMPLATES.map(tpl => <option key={tpl} value={tpl}>{t(MENTAL_TEMPLATE_KEYS[tpl])}</option>)}</select></label>
          <label>{t('count')}<input type="number" min={3} max={36} value={mentalCount} onChange={e => setMentalCount(Number(e.target.value))} /></label>
        </div>
        <div><Button type="button" variant="outline" disabled={busy || !lesson || !selected.length} onClick={buildMentalDraft}>{t('mentalMathCreate')}</Button></div>
      </fieldset>}
    </section>
    <aside className={css.summary}><p>{t('intro')}</p><p className={css.note}>{t('studentPrint')}</p><Button type="submit" disabled={busy || !lesson || !selected.length || !kinds.length}>{t(busy ? 'generating' : 'generate')}</Button>{retryGeneration && identity.current.lastRequest && <Button type="button" variant="outline" disabled={busy} onClick={() => { const request = { ...identity.current.lastRequest!, requestId: crypto.randomUUID() }; identity.current.requestId = request.requestId; identity.current.lastRequest = request; generate(request) }}>{t('retryGeneration')}</Button>}</aside>
  </form>
}

/** Resolve normalized answer-comparison flags for a question with safe defaults. */
export function questionAnswerRules(question: ExamQuestion) {
  const r = question.answerRules
  return {
    caseSensitive: r?.caseSensitive ?? question.caseSensitive,
    ignoreSpaces: r?.ignoreSpaces ?? question.normalizeSpaces,
    ignorePunctuation: r?.ignorePunctuation ?? false,
    ignoreHyphen: r?.ignoreHyphen ?? false,
    contractionInsensitive: r?.contractionInsensitive ?? false,
    normalizeMathOperators: r?.normalizeMathOperators ?? false,
    normalizeTrailingZeros: r?.normalizeTrailingZeros ?? false,
    normalizeRemainder: r?.normalizeRemainder ?? false,
    equivalentFractionDecimal: r?.equivalentFractionDecimal ?? false,
    normalizeUnitAlias: r?.normalizeUnitAlias ?? false,
  }
}

/** All answer and rule edits appear exclusively in the scoring-guide tab. */
export function ExamDraftEditor({ version, book, change, t, disabled = false, sessionId, transcript }: { sessionId?: StudentSessionId; transcript?: AudioActions['transcript']; version: ExamVersion; book?: KnowledgeBook; change(value: ExamVersion): void; t: ExamTranslate; disabled?: boolean }) {
  const options = book ? conceptOptions(book, version.subject) : []
  const mathWarnings = version.subject === 'math' ? verifyMathDraftQuestions(version.questions) : []
  const warningsByQuestion = new Map(mathWarnings.map(item => [item.questionId, item]))
  const update = (question: ExamQuestion) => {
    const questions = version.questions.map(item => item.id === question.id ? question : item)
    change({ ...version, questions, totalPoints: Math.round(questions.reduce((sum, item) => sum + item.maxPoints, 0) * 100) / 100 })
  }
  const updateRules = (question: ExamQuestion, patch: Partial<ReturnType<typeof questionAnswerRules>>) => {
    const rules = { ...questionAnswerRules(question), ...patch }
    const savedRules = version.subject === 'math' ? rules : { caseSensitive: rules.caseSensitive, ignoreSpaces: rules.ignoreSpaces, ignorePunctuation: rules.ignorePunctuation, ignoreHyphen: rules.ignoreHyphen, contractionInsensitive: rules.contractionInsensitive }
    update({ ...question, caseSensitive: rules.caseSensitive, normalizeSpaces: rules.ignoreSpaces, answerRules: savedRules })
  }
  const lessonById = new Map((book?.index?.lessons ?? []).map(item => [item.id, item] as const))
  const pageById = new Map((book?.pages ?? []).map(item => [item.id, item] as const))
  const optionLabels = options.map(o => `${lessonById.get(o.lessonId)?.title ?? ''} · ${(o.pageId ? pageById.get(o.pageId)?.printedPage || pageById.get(o.pageId)?.position : '') || ''} · ${o.conceptTitle}`)
  return <div className={css.stack}>
    {mathWarnings.length > 0 && <div className={css.mathWarn} role="alert"><strong>{t('mathDraftWarnTitle')} ({mathWarnings.length})</strong>{mathWarnings.map(item => <p key={item.questionId}>{item.questionId}: {item.message}</p>)}</div>}
    <label>{t('titleLabel')}<input disabled={disabled} maxLength={200} value={version.title} onChange={e => change({ ...version, title: e.target.value })} /></label>
    {version.questions.map((question, index) => {
      const rules = questionAnswerRules(question), warn = warningsByQuestion.get(question.id), reference = question.workbookRef ? undefined : question.concepts[0], selectedOption = reference ? options.findIndex(o => sameConcept(o, reference)) : -1
      const linkedCount = question.workbookRef?.knowledgePointIds?.length
      return <article className={css.question} key={question.id}>
        <h3>{t('question')} {index + 1} · {t(examKindKeys[question.kind])}</h3>
        {warn && <p className={css.mathWarn} role="alert">{warn.message}</p>}
        {(version.subject === 'english' || version.subject === 'chinese') && book && <QuestionAudioBinding key={question.id} question={question} book={book} update={update} t={t} disabled={disabled} sessionId={sessionId} transcript={transcript} />}
        {version.subject === 'math' && <QuestionDiagramEditor key={`diag:${question.id}`} question={question} update={update} disabled={disabled} t={t} />}
        <label>{t('prompt')}<textarea disabled={disabled || question.workbookRef?.questionIndex !== undefined} rows={3} value={question.prompt} maxLength={4000} onChange={e => update({ ...question, prompt: e.target.value })} /></label>
        {question.kind === 'single-choice' && <label>{t('options')}<textarea disabled={disabled} rows={4} value={question.options.join('\n')} onChange={e => update({ ...question, options: e.target.value.split('\n') })} /></label>}
        <div className={css.fields}><label>{t('answer')}<textarea disabled={disabled} rows={2} value={question.acceptedAnswers.join('\n')} onChange={e => update({ ...question, acceptedAnswers: e.target.value.split('\n') })} /></label><label>{t('points')}<input disabled={disabled} type="number" min={0.01} max={1000} step={0.01} value={question.maxPoints} onChange={e => update({ ...question, maxPoints: Number(e.target.value) })} /></label></div>
        <fieldset><legend>{t('answerRules')}</legend><div className={css.choice}>
          {ANSWER_RULE_DEFS.filter(def => !def.mathOnly || version.subject === 'math').map(def => {
            const checked = def.inverted ? !rules[def.key] : rules[def.key]
            return <label key={def.key}><input type="checkbox" disabled={disabled} checked={checked} onChange={e => updateRules(question, { [def.key]: def.inverted ? !e.target.checked : e.target.checked })} />{t(def.label)}</label>
          })}
        </div><small className={css.note}>{t('answerRulesHelp')}</small></fieldset>
        <label>{t('rubric')}<textarea disabled={disabled} rows={2} value={question.rubric} onChange={e => update({ ...question, rubric: e.target.value })} /></label><label>{t('hint')}<textarea disabled={disabled} rows={2} value={question.hint} onChange={e => update({ ...question, hint: e.target.value })} /></label>
        {question.workbookRef ? <small className={css.note}>{t('concept')} · {[linkedCount, ...question.concepts.map(c => c.conceptTitle)].filter(Boolean).join(' · ') || t('unlinkedQuestion')}</small> :
        <label>{t('concept')}<select disabled={disabled} value={selectedOption} onChange={e => { const o = options[Number(e.target.value)]; if (o) update({ ...question, concepts: [o] }) }}>
          {selectedOption < 0 && <option value={-1} disabled>{reference ? reference.conceptTitle + ' · ' + (disabled ? reference.lessonId : t('rebindConcept')) : t('unlinkedQuestion')}</option>}
          {optionLabels.map((label, number) => <option key={number} value={number}>{label}</option>)}
        </select></label>}
      </article>
    })}
  </div>
}

function QuestionAudioBinding({ question, book, update, t, disabled, sessionId, transcript }: { question: ExamQuestion; book: KnowledgeBook; update(question: ExamQuestion): void; t: ExamTranslate; disabled: boolean; sessionId: StudentSessionId | undefined; transcript: AudioActions['transcript'] }) {
  const legacy = question.audio
  const prompt = question.audioPrompt ?? (legacy ? { kind: 'recording' as const, audioId: legacy.audioId, sha256: legacy.sha256, startSeconds: legacy.segmentStart, endSeconds: legacy.segmentEnd, showText: false } : undefined)
  const recordings = book.audio ?? []
  const recording = recordings.find(row => row.id === prompt?.audioId && row.sha256 === prompt.sha256)
  const [reviewed, setReviewed] = useState<AudioTranscript | null>(null), [error, setError] = useState('')
  useEffect(() => {
    setReviewed(null); setError('')
    if (!recording || !sessionId || !transcript) return
    const ctl = new AbortController()
    void transcript(sessionId, { action: 'read', bookId: book.book.id, audioId: recording.id, sha256: recording.sha256 }, ctl.signal).then(value => {
      if (!ctl.signal.aborted && value?.state === 'reviewed' && value.audioId === recording.id && value.sha256 === recording.sha256) setReviewed(value)
    }).catch(() => { if (!ctl.signal.aborted) setError(t('listeningLoadFailed')) })
    return () => ctl.abort()
  }, [recording, sessionId, transcript, book.book.id, t])
  function change(audioPrompt: ExamQuestion['audioPrompt']) { const { audio: _a, audioPrompt: _p, ...rest } = question; update({ ...rest, ...(audioPrompt ? { audioPrompt } : {}) }) }
  return <fieldset><legend>{t('listeningOptional')}</legend>
    <label>{t('listeningKind')}<select disabled={disabled} value={prompt?.kind ?? ''} onChange={e => change(e.target.value === 'tts' ? { kind: 'tts', text: '', showText: false } : e.target.value === 'recording' ? { kind: 'recording', showText: false } : undefined)}><option value="">{t('listeningNone')}</option><option value="tts">{t('listeningTts')}</option><option value="recording">{t('listeningRecording')}</option></select></label>
    {prompt?.kind === 'recording' && <>
      <label>{t('listeningBind')}<select disabled={disabled} value={prompt.audioId ?? ''} onChange={e => { const sel = recordings.find(row => row.id === e.target.value); change({ ...prompt, audioId: sel?.id, sha256: sel?.sha256 }) }}><option value="">{t('choose')}</option>{recordings.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      {reviewed && <label>{t('listeningSegment')}<select disabled={disabled} value={reviewed.segments.find(row => row.start === prompt.startSeconds && row.end === prompt.endSeconds)?.id ?? ''} onChange={e => { const seg = reviewed.segments.find(row => row.id === e.target.value); change({ ...prompt, startSeconds: seg?.start, endSeconds: seg?.end }) }}><option value="">{t('listeningWhole')}</option>{reviewed.segments.map(row => <option key={row.id} value={row.id}>{row.start}–{row.end}s · {row.text}</option>)}</select></label>}
      {(['startSeconds', 'endSeconds'] as const).map(field => <label key={field}>{t(field === 'startSeconds' ? 'listeningStart' : 'listeningEnd')}<input type="number" min={0} step={0.1} disabled={disabled} value={prompt[field] ?? ''} onChange={e => change({ ...prompt, [field]: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>)}
    </>}
    {error && <p role="alert">{error}</p>}
    {prompt && <><label>{t('listeningText')}<textarea disabled={disabled} maxLength={1200} value={prompt.text ?? ''} onChange={e => change({ ...prompt, text: e.target.value || undefined })} /></label><label><input type="checkbox" disabled={disabled} checked={prompt.showText} onChange={e => change({ ...prompt, showText: e.target.checked })} />{t('listeningShowText')}</label></>}
  </fieldset>
}

function QuestionDiagramEditor({ question, update, disabled, t }: { question: ExamQuestion; update(next: ExamQuestion): void; disabled: boolean; t: ExamTranslate }) {
  const [draftJson, setDraftJson] = useState(() => question.mathDiagram ? JSON.stringify(question.mathDiagram, null, 2) : '')
  const [parseError, setParseError] = useState('')
  const removeDiagram = () => { const { mathDiagram: _removed, ...rest } = question; update(rest) }
  function selectKind(nextKind: string) {
    setParseError('')
    if (!nextKind) { setDraftJson(''); removeDiagram(); return }
    const preset = MATH_DIAGRAM_PRESETS[nextKind as MathDiagram['kind']]
    if (preset) { setDraftJson(JSON.stringify(preset, null, 2)); update({ ...question, mathDiagram: preset }) }
  }
  function editJson(raw: string) {
    setDraftJson(raw)
    if (!raw.trim()) { setParseError(''); removeDiagram(); return }
    try { const parsed = mathDiagramSchema.parse(JSON.parse(raw)); setParseError(''); update({ ...question, mathDiagram: parsed }) }
    catch { setParseError(t('mathDiagramInvalid')) }
  }
  return <fieldset className={css.stack}><legend>{t('mathDiagramTitle')}</legend>
    <select disabled={disabled} aria-label={t('mathDiagramTitle')} value={question.mathDiagram?.kind ?? ''} onChange={e => selectKind(e.target.value)}>
      <option value="">{t('mathDiagramNone')}</option>
      {(Object.keys(DIAGRAM_KIND_KEYS) as MathDiagram['kind'][]).map(kind => <option key={kind} value={kind}>{t(DIAGRAM_KIND_KEYS[kind])}</option>)}
    </select>
    {question.mathDiagram && <MathDiagramSvg diagram={question.mathDiagram} />}
    {(question.mathDiagram || draftJson) && <label>{t('mathDiagramJson')}<textarea disabled={disabled} rows={4} value={draftJson} onChange={e => editJson(e.target.value)} /></label>}
    {parseError && <p className={css.mathWarn} role="alert">{parseError}</p>}
  </fieldset>
}
