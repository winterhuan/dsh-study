/** Parent-selected textbook scope and editable question drafts. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ChineseDictationPaperRequest, ChineseSheetStyle, ChineseWordEntry, ExamGenerationRequest, ExamQuestion, ExamVersion, KnowledgeBook, RecitationSegment } from '../types.ts'
import { buildDeterministicMentalMathDraft, MENTAL_MATH_TEMPLATES, type MentalMathTemplate } from '../exams/mental-math.ts'
import { verifyMathDraftQuestions } from '../exams/math-check.ts'
import type { ExamTranslate } from './exams-copy.ts'
import type { StudentSessionId } from '../types.ts'
import type { AudioActions } from './knowledge/audio.tsx'
import css from './exams.module.css'
import type { AudioTranscript } from '../knowledge/transcript.ts'

export const examKindKeys = {
  'single-choice': 'singleChoice',
  'true-false': 'trueFalse',
  fill: 'fill',
  calculation: 'calculation',
  'mental-math': 'mentalMath',
  'written-calculation': 'writtenCalculation',
  'word-problem': 'wordProblem',
  dictation: 'dictation',
  recitation: 'recitation',
} as const
const MENTAL_TEMPLATE_KEYS: Record<MentalMathTemplate, Parameters<ExamTranslate>[0]> = {
  'add-sub-20': 'tplAddSub20',
  'mul-div-table': 'tplMulDivTable',
  'multi-digit-add-sub': 'tplMultiAddSub',
  'multi-digit-mul-div': 'tplMultiMulDiv',
  'division-remainder': 'tplDivRem',
  'decimal-fraction': 'tplDecFrac',
  'unit-conversion': 'tplUnitConv',
}
/** Build a complete request from the confirmed index shown to the parent. */
export function ExamSetup({ books, busy, generate, createMentalMathDraft, createChineseSheet, listChineseWordbook, listChinesePassages, onManageBooks, retryGeneration = false, t }: { books: KnowledgeBook[]; busy: boolean; generate(request: ExamGenerationRequest): void; createMentalMathDraft?(version: ExamVersion): void; createChineseSheet?(request: ChineseDictationPaperRequest): void; listChineseWordbook?(bookId: string): Promise<ChineseWordEntry[]>; listChinesePassages?(bookId: string, lessonId: string): Promise<RecitationSegment[]>; onManageBooks?: () => void; retryGeneration?: boolean; t: ExamTranslate }) {
  const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState(''), [conceptIds, setConceptIds] = useState<string[] | undefined>(undefined)
  const [title, setTitle] = useState(''), [kind, setKind] = useState<'quiz' | 'exam'>('quiz'), [mode, setMode] = useState<'online' | 'paper'>('online')
  const [count, setCount] = useState(5), [points, setPoints] = useState(50), [minutes, setMinutes] = useState(0), [hints, setHints] = useState(true)
  const [kinds, setKinds] = useState<ExamQuestion['kind'][]>(['single-choice', 'fill'])
  const [mentalTemplate, setMentalTemplate] = useState<MentalMathTemplate>('add-sub-20')
  const [mentalCount, setMentalCount] = useState(18)
  const [setupMode, setSetupMode] = useState<'standard' | 'chinese-sheet'>('standard')
  const [sheetSource, setSheetSource] = useState<'wordbook' | 'lesson'>('wordbook')
  const [sheetStyle, setSheetStyle] = useState<ChineseSheetStyle>('pinyin-tianzi')
  const [sheetMode, setSheetMode] = useState<'paper' | 'online'>('paper')
  const [sheetAudio, setSheetAudio] = useState(true)
  const [sheetMask, setSheetMask] = useState<'clue' | 'blind'>('clue')
  const [sheetPoints, setSheetPoints] = useState(10)
  const [wordEntries, setWordEntries] = useState<ChineseWordEntry[]>([])
  const [pickedWordIds, setPickedWordIds] = useState<string[]>([])
  const [lessonSegments, setLessonSegments] = useState<RecitationSegment[]>([])
  const [pickedSegments, setPickedSegments] = useState<number[]>([])
  const identity = useRef<{ paperId: string; requestId: string; key: string; lastRequest?: ExamGenerationRequest }>({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' })
  const sheetIdentity = useRef<{ paperId: string; requestId: string; key: string }>({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' })
  const available = books.filter(book => book.book.enabled !== false && book.indexState === 'current' && book.index)
  const book = available.find(item => item.book.id === bookId) ?? available[0]
  const lessons = book?.index?.lessons.filter(lesson => !lesson.supplemental && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))) ?? []
  const lesson = lessons.find(item => item.id === lessonId) ?? lessons[0]
  const concepts = book?.index?.concepts.filter(concept => concept.sources.some(source => source.lessonId === lesson?.id)) ?? []
  const selected = (conceptIds ?? concepts.map(concept => concept.id)).filter(id => concepts.some(concept => concept.id === id))
  const visibleKinds: ExamQuestion['kind'][] = book?.book.subject === 'math'
    ? ['single-choice', 'true-false', 'fill', 'calculation', 'mental-math', 'written-calculation', 'word-problem']
    : ['single-choice', 'true-false', 'fill', 'calculation']
  const isChineseBook = book?.book.subject === 'chinese' && !!createChineseSheet

  useEffect(() => {
    if (!isChineseBook) { setSetupMode('standard'); return }
    if (setupMode !== 'chinese-sheet' || !book) return
    let alive = true
    if (sheetSource === 'wordbook' && listChineseWordbook) {
      void listChineseWordbook(book.book.id)
        .then(entries => { if (alive) { setWordEntries(entries); setPickedWordIds(entries.slice(0, 12).map(item => item.id)) } })
        .catch(() => { if (alive) { setWordEntries([]); setPickedWordIds([]) } })
    } else if (sheetSource === 'lesson' && lesson && listChinesePassages) {
      void listChinesePassages(book.book.id, lesson.id)
        .then(segments => { if (alive) { setLessonSegments(segments); setPickedSegments(segments.slice(0, 4).map((_, idx) => idx)) } })
        .catch(() => { if (alive) { setLessonSegments([]); setPickedSegments([]) } })
    }
    return () => { alive = false }
  }, [isChineseBook, setupMode, sheetSource, book?.book.id, lesson?.id])

  if (!book) return <div className={css.summary}><p className={css.note}>{t('noBook')}</p>{onManageBooks && <div className={css.actions}><Button size="sm" variant="primary" onClick={onManageBooks}>{t('openManageBooks')}</Button></div>}</div>

  if (isChineseBook && setupMode === 'chinese-sheet') {
    const selectedCount = sheetSource === 'wordbook' ? pickedWordIds.length : pickedSegments.length
    const canSubmit = !busy && !!lesson && !!book.index && selectedCount > 0 && concepts.length > 0
    return <form className={css.setup} onSubmit={event => {
      event.preventDefault()
      if (!canSubmit || !lesson || !book.index) return
      const fields = {
        title: title.trim() || `${lesson.title} · ${t(sheetSource === 'wordbook' ? 'dictation' : 'recitation')}`,
        bookId: book.book.id,
        lessonId: lesson.id,
        indexSha256: book.index.review.candidateSha256,
        source: sheetSource,
        style: sheetSource === 'lesson' && sheetStyle === 'pinyin-tianzi' ? 'recitation-lines' as const : sheetStyle,
        firstMode: sheetMode,
        includeAudioPrompt: sheetAudio,
        maskMode: sheetMask,
        pointsPerQuestion: sheetPoints,
        ...(sheetSource === 'wordbook' ? { entryIds: pickedWordIds } : { segmentIndexes: pickedSegments }),
      }
      const key = JSON.stringify(fields)
      if (sheetIdentity.current.key && sheetIdentity.current.key !== key) sheetIdentity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key }
      sheetIdentity.current.key = key
      createChineseSheet!({ ...fields, paperId: sheetIdentity.current.paperId, requestId: sheetIdentity.current.requestId })
    }}>
      <section className={css.stack}>
        <div className={css.choice}>
          <Button type="button" size="sm" variant="outline" onClick={() => setSetupMode('standard')}>{t('setupModeStandard')}</Button>
          <Button type="button" size="sm" variant="primary" aria-pressed="true" onClick={() => setSetupMode('chinese-sheet')}>{t('setupModeChineseSheet')}</Button>
        </div>
        <label>{t('titleLabel')}<input maxLength={200} value={title} placeholder={`${lesson?.title ?? ''} · ${t(sheetSource === 'wordbook' ? 'dictation' : 'recitation')}`} onChange={event => setTitle(event.target.value)} /></label>
        <label>{t('book')}<select value={book.book.id} onChange={event => { setBookId(event.target.value); setLessonId(''); setConceptIds(undefined) }}>{available.map(item => <option key={item.book.id} value={item.book.id}>{item.book.title} · {t(item.book.subject)}</option>)}</select></label>
        <label>{t('lesson')}<select value={lesson?.id ?? ''} onChange={event => { setLessonId(event.target.value); setConceptIds(undefined) }}>{lessons.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <div className={css.choice}>
          <label><input type="radio" name="zh-sheet-source" checked={sheetSource === 'wordbook'} onChange={() => { setSheetSource('wordbook'); setSheetStyle('pinyin-tianzi') }} />{t('sheetSourceWordbook')}</label>
          <label><input type="radio" name="zh-sheet-source" checked={sheetSource === 'lesson'} onChange={() => { setSheetSource('lesson'); setSheetStyle('recitation-lines') }} />{t('sheetSourceLesson')}</label>
        </div>
        <label>{t('sheetStyle')}<select value={sheetStyle} onChange={event => setSheetStyle(event.target.value as ChineseSheetStyle)}>
          {sheetSource === 'wordbook' && <option value="pinyin-tianzi">{t('sheetStylePinyinTianzi')}</option>}
          <option value="tianzi">{t('sheetStyleTianzi')}</option>
          <option value="recitation-lines">{t('sheetStyleRecitationLines')}</option>
        </select></label>
        {sheetSource === 'lesson' && <div className={css.choice}>
          <span>{t('sheetMaskMode')}:</span>
          <label><input type="radio" name="zh-sheet-mask" checked={sheetMask === 'clue'} onChange={() => setSheetMask('clue')} />{t('sheetMaskClue')}</label>
          <label><input type="radio" name="zh-sheet-mask" checked={sheetMask === 'blind'} onChange={() => setSheetMask('blind')} />{t('sheetMaskBlind')}</label>
        </div>}
        <div className={css.fields}>
          <label>{t('sheetPointsPerItem')}<input type="number" min={1} max={100} value={sheetPoints} onChange={event => setSheetPoints(Number(event.target.value))} /></label>
          <fieldset><legend>{t('firstMode')}</legend><div className={css.choice}>{(['paper', 'online'] as const).map(value => <label key={value}><input type="radio" name="zh-sheet-mode" checked={sheetMode === value} onChange={() => setSheetMode(value)} />{t(value)}</label>)}</div></fieldset>
        </div>
        <label className={css.choice}><input type="checkbox" checked={sheetAudio} onChange={event => setSheetAudio(event.target.checked)} />{t('sheetIncludeAudio')}</label>
        {sheetSource === 'wordbook' ? <fieldset><legend>{t('sheetSourceWordbook')} · {t('sheetSelectedCount').replace('{n}', String(pickedWordIds.length))}</legend>
          {!wordEntries.length ? <p className={css.note}>{t('sheetWordbookEmpty')}</p> : <div className={css.choice}>
            {wordEntries.map(entry => <label key={entry.id}><input type="checkbox" checked={pickedWordIds.includes(entry.id)} disabled={!pickedWordIds.includes(entry.id) && pickedWordIds.length >= 24} onChange={event => setPickedWordIds(prev => event.target.checked ? [...prev, entry.id] : prev.filter(id => id !== entry.id))} />{entry.term}{entry.pinyin ? `（${entry.pinyin}）` : ''}</label>)}
          </div>}
        </fieldset> : <fieldset><legend>{t('sheetSourceLesson')} · {t('sheetSelectedCount').replace('{n}', String(pickedSegments.length))}</legend>
          {!lessonSegments.length ? <p className={css.note}>{t('sheetLessonEmpty')}</p> : <div className={css.stack}>
            {lessonSegments.map((seg, idx) => <label key={seg.id}><input type="checkbox" checked={pickedSegments.includes(idx)} disabled={!pickedSegments.includes(idx) && pickedSegments.length >= 12} onChange={event => setPickedSegments(prev => event.target.checked ? [...prev, idx].sort((a, b) => a - b) : prev.filter(item => item !== idx))} /> {idx + 1}. {seg.text}</label>)}
          </div>}
        </fieldset>}
      </section>
      <aside className={css.summary}><p>{t('intro')}</p><p className={css.note}>{t('studentPrint')}</p><Button type="submit" disabled={!canSubmit}>{t(busy ? 'sheetCreating' : 'sheetCreate')}</Button></aside>
    </form>
  }
  function buildMentalDraft() {
    if (!book?.index || !lesson || !createMentalMathDraft) return
    const firstConcept = concepts.find(item => selected.includes(item.id)) ?? concepts[0]
    if (!firstConcept) return
    const source = firstConcept.sources.find(item => item.lessonId === lesson.id) ?? firstConcept.sources[0]
    const page = book.pages.find(item => item.id === source?.pageId)
    const draft = buildDeterministicMentalMathDraft({
      paperId: crypto.randomUUID(),
      title: title.trim() || `${lesson.title} · ${t(MENTAL_TEMPLATE_KEYS[mentalTemplate])}`,
      bookId: book.book.id,
      scopeTitle: lesson.title,
      firstMode: mode,
      rules: { kind, feedback: kind === 'quiz' ? 'per-question' : 'after-submit', timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints },
      template: mentalTemplate,
      count: Math.max(6, Math.min(36, mentalCount)),
      totalPoints: points,
      seed: Math.max(1, Date.now() % 2_000_000_000),
    }, {
      bookId: book.book.id,
      indexSha256: book.index.review.candidateSha256,
      lessonId: lesson.id,
      conceptId: firstConcept.id,
      conceptTitle: firstConcept.name,
      ...(source?.pageId ? { pageId: source.pageId } : {}),
      ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
    })
    createMentalMathDraft(draft)
  }
  return <form className={css.setup} onSubmit={event => {
    event.preventDefault()
    if (!lesson || !book.index) return
    const activeKinds: ExamQuestion['kind'][] = kinds.filter(item => visibleKinds.includes(item))
    const fallbackKinds: ExamQuestion['kind'][] = ['single-choice']
    const fields = { title: title.trim() || `${lesson.title} · ${t(kind)}`, subject: book.book.subject, bookId: book.book.id, firstMode: mode, scopeTitle: lesson.title, indexSha256: book.index.review.candidateSha256,
      lessonIds: [lesson.id], conceptIds: selected, rules: { kind, feedback: kind === 'quiz' ? 'per-question' as const : 'after-submit' as const, timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints }, questionKinds: activeKinds.length ? activeKinds : fallbackKinds, questionCount: count, totalPoints: points }
    const key = JSON.stringify(fields)
    if (identity.current.key && identity.current.key !== key) identity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key }
    identity.current.key = key
    const request = { ...fields, paperId: identity.current.paperId, requestId: identity.current.requestId }
    identity.current.lastRequest = request
    generate(request)
  }}>
    <section className={css.stack}>
      {isChineseBook && <div className={css.choice}>
        <Button type="button" size="sm" variant="primary" aria-pressed="true" onClick={() => setSetupMode('standard')}>{t('setupModeStandard')}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setSetupMode('chinese-sheet')}>{t('setupModeChineseSheet')}</Button>
      </div>}
      <label>{t('titleLabel')}<input maxLength={200} value={title} placeholder={lesson?.title} onChange={event => setTitle(event.target.value)} /></label>
      <div className={css.choice}>{(['quiz', 'exam'] as const).map(value => <label key={value}><input type="radio" name="exam-kind" checked={kind === value} onChange={() => setKind(value)} />{t(value)}</label>)}</div><p className={css.note}>{t(kind === 'quiz' ? 'quizHelp' : 'examHelp')}</p>
      <label>{t('book')}<select value={book.book.id} onChange={event => { setBookId(event.target.value); setLessonId(''); setConceptIds(undefined) }}>{available.map(item => <option key={item.book.id} value={item.book.id}>{item.book.title} · {t(item.book.subject)}</option>)}</select></label>
      <label>{t('lesson')}<select value={lesson?.id ?? ''} onChange={event => { setLessonId(event.target.value); setConceptIds(undefined) }}>{lessons.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <fieldset><legend>{t('concepts')}</legend><div className={css.choice}>{concepts.map(concept => <label key={concept.id}><input type="checkbox" checked={selected.includes(concept.id)} onChange={() => setConceptIds(selected.includes(concept.id) ? selected.filter(id => id !== concept.id) : [...selected, concept.id])} />{concept.name}</label>)}</div>{!concepts.length && <p>{t('noConcept')}</p>}</fieldset>
      <fieldset><legend>{t('kinds')}</legend><div className={css.choice}>{visibleKinds.map(value => <label key={value}><input type="checkbox" checked={kinds.includes(value)} onChange={() => setKinds(kinds.includes(value) ? kinds.filter(kind => kind !== value) : [...kinds, value])} />{t(examKindKeys[value])}</label>)}</div></fieldset>
      <div className={css.fields}><label>{t('count')}<input type="number" min={1} max={50} required value={count} onChange={event => setCount(Number(event.target.value))} /></label><label>{t('total')}<input type="number" min={count} max={10000} step={1} required value={points} onChange={event => setPoints(Number(event.target.value))} /></label><label>{t('minutes')}<input type="number" min={0} max={600} value={minutes} onChange={event => setMinutes(Number(event.target.value))} /></label></div>
      {kind === 'quiz' && <label className={css.choice}><input type="checkbox" checked={hints} onChange={event => setHints(event.target.checked)} />{t('hintAllowed')}</label>}
      <fieldset><legend>{t('firstMode')}</legend><div className={css.choice}>{(['online', 'paper'] as const).map(value => <label key={value}><input type="radio" name="exam-mode" checked={mode === value} onChange={() => setMode(value)} />{t(value)}</label>)}</div></fieldset>
      {book.book.subject === 'math' && createMentalMathDraft && <fieldset className={css.stack}><legend>{t('mentalMathTitle')}</legend>
        <p className={css.note}>{t('mentalMathHelp')}</p>
        <div className={css.fields}>
          <label>{t('mentalMathTemplate')}<select value={mentalTemplate} onChange={event => setMentalTemplate(event.target.value as MentalMathTemplate)}>{MENTAL_MATH_TEMPLATES.map(tpl => <option key={tpl} value={tpl}>{t(MENTAL_TEMPLATE_KEYS[tpl])}</option>)}</select></label>
          <label>{t('count')}<input type="number" min={6} max={36} value={mentalCount} onChange={event => setMentalCount(Number(event.target.value))} /></label>
        </div>
        <div><Button type="button" variant="outline" disabled={busy || !lesson || !selected.length} onClick={buildMentalDraft}>{t('mentalMathCreate')}</Button></div>
      </fieldset>}
    </section>
    <aside className={css.summary}><p>{t('intro')}</p><p className={css.note}>{t('studentPrint')}</p><Button type="submit" disabled={busy || !lesson || !selected.length || !kinds.length}>{t(busy ? 'generating' : 'generate')}</Button>{retryGeneration && identity.current.lastRequest && <Button type="button" variant="outline" disabled={busy} onClick={() => { const request = { ...identity.current.lastRequest!, requestId: crypto.randomUUID() }; identity.current.requestId = request.requestId; identity.current.lastRequest = request; generate(request) }}>{t('retryGeneration')}</Button>}</aside>
  </form>
}
export function questionAnswerRules(question: ExamQuestion) {
  return {
    caseSensitive: question.answerRules?.caseSensitive ?? question.caseSensitive,
    ignoreSpaces: question.answerRules?.ignoreSpaces ?? question.normalizeSpaces,
    ignorePunctuation: question.answerRules?.ignorePunctuation ?? false,
    ignoreHyphen: question.answerRules?.ignoreHyphen ?? false,
    contractionInsensitive: question.answerRules?.contractionInsensitive ?? false,
    normalizeMathOperators: question.answerRules?.normalizeMathOperators ?? false,
    normalizeTrailingZeros: question.answerRules?.normalizeTrailingZeros ?? false,
    normalizeRemainder: question.answerRules?.normalizeRemainder ?? false,
    equivalentFractionDecimal: question.answerRules?.equivalentFractionDecimal ?? false,
    normalizeUnitAlias: question.answerRules?.normalizeUnitAlias ?? false,
  }
}
/** All answer and rule edits appear exclusively in the scoring-guide tab. */
export function ExamDraftEditor({ version, book, change, t, disabled = false, sessionId, transcript }: { sessionId?: StudentSessionId; transcript?: AudioActions['transcript']; version: ExamVersion; book?: KnowledgeBook; change(value: ExamVersion): void; t: ExamTranslate; disabled?: boolean }) {
  const mathWarnings = version.subject === 'math' ? verifyMathDraftQuestions(version.questions) : []
  const warningsByQuestion = new Map(mathWarnings.map(item => [item.questionId, item]))
  const update = (question: ExamQuestion) => {
    const questions = version.questions.map(item => item.id === question.id ? question : item)
    change({ ...version, questions, totalPoints: Math.round(questions.reduce((sum, item) => sum + item.maxPoints, 0) * 100) / 100 })
  }
  const updateRules = (question: ExamQuestion, patch: Partial<ReturnType<typeof questionAnswerRules>>) => {
    const rules = { ...questionAnswerRules(question), ...patch }
    const savedRules = version.subject === 'math'
      ? rules
      : { caseSensitive: rules.caseSensitive, ignoreSpaces: rules.ignoreSpaces, ignorePunctuation: rules.ignorePunctuation, ignoreHyphen: rules.ignoreHyphen, contractionInsensitive: rules.contractionInsensitive }
    update({ ...question, caseSensitive: rules.caseSensitive, normalizeSpaces: rules.ignoreSpaces, answerRules: savedRules })
  }
  return <div className={css.stack}>
    {mathWarnings.length > 0 && <div className={css.mathWarn} role="alert"><strong>{t('mathDraftWarnTitle')} ({mathWarnings.length})</strong>{mathWarnings.map(item => <p key={item.questionId}>{item.questionId}: {item.message}</p>)}</div>}
    <label>{t('titleLabel')}<input disabled={disabled} maxLength={200} value={version.title} onChange={event => change({ ...version, title: event.target.value })} /></label>
    {version.questions.map((question, index) => {
    const rules = questionAnswerRules(question)
    const warn = warningsByQuestion.get(question.id)
    return <article className={css.question} key={question.id}>
    <h3>{t('question')} {index + 1} · {t(examKindKeys[question.kind])}</h3>
    {warn && <p className={css.mathWarn} role="alert">{warn.message}</p>}
    {(version.subject === 'english' || version.subject === 'chinese') && book && <QuestionAudioBinding key={question.id} question={question} book={book} update={update} t={t} disabled={disabled} sessionId={sessionId} transcript={transcript} />}
    <label>{t('prompt')}<textarea disabled={disabled} rows={3} value={question.prompt} maxLength={4000} onChange={event => update({ ...question, prompt: event.target.value })} /></label>
    {question.kind === 'single-choice' && <label>{t('options')}<textarea disabled={disabled} rows={4} value={question.options.join('\n')} onChange={event => update({ ...question, options: event.target.value.split('\n') })} /></label>}
    <div className={css.fields}><label>{t('answer')}<textarea disabled={disabled} rows={2} value={question.acceptedAnswers.join('\n')} onChange={event => update({ ...question, acceptedAnswers: event.target.value.split('\n') })} /></label><label>{t('points')}<input disabled={disabled} type="number" min={0.01} max={1000} step={0.01} value={question.maxPoints} onChange={event => update({ ...question, maxPoints: Number(event.target.value) })} /></label></div>
    <fieldset><legend>{t('answerRules')}</legend><div className={css.choice}>
      <label><input type="checkbox" disabled={disabled} checked={!rules.caseSensitive} onChange={event => updateRules(question, { caseSensitive: !event.target.checked })} />{t('ruleIgnoreCase')}</label>
      <label><input type="checkbox" disabled={disabled} checked={rules.ignoreSpaces} onChange={event => updateRules(question, { ignoreSpaces: event.target.checked })} />{t('ruleIgnoreSpaces')}</label>
      <label><input type="checkbox" disabled={disabled} checked={rules.ignorePunctuation} onChange={event => updateRules(question, { ignorePunctuation: event.target.checked })} />{t('ruleIgnorePunctuation')}</label>
      <label><input type="checkbox" disabled={disabled} checked={rules.ignoreHyphen} onChange={event => updateRules(question, { ignoreHyphen: event.target.checked })} />{t('ruleIgnoreHyphen')}</label>
      <label><input type="checkbox" disabled={disabled} checked={rules.contractionInsensitive} onChange={event => updateRules(question, { contractionInsensitive: event.target.checked })} />{t('ruleIgnoreContractions')}</label>
      {version.subject === 'math' && <>
        <label><input type="checkbox" disabled={disabled} checked={rules.normalizeMathOperators} onChange={event => updateRules(question, { normalizeMathOperators: event.target.checked })} />{t('ruleMathOperators')}</label>
        <label><input type="checkbox" disabled={disabled} checked={rules.normalizeTrailingZeros} onChange={event => updateRules(question, { normalizeTrailingZeros: event.target.checked })} />{t('ruleTrailingZeros')}</label>
        <label><input type="checkbox" disabled={disabled} checked={rules.normalizeRemainder} onChange={event => updateRules(question, { normalizeRemainder: event.target.checked })} />{t('ruleRemainder')}</label>
        <label><input type="checkbox" disabled={disabled} checked={rules.equivalentFractionDecimal} onChange={event => updateRules(question, { equivalentFractionDecimal: event.target.checked })} />{t('ruleFractionDecimal')}</label>
        <label><input type="checkbox" disabled={disabled} checked={rules.normalizeUnitAlias} onChange={event => updateRules(question, { normalizeUnitAlias: event.target.checked })} />{t('ruleUnitAlias')}</label>
      </>}
    </div><small className={css.note}>{t('answerRulesHelp')}</small></fieldset>
    <label>{t('rubric')}<textarea disabled={disabled} rows={2} value={question.rubric} onChange={event => update({ ...question, rubric: event.target.value })} /></label><label>{t('hint')}<textarea disabled={disabled} rows={2} value={question.hint} onChange={event => update({ ...question, hint: event.target.value })} /></label>
    <label>{t('concept')}<select disabled={disabled} value={question.concepts[0]!.conceptId} onChange={event => {
      const concept = book?.index?.concepts.find(item => item.id === event.target.value), source = concept?.sources[0], page = book?.pages.find(page => page.id === source?.pageId)
      if (concept && source && page?.contentSha256 && book?.index) update({ ...question, concepts: [{ bookId: book.book.id, indexSha256: book.index.review.candidateSha256, conceptId: concept.id, conceptTitle: concept.name, lessonId: source.lessonId, pageId: source.pageId, contentSha256: page.contentSha256 }] })
    }}>{book?.index?.concepts.map(concept => <option key={concept.id} value={concept.id}>{concept.name}</option>) ?? <option value={question.concepts[0]!.conceptId}>{question.concepts[0]!.conceptTitle}</option>}</select></label>
  </article>
  })}</div>
}

/** Optional English listening prompt, edited only in the parent draft. */
function QuestionAudioBinding({ question, book, update, t, disabled, sessionId, transcript }: {
  question: ExamQuestion; book: KnowledgeBook; update(question: ExamQuestion): void; t: ExamTranslate; disabled: boolean;
  sessionId: StudentSessionId | undefined; transcript: AudioActions['transcript'];
}) {
  const legacy = question.audio
  const prompt = question.audioPrompt ?? (legacy ? { kind: 'recording' as const, audioId: legacy.audioId, sha256: legacy.sha256, startSeconds: legacy.segmentStart, endSeconds: legacy.segmentEnd, showText: false } : undefined)
  const recordings = book.audio ?? []
  const recording = recordings.find(row => row.id === prompt?.audioId && row.sha256 === prompt.sha256)
  const [reviewed, setReviewed] = useState<AudioTranscript | null>(null), [error, setError] = useState('')
  useEffect(() => {
    setReviewed(null); setError('')
    if (!recording || !sessionId || !transcript) return
    const controller = new AbortController()
    void transcript(sessionId, { action: 'read', bookId: book.book.id, audioId: recording.id, sha256: recording.sha256 }, controller.signal).then(value => {
      if (!controller.signal.aborted && value?.state === 'reviewed' && value.audioId === recording.id && value.sha256 === recording.sha256) setReviewed(value)
    }).catch(() => { if (!controller.signal.aborted) setError(t('listeningLoadFailed')) })
    return () => controller.abort()
  }, [recording, sessionId, transcript, book.book.id, t])
  function change(audioPrompt: ExamQuestion['audioPrompt']) {
    const { audio: _audio, audioPrompt: _prompt, ...rest } = question
    update({ ...rest, ...(audioPrompt ? { audioPrompt } : {}) })
  }
  return <fieldset><legend>{t('listeningOptional')}</legend>
    <label>{t('listeningKind')}<select disabled={disabled} value={prompt?.kind ?? ''} onChange={event => {
      if (event.target.value === 'tts') change({ kind: 'tts', text: '', showText: false })
      else if (event.target.value === 'recording') change({ kind: 'recording', showText: false })
      else change(undefined)
    }}><option value="">{t('listeningNone')}</option><option value="tts">{t('listeningTts')}</option><option value="recording">{t('listeningRecording')}</option></select></label>
    {prompt?.kind === 'recording' && <>
      <label>{t('listeningBind')}<select disabled={disabled} value={prompt.audioId ?? ''} onChange={event => {
        const selected = recordings.find(row => row.id === event.target.value)
        change({ ...prompt, audioId: selected?.id, sha256: selected?.sha256 })
      }}><option value="">{t('choose')}</option>{recordings.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      {reviewed && <label>{t('listeningSegment')}<select disabled={disabled} value={reviewed.segments.find(row => row.start === prompt.startSeconds && row.end === prompt.endSeconds)?.id ?? ''} onChange={event => {
        const segment = reviewed.segments.find(row => row.id === event.target.value)
        change({ ...prompt, startSeconds: segment?.start, endSeconds: segment?.end })
      }}><option value="">{t('listeningWhole')}</option>{reviewed.segments.map(row => <option key={row.id} value={row.id}>{row.start}–{row.end}s · {row.text}</option>)}</select></label>}
      {(['startSeconds', 'endSeconds'] as const).map(field => <label key={field}>{t(field === 'startSeconds' ? 'listeningStart' : 'listeningEnd')}<input type="number" min={0} step={0.1} disabled={disabled} value={prompt[field] ?? ''} onChange={event => change({ ...prompt, [field]: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>)}
    </>}
    {error && <p role="alert">{error}</p>}
    {prompt && <><label>{t('listeningText')}<textarea disabled={disabled} maxLength={1200} value={prompt.text ?? ''} onChange={event => change({ ...prompt, text: event.target.value || undefined })} /></label><label><input type="checkbox" disabled={disabled} checked={prompt.showText} onChange={event => change({ ...prompt, showText: event.target.checked })} />{t('listeningShowText')}</label></>}
  </fieldset>
}
