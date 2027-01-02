/** One selection connects the shelf, whole-lesson reader and source-backed concept map. */
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PropsLocale, PropsRuntime, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import { Button, MarkdownText, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { KnowledgeBook, KnowledgeGeneration, KnowledgeConcept, KnowledgeLesson, KnowledgePage, KnowledgeLessonSelection } from '../../knowledge/schema.ts'
import type { StudentSessionId, TextbookPairing, Textbook, WorkbookPaperReply, WorkbookPaperRequest } from '../../types.ts'
import { knowledgeAddress, type KnowledgeResource } from '../resource.ts'
import { profileAddress } from '../profile-resource.ts'
import { NS, type Translate } from './copy.ts'
import { EnglishPlaylist } from '../english-playlist.tsx'
import type { LessonAudio } from '../../knowledge/audio-schema.ts'
import { LessonAudioPanel, type AudioActions } from './audio.tsx'
import { maskWorkedExampleSolutions, splitPageAnnotations } from './annotations.ts'
import { ChineseRubyText, hasConfirmedChinesePinyin, stripConfirmedChinesePinyin } from './chinese-ruby.tsx'
import { chineseGradeDefaults } from '../../chinese-wordbook/grade-band.ts'
import { englishGradeDefaults } from '../../vocabulary/grade-band.ts'
import { audioBelongsToLesson } from '../../knowledge/audio-schema.ts'
import { validVocabularyTerm } from '../../vocabulary/schema.ts'
import type { VocabularyActions } from '../vocabulary-actions.ts'
import { inferChineseWordCategory, validChineseTerm } from '../../chinese-wordbook/schema.ts'
import type { ChineseWordbookActions } from '../chinese-wordbook-actions.ts'
import { inferMathNotebookCategory, validMathNotebookTitle } from '../../math-notebook/schema.ts'
import type { MathNotebookActions } from '../math-notebook-actions.ts'
import { clearKnowledgeIntent, readKnowledgeIntent, requestKnowledgeSection, subscribeKnowledgeIntent } from '../knowledge-intent.ts'
import { useTextSpeaker, type SpeakEnglish } from '../english-speech.ts'
import { hasChineseText } from '../text-diff.ts'
import { PhonicsChips } from '../phonics-chips.tsx'
import { sameSessionList, selectStudentSessions, useLibraryWorkspace } from '../library-workspace.ts'
import type { TutoringSelection } from '../../tutoring/schema.ts'
import css from './library.module.css'
import { Workbooks, type WorkbookAction } from './workbooks.tsx'

export { useLibraryWorkspace }

type View = 'library' | 'catalog' | 'reading' | 'map' | 'workbook'
type Mode = 'read' | 'original'
type UseKnowledge = (address: string) => ResourceSnapshot<KnowledgeResource>
interface GenerationActions {
  create(source: StudentSessionId): Promise<StudentSessionId>
  submit(session: StudentSessionId, selection: KnowledgeGeneration, requestId: string): Promise<void>
  openCourse?(session: StudentSessionId, courseId: string): Promise<void>
}
interface ReadProps { workbook?: WorkbookAction | undefined; openWorkbookPaper?: ((sessionId: StudentSessionId, request: WorkbookPaperRequest) => Promise<WorkbookPaperReply>) | undefined; startTutoring?: ((sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>) | undefined; synthesizeSpeech?: SpeakEnglish | undefined; vocabulary?: VocabularyActions | undefined; chineseWordbook?: ChineseWordbookActions | undefined; mathNotebook?: MathNotebookActions | undefined; audioActions?: AudioActions | undefined; renderMistakes?: ((bookId: string, pageIds: string[]) => ReactNode) | undefined; generation?: GenerationActions | undefined; embedded?: boolean; learnerGrade?: string | undefined; sessionId: StudentSessionId; useResource: UseKnowledge; t: Translate; refresh: number; retry: () => void; startLesson?: ((sessionId: StudentSessionId, selection: KnowledgeLessonSelection, requestId: string) => Promise<void>) | undefined }
interface Selection { bookId: string; lessonId: string; conceptId?: string | undefined; pageId: string; mode: Mode; view: View; audioId?: string | undefined; focusSequence?: number | undefined }
const reviewed = (book: KnowledgeBook) => book.indexState === 'current' ? book.index : null
const conceptsFor = (book: KnowledgeBook, lessonId: string) => reviewed(book)?.concepts.filter(concept => concept.sources.some(source => source.lessonId === lessonId)) ?? []
const pageLabel = (page: KnowledgePage) => page.printedPage || String(page.position)

interface GroupedConceptSource {
  lessonId: string
  title: string
  primary: KnowledgeConcept['sources'][number]
  pages: Array<{ source: KnowledgeConcept['sources'][number]; label: string }>
}

/** Collapse concept source cites by lesson, keeping first-seen order and valid page labels. */
function groupConceptSources(book: KnowledgeBook, concept: KnowledgeConcept): GroupedConceptSource[] {
  const methods = reviewed(book)
  const groups = new Map<string, GroupedConceptSource>()
  for (const source of concept.sources) {
    const page = book.pages.find(item => item.id === source.pageId)
    if (!page) continue
    const title = methods?.lessons.find(item => item.id === source.lessonId)?.title ?? ''
    const existing = groups.get(source.lessonId)
    if (existing) {
      if (!existing.pages.some(item => item.source.pageId === source.pageId)) existing.pages.push({ source, label: pageLabel(page) })
      continue
    }
    groups.set(source.lessonId, { lessonId: source.lessonId, title, primary: source, pages: [{ source, label: pageLabel(page) }] })
  }
  return [...groups.values()]
}

function Loading({ t }: { t: Translate }) { return <div className={css.loading} aria-busy="true" aria-label={t('loading')}><span className={css.spinner} /></div> }
function Failure({ t, retry, message }: { t: Translate; retry: () => void; message?: string | undefined }) { return <div className={css.notice} role="alert"><span>{message ?? t('failed')}</span><Button variant="outline" size="sm" onClick={retry}>{t('retry')}</Button></div> }

function SourceImage({ bookId, page, cover = false, ...props }: ReadProps & { bookId: string; page: KnowledgePage; cover?: boolean }) {
  const image = props.useResource(knowledgeAddress(props.sessionId, { kind: 'image', bookId, pageId: page.id, revision: page.revision, image: 'original', index: 0 }, props.refresh))
  if (image.status === 'failed') return cover ? <span>{props.t('original')}</span> : <Failure {...props} message={image.failure?.message} />
  return image.value?.kind === 'image' ? <img className={cover ? undefined : css.original} src={`data:${image.value.mediaType};base64,${image.value.data}`} alt={`${props.t('original')} · ${pageLabel(page)}`} /> : <Loading t={props.t} />
}

/** Remove only importer metadata; retain later subheadings and all source text. */
export function readingText(markdown: string, first: boolean, subjectOrEnglish: boolean | 'english' | 'chinese' | 'math' | 'other' = false) {
  let text = markdown.replace(/\n---\s*\n+印刷页码：[^\n]*\s*$/u, '')
  const heading = /^# ([^\n]*)\n+/u.exec(text)
  if (heading && (first || heading[1]!.includes('（续）'))) text = text.slice(heading[0].length)
  else if (heading) text = text.replace(/^# /u, '## ')
  return splitPageAnnotations(text, subjectOrEnglish)
}

/** Expand a selected term to the sentence that contains it for source evidence. */
function sentenceAround(text: string, term: string): string | undefined {
  const normalized = text.normalize('NFKC').replace(/\s+/gu, ' ')
  const at = normalized.toLocaleLowerCase().indexOf(term.toLocaleLowerCase())
  if (at < 0) return
  let start = at, end = at + term.length
  while (start > 0 && !/[.!?。！？\n]/u.test(normalized[start - 1]!)) start--
  while (end < normalized.length && !/[.!?。！？\n]/u.test(normalized[end]!)) end++
  return normalized.slice(start, Math.min(end + 1, normalized.length)).trim().slice(0, 500)
}

function ReadingPage({ bookId, page, first, book, lesson, maskSolutions = false, rubyMode = 'ruby', ...props }: ReadProps & { bookId: string; page: KnowledgePage; first: boolean; book: KnowledgeBook; lesson?: KnowledgeLesson | undefined; maskSolutions?: boolean; rubyMode?: 'ruby' | 'plain' }) {
  const resource = props.useResource(knowledgeAddress(props.sessionId, { kind: 'page', bookId, pageId: page.id, revision: page.revision }, props.refresh))
  const value = resource.value?.kind === 'page' ? resource.value : undefined
  const english = book.book.subject === 'english', chinese = book.book.subject === 'chinese', math = book.book.subject === 'math'
  const body = readingText(value?.markdown ?? '', first, book.book.subject), hasRuby = chinese && hasConfirmedChinesePinyin(body.text)
  const masked = math && maskSolutions ? maskWorkedExampleSolutions(body.text) : undefined
  const mdProps = { omitHtml: true, labels: { code: { copyLabel: props.t('copy'), copiedLabel: props.t('copied') }, footnotes: props.t('source') }, pathImages: { resolve: (path: string) => value?.images?.[path] } }
  const [captured, setCaptured] = useState<string | undefined>(undefined), [wordMessage, setWordMessage] = useState(''), [wordBusy, setWordBusy] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const speech = useTextSpeaker(props.synthesizeSpeech ? (request, signal) => props.synthesizeSpeech!(props.sessionId, request, signal) : undefined)
  const canSpeak = (text: string) => (english && text.length >= 1 && text.length <= 160 && /[a-z]/iu.test(text)) || (chinese && text.length >= 1 && text.length <= 30 && hasChineseText(text))
  const canSelectMath = (text: string) => math && text.length >= 2 && text.length <= 80 && validMathNotebookTitle(text)
  const hasSource = !!lesson?.id && !!page.contentSha256 && !!value?.markdown
  function syncSelection(clearWhenEmpty: boolean) {
    if (!english && !chinese && !math) return
    const sel = window.getSelection(), container = sectionRef.current
    if (!sel || !sel.rangeCount) { if (clearWhenEmpty) setCaptured(undefined); return }
    if (container && sel.anchorNode && !container.contains(sel.anchorNode)) return
    const selection = sel.toString().trim()
    if (canSpeak(selection) || canSelectMath(selection)) { setWordMessage(''); setCaptured(selection) }
    else { if (clearWhenEmpty) setWordMessage(''); setCaptured(undefined) }
  }
  useEffect(() => {
    if (!english && !chinese && !math) return
    const onSelectionChange = () => syncSelection(false)
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [english, chinese, math])
  async function captureToNotebook(text: string, dispatch: (baseSource: { bookId: string; pageId: string; lessonId: string; contentSha256: string; indexSha256?: string }, excerpt?: string) => Promise<void>, okKey: Parameters<Translate>[0], errKey: Parameters<Translate>[0]) {
    if (!lesson?.id || !page.contentSha256) return
    setWordBusy(true); setWordMessage('')
    try {
      const baseSource = { bookId: book.book.id, pageId: page.id, lessonId: lesson.id, contentSha256: page.contentSha256, ...(book.indexState === 'current' && book.index ? { indexSha256: book.index.review.candidateSha256 } : {}) }
      await dispatch(baseSource, sentenceAround(value?.markdown ?? '', text))
      setWordMessage(props.t(okKey)); setCaptured(undefined); window.getSelection()?.removeAllRanges()
    } catch (reason) { setWordMessage(reason instanceof Error ? reason.message : props.t(errKey)) }
    finally { setWordBusy(false) }
  }
  const addWord = (term: string) => props.vocabulary && captureToNotebook(term, async (src, sentence) => { await props.vocabulary!.command(props.sessionId, { action: 'add', requestId: crypto.randomUUID(), term, source: { ...src, ...(sentence ? { sentence } : {}) } }) }, 'wordAdded', 'wordFailed')
  const addChineseWord = (term: string) => props.chineseWordbook && captureToNotebook(term, async (src, sentence) => { await props.chineseWordbook!.command(props.sessionId, { action: 'add', requestId: crypto.randomUUID(), term, category: inferChineseWordCategory(term), source: { ...src, ...(sentence ? { sentence } : {}) } }) }, 'chineseWordAdded', 'chineseWordFailed')
  const addMathEntry = (title: string) => props.mathNotebook && captureToNotebook(title, async (src, excerpt) => { await props.mathNotebook!.command(props.sessionId, { action: 'add', requestId: crypto.randomUUID(), title: title.slice(0, 80), category: inferMathNotebookCategory(excerpt ?? title), expression: excerpt ?? title, source: { ...src, ...(excerpt ? { excerpt } : {}) } }) }, 'mathNoteAdded', 'mathNoteFailed')
  return <section ref={sectionRef} aria-label={`${props.t('page')} ${pageLabel(page)}`} onMouseUp={() => syncSelection(true)} onKeyUp={() => syncSelection(true)}>
    {resource.status === 'failed' && <Failure {...props} message={resource.failure?.message} />}
    {!value ? resource.status !== 'failed' && <Loading t={props.t} /> : !value.markdown ? <p className={css.notice}>{props.t('noText')}</p> : <>
      {hasRuby && rubyMode === 'ruby' ? <ChineseRubyText text={body.text} showPinyin resolveImage={mdProps.pathImages.resolve} /> : <MarkdownText text={hasRuby && rubyMode === 'plain' ? stripConfirmedChinesePinyin(body.text) : masked ? masked.masked : body.text} {...mdProps} />}
      {masked && masked.hiddenCount > 0 && <details className={css.annotations}><summary>{props.t('mathHiddenSolutions').replace('{n}', String(masked.hiddenCount))}</summary><MarkdownText text={masked.hidden.join('\n\n---\n\n')} {...mdProps} /></details>}
      {captured && <div className={css.wordCapture} onMouseDown={e => e.preventDefault()} role="region" aria-label={props.t(math ? 'mathNoteAdd' : chinese ? 'chineseWordAdd' : 'wordAdd')}><strong>{captured}</strong>{english && <PhonicsChips term={captured} t={props.t} />}{(english || chinese) && ([false, true] as const).map(slow => <Button key={String(slow)} size="sm" variant="outline" aria-pressed={speech.playingKey === captured + slow} onClick={() => void speech.speak(captured + slow, captured, { slow, language: chinese ? 'zh' : 'en' })}>{props.t(speech.playingKey === captured + slow ? 'speechStop' : slow ? 'speechSlow' : 'speechRead')}</Button>)}{hasSource && props.vocabulary && english && validVocabularyTerm(captured) && <Button size="sm" variant="primary" disabled={wordBusy} onClick={() => void addWord(captured)}>{props.t('wordAdd')}</Button>}{hasSource && props.chineseWordbook && chinese && validChineseTerm(captured) && <Button size="sm" variant="primary" disabled={wordBusy} onClick={() => void addChineseWord(captured)}>{props.t('chineseWordAdd')}</Button>}{hasSource && props.mathNotebook && math && validMathNotebookTitle(captured) && <Button size="sm" variant="primary" disabled={wordBusy} onClick={() => void addMathEntry(captured)}>{props.t('mathNoteAdd')}</Button>}<Button size="sm" variant="ghost" disabled={wordBusy} onClick={() => setCaptured(undefined)}>{props.t('wordCaptureClose')}</Button></div>}
      {speech.error && <p role="alert">{props.t('speechFailed')}</p>}
      {wordMessage && <p role="status" className={css.note}>{wordMessage}</p>}
      {body.annotation && <details className={css.annotations}><summary>{props.t(math ? 'mathAnnotations' : chinese && !body.annotation.startsWith('\n## 原页注音\n') ? 'chineseAnnotations' : 'pronunciation')} · {pageLabel(page)}</summary><MarkdownText text={body.annotation} {...mdProps} /></details>}
    </>}
  </section>
}

interface BookProps extends ReadProps { books: KnowledgeBook[]; book: KnowledgeBook; lesson?: KnowledgeLesson | undefined; concept?: KnowledgeConcept | undefined; selection: Selection; select: (next: Selection) => void }

function chooseLesson(props: BookProps, lesson: KnowledgeLesson, view = props.selection.view) {
  props.select({ bookId: props.book.book.id, lessonId: lesson.id, conceptId: conceptsFor(props.book, lesson.id)[0]?.id, pageId: lesson.pageIds[0]!, mode: 'read', view })
}
function chooseConcept(props: BookProps, concept: KnowledgeConcept, view = props.selection.view) {
  const source = concept.sources.find(source => source.lessonId === props.lesson?.id) ?? concept.sources[0]!
  props.select({ bookId: props.book.book.id, lessonId: source.lessonId, conceptId: concept.id, pageId: source.pageId, mode: 'read', view })
}
function sourceSelection(props: BookProps, source: KnowledgeConcept['sources'][number], mode: Mode) {
  props.select({ ...props.selection, lessonId: source.lessonId, pageId: source.pageId, mode, view: 'reading' })
}

function UnitGroups({ lessons, activeLesson, className, renderLesson, unitHeader, t }: {
  lessons: readonly KnowledgeLesson[]; activeLesson?: KnowledgeLesson | undefined; className?: string
  renderLesson: (item: KnowledgeLesson) => ReactNode; unitHeader?: (unit: string) => ReactNode; t: Translate
}) {
  const chapters = lessons.filter(item => !item.supplemental)
  const supplements = lessons.filter(item => item.supplemental)
  return <>
    {[...new Set(chapters.map(item => item.unit))].map(unit => <details key={unit} className={className} open={unit === activeLesson?.unit}>
      <summary>{unit}</summary>{unitHeader?.(unit)}{chapters.filter(item => item.unit === unit).map(renderLesson)}
    </details>)}
    {supplements.length > 0 && <details className={className} open={activeLesson?.supplemental}><summary>{t('supplements')}</summary>{supplements.map(renderLesson)}</details>}
  </>
}

function Outline(props: BookProps) {
  const { book, lesson, t } = props
  return <aside className={css.outline}>
    <nav className={css.tree} aria-label={t('catalog')}>
      <p className={css.eyebrow}>{t('catalog')}</p>
      <UnitGroups lessons={reviewed(book)?.lessons ?? []} activeLesson={lesson} className={css.unit} t={t} renderLesson={item => (
        <button key={item.id} className={css.treeItem} aria-current={lesson?.id === item.id ? 'true' : undefined} onClick={() => chooseLesson(props, item)}>{item.title}</button>
      )} />
    </nav>
  </aside>
}

function Reader(props: BookProps) {
  const { book, lesson, selection, select, t } = props
  const [roleplayBusy, setRoleplayBusy] = useState(false), [roleplayError, setRoleplayError] = useState('')
  const chineseDefaults = chineseGradeDefaults(props.learnerGrade), englishDefaults = englishGradeDefaults(props.learnerGrade)
  const english = book.book.subject === 'english', chinese = book.book.subject === 'chinese', math = book.book.subject === 'math'
  const [spacious, setSpacious] = useState(chinese ? chineseDefaults.defaultSpaciousLayout : english ? englishDefaults.defaultSpaciousLayout : false)
  const [rubyMode, setRubyMode] = useState<'ruby' | 'plain'>(chineseDefaults.defaultShowRubyPinyin ? 'ruby' : 'plain')
  useEffect(() => {
    if (chinese) { setSpacious(chineseDefaults.defaultSpaciousLayout); setRubyMode(chineseDefaults.defaultShowRubyPinyin ? 'ruby' : 'plain') }
    else if (english) setSpacious(englishDefaults.defaultSpaciousLayout)
  }, [book.book.subject, chineseDefaults.band, englishDefaults.band])
  const [maskSolutions, setMaskSolutions] = useState(() => { try { return window.localStorage.getItem('dsh-study:math-mask-solutions') === '1' } catch { return false } })
  const pages = lesson ? lesson.pageIds.flatMap(id => book.pages.filter(p => p.id === id)) : book.pages
  const source = pages.find(p => p.id === selection.pageId) ?? pages[0]
  const lessons = reviewed(book)?.lessons.filter(item => item.supplemental === lesson?.supplemental) ?? []
  const index = lessons.findIndex(item => item.id === lesson?.id)
  const canRead = !!lesson || !!source?.hasContent, mode = canRead ? selection.mode : 'original', readingPages = lesson ? pages : source ? [source] : []
  const toggleMaskSolutions = () => setMaskSolutions(v => { const next = !v; try { window.localStorage.setItem('dsh-study:math-mask-solutions', next ? '1' : '0') } catch {} return next })
  const launch = (sel: TutoringSelection) => { setRoleplayBusy(true); setRoleplayError(''); void props.startTutoring!(props.sessionId, sel, crypto.randomUUID()).catch(reason => setRoleplayError(reason instanceof Error ? reason.message : t('startFailed'))).finally(() => setRoleplayBusy(false)) }
  const lessonBase = lesson && book.index ? { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 } : undefined
  const tutoringButtons: Array<{ key: string; label: Parameters<Translate>[0]; selection: TutoringSelection }> = lessonBase ? [
    ...(english || chinese ? [
      { key: 'script', label: (chinese ? 'chineseRoleplayScript' : 'roleplayScript') as Parameters<Translate>[0], selection: { kind: 'roleplay' as const, mode: 'script' as const, ...lessonBase } },
      { key: 'blind', label: (chinese ? 'chineseRoleplayBlind' : 'roleplayBlind') as Parameters<Translate>[0], selection: { kind: 'roleplay' as const, mode: 'blind' as const, ...lessonBase } },
      { key: 'recitation', label: (chinese ? 'chineseRecite' : 'englishRecite') as Parameters<Translate>[0], selection: { kind: 'recitation' as const, ...lessonBase } },
      { key: 'writing', label: (chinese ? 'chineseWriting' : 'englishWriting') as Parameters<Translate>[0], selection: { kind: 'writing' as const, ...lessonBase } },
    ] : []),
    ...(math ? [
      { key: 'math-example', label: 'mathExampleStep' as const, selection: { kind: 'math-example' as const, ...lessonBase } },
      { key: 'math-variant', label: 'mathVariantPractice' as const, selection: { kind: 'math-variant' as const, ...lessonBase } },
    ] : []),
    { key: 'lesson-explainer', label: 'lessonExplainer' as const, selection: { kind: 'lesson-explainer' as const, ...lessonBase } },
  ] : []
  return <article className={css.reader} aria-label={lesson?.title ?? book.book.title}>
    <header className={css.readerHead}><div>{lesson && <p className={css.eyebrow}>{lesson.unit}</p>}<h2>{lesson?.title ?? book.book.title}</h2></div>
      <div className={css.readerActions}>{(english || chinese || math) && <Button size="sm" variant={spacious ? 'primary' : 'outline'} aria-pressed={spacious} onClick={() => setSpacious(v => !v)}>{t('englishLayout')}</Button>}
        {chinese && <Button size="sm" variant={rubyMode === 'ruby' ? 'primary' : 'outline'} aria-pressed={rubyMode === 'ruby'} onClick={() => setRubyMode(v => v === 'ruby' ? 'plain' : 'ruby')}>{t(rubyMode === 'ruby' ? 'chineseRubyHide' : 'chineseRubyShow')}</Button>}
        {math && <Button size="sm" variant={maskSolutions ? 'primary' : 'outline'} aria-pressed={maskSolutions} onClick={toggleMaskSolutions}>{t('mathMaskSolutions')}</Button>}
        {canRead && <SegmentedControl id="knowledge-reader" label={t('mode')} value={mode} options={[{ value: 'read', label: t(lesson ? 'read' : 'pageText') }, { value: 'original', label: t('original') }]} onChange={mode => select({ ...selection, mode })} />}
      </div>
    </header>
    {(english || chinese || math) && props.startTutoring && lesson && !lesson.supplemental && book.book.enabled !== false && reviewed(book) && pages.length > 0 && pages.length <= 20 && pages.every(p => p.status === 'confirmed' && p.hasContent) && <div className={css.readerActions}>{tutoringButtons.map(btn => <Button key={btn.key} size="sm" variant="outline" disabled={roleplayBusy} onClick={() => launch(btn.selection)}>{t(btn.label)}</Button>)}</div>}
    {roleplayError && <p role="alert">{roleplayError}</p>}
    {lesson && <div className={css.lessonNav}><Button variant="outline" size="sm" disabled={index <= 0} onClick={() => chooseLesson(props, lessons[index - 1]!)}>{t('previousLesson')}</Button><span className={css.note}>{index + 1} / {lessons.length} {t('lessons')}</span><Button variant="outline" size="sm" disabled={index >= lessons.length - 1} onClick={() => chooseLesson(props, lessons[index + 1]!)}>{t('nextLesson')}</Button></div>}
    {lesson && <LessonAudioPanel key={`${book.book.id}:${lesson.id}`} {...props} lesson={lesson} actions={props.audioActions} focusAudioId={props.selection.audioId} focusSequence={props.selection.focusSequence} />}
    <div className={css.pageBody} {...(canRead ? { role: 'tabpanel', id: `knowledge-reader-${mode}-panel`, 'aria-labelledby': `knowledge-reader-${mode}` } : {})}>
      {source && (!lesson || mode === 'original') && <label className={css.sourceSelect}>{t('sourcePages')}<select value={source.id} onChange={e => select({ ...selection, pageId: e.target.value })}>{pages.map(p => <option key={p.id} value={p.id}>{t('page')} {pageLabel(p)}</option>)}</select></label>}
      {!source && <p className={css.note}>{t('noPages')}</p>}
      {source && mode === 'original' && <SourceImage key={`${book.book.id}:${source.id}:${source.revision}`} {...props} bookId={book.book.id} page={source} />}
      {mode === 'read' && <>
        <div className={css.markdown + (spacious ? ' ' + css.englishText : '')}>{readingPages.map((p, idx) => <ReadingPage key={`${book.book.id}:${p.id}:${p.revision}`} {...props} book={book} {...(lesson ? { lesson } : {})} bookId={book.book.id} page={p} first={!!lesson && idx === 0} maskSolutions={maskSolutions} rubyMode={rubyMode} />)}</div>
        {lesson && <div className={css.sourceFooter}><span>{t('sourcePages')}</span>{pages.map(p => <button key={p.id} onClick={() => select({ ...selection, pageId: p.id, mode: 'original' })}>{pageLabel(p)}</button>)}</div>}
      </>}
    </div>
    {props.renderMistakes && <details className={css.sourceFooter}><summary>{t('mistakes')}</summary>{props.renderMistakes(book.book.id, pages.map(p => p.id))}</details>}
  </article>
}

function Inspector(props: BookProps) {
  const { book, lesson, concept, t, selection, select } = props
  const concepts = reviewed(book)?.concepts ?? []
  return <aside className={css.inspector}>
    {lesson && !lesson.supplemental && <StartLesson key={`${props.sessionId}:${book.book.id}:${lesson.id}:${book.index?.review.candidateSha256}`} {...props} lesson={lesson} />}
    <section aria-label={t('associated')}>
      {lesson && !lesson.supplemental && <GenerateLearning key={JSON.stringify([props.sessionId, book.book.id, book.index?.review.candidateSha256, lesson.id])} {...props} target={{ lessonId: lesson.id }} label={lesson.title} />}
      {lesson && <ChapterCourses {...props} chapterId={lesson.id} />}
      <div className={css.pageConcepts}><p className={css.eyebrow}>{t('associated')}</p>{conceptsFor(book, lesson?.id ?? '').map(item => <Button key={item.id} size="sm" variant={concept?.id === item.id ? 'primary' : 'outline'} onClick={() => chooseConcept(props, item)}>{item.name}</Button>)}</div>
    </section>
    {concept && selection.view === 'reading' && <Button variant="outline" className={css.mapAction} onClick={() => select({ ...selection, view: 'map' })}>{t('exploreMap')} →</Button>}
    {!concept ? <p className={css.note}>{t('noAssociation')}</p> : <div className={css.knowledgeDetail}>
      <p className={css.eyebrow}>{t('selected')}</p><h2>{concept.name}</h2>
      <div className={css.detailGroup}><h3>{t('definition')}</h3><p>{concept.definition}</p></div>
      <div className={css.example}><h3>{t('example')}</h3><p>{concept.example}</p></div>
      <div className={css.detailGroup}><h3>{t('relations')}</h3><p className={css.note}>{t('basis')} · {concept.foundation}</p>{concept.related.map(id => concepts.find(item => item.id === id)!).map(item => <button key={item.id} className={css.relation} onClick={() => chooseConcept(props, item)}>{item.name}<span aria-hidden="true">↗</span></button>)}</div>
      {groupConceptSources(book, concept).map(group => <div className={css.sourceCard} key={group.lessonId}><strong>{group.title}</strong><Button variant="outline" size="sm" onClick={() => sourceSelection(props, group.primary, 'read')}>{t('viewSource')}</Button>{group.pages.map(page => <button key={page.source.pageId} className={css.relation} onClick={() => sourceSelection(props, page.source, 'original')}>{t('original')} · {page.label}</button>)}</div>)}
      <p className={css.note}>{t('associationNote')}</p>
    </div>}
  </aside>
}

function ChapterCourses({ book, chapterId, generation, sessionId, t }: ReadProps & { book: KnowledgeBook; chapterId: string }) {
  const [pending, setPending] = useState(false), [error, setError] = useState('')
  const courses = book.courses?.filter(course => course.chapterId === chapterId) ?? []
  if (!courses.length) return null
  return <div><h3>{t('existingCourses')}</h3>{courses.map(course => <Button key={course.id} variant="outline" disabled={pending || course.state !== 'ready' || !generation?.openCourse} onClick={() => { setPending(true); setError(''); void generation!.openCourse!(sessionId, course.id).catch(reason => setError(reason instanceof Error ? reason.message : t('startFailed'))).finally(() => setPending(false)) }}>{course.title}</Button>)}{error && <p role="alert">{error}</p>}</div>
}

function GenerateLearning({ book, target, label, sessionId, generation, t }: ReadProps & { book: KnowledgeBook; target: KnowledgeGeneration['target']; label: string }) {
  const [requirement, setRequirement] = useState('')
  const [excluded, setExcluded] = useState<string[]>([])
  const [excludedAudio, setExcludedAudio] = useState<string[]>([])
  const attempts = useRef<Partial<Record<KnowledgeGeneration['mode'], { id: string; session?: StudentSessionId }>>>({})
  const busy = useRef(false)
  const [pending, setPending] = useState<KnowledgeGeneration['mode'] | undefined>(undefined)
  const [error, setError] = useState('')
  const index = reviewed(book)
  if (!generation || !index) return null
  const pages = book.pages.filter(page => index.lessons.some(lesson => !lesson.supplemental && ('unit' in target ? lesson.unit === target.unit : lesson.id === target.lessonId) && lesson.pageIds.includes(page.id)))
  const pageIds = pages.map(page => page.id).filter(id => !excluded.includes(id))
  const audio = (book.audio ?? []).filter(item => index.lessons.some(lesson => ('unit' in target ? lesson.unit === target.unit : lesson.id === target.lessonId) && audioBelongsToLesson(item, lesson)))
  const audioIds = audio.filter(item => !excludedAudio.includes(item.id)).map(item => item.id)
  async function start(mode: KnowledgeGeneration['mode']) {
    if (busy.current || !generation || !index) return
    busy.current = true
    setPending(mode)
    setError('')
    const attempt = attempts.current[mode] ??= { id: crypto.randomUUID() }
    try {
      attempt.session ??= await generation.create(sessionId)
      await generation.submit(attempt.session, { bookId: book.book.id, indexSha256: index.review.candidateSha256, target, mode, audioIds, ...(excluded.length ? { pageIds } : {}), ...(requirement.trim() ? { requirement: requirement.trim() } : {}) }, attempt.id)
      delete attempts.current[mode]
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('startFailed'))
    } finally {
      busy.current = false
      setPending(undefined)
    }
  }
  return <div className={css.generate + ' ' + css.generateCard} role="group" aria-label={label}>
    <strong>{t('generateCourseTitle')}</strong>
    <small>{'unit' in target ? t('thisUnit') : t('thisChapter')} · {t('generateCourseHelp')}</small>
    <details><summary>{t('selectPages')}</summary>{pages.map(page => <label key={page.id}><input type="checkbox" checked={!excluded.includes(page.id)} onChange={event => setExcluded(previous => event.target.checked ? previous.filter(id => id !== page.id) : [...previous, page.id])} />{page.printedPage ?? page.position}</label>)}</details>
    {!!audio.length && <fieldset disabled={!!pending}><legend>{t('audioSelection')}</legend>{audio.map(item => <label key={item.id}><input type="checkbox" checked={audioIds.includes(item.id)} onChange={event => setExcludedAudio(previous => event.target.checked ? previous.filter(id => id !== item.id) : [...previous, item.id])} />{item.title}</label>)}</fieldset>}
    <input maxLength={2000} aria-label={t('teachingRequest')} placeholder={t('teachingRequest')} value={requirement} onChange={event => setRequirement(event.target.value)} />
    <Button size="sm" variant="outline" disabled={!!pending || !pageIds.length || audioIds.length > 3} onClick={() => void start('course')}>{t(pending ? 'starting' : 'course')}</Button>
    {error && <small role="alert">{error}</small>}
  </div>
}

function StartLesson({ book, lesson, sessionId, startLesson, t }: BookProps & { lesson: KnowledgeLesson }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef<string | null>(null)
  const busy = useRef(false)
  const available = !!startLesson && book.indexState === 'current' && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))
  async function start() {
    if (!available || busy.current) return
    busy.current = true; setPending(true); setError('')
    requestId.current ??= crypto.randomUUID()
    try { await startLesson!(sessionId, { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index!.review.candidateSha256 }, requestId.current) }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('startFailed')) }
    finally { busy.current = false; setPending(false) }
  }
  return <div className={css.detailGroup}><Button variant="primary" disabled={!available || pending} onClick={() => { void start() }}>{t(pending ? 'starting' : 'startLesson')}</Button>
    <p className={css.note}>{available ? t('startLessonHelp') : t(startLesson ? 'proofreadFirst' : 'learningSessionRequired')}</p>
    {error && <p role="alert">{error}</p>}
  </div>
}

function ConceptMap(props: BookProps) {
  const { book, lesson, concept, t } = props
  return <section className={css.lessonMap} aria-label={t('knowledgeMap')}><header><p className={css.eyebrow}>{lesson?.unit}</p><h2>{lesson?.title}</h2><p className={css.note}>{t('lessonMapHelp')}</p></header>
    {!concept ? <div className={css.emptyMap}><p>{t('noAssociation')}</p><Button variant="outline" onClick={() => props.select({ ...props.selection, view: 'reading' })}>{t('viewLesson')}</Button></div> : <div className={css.graphArea}><div className={css.graph}>
      <div className={css.graphFoundation}><span>{t('basis')}</span><h3>{concept.foundation}</h3></div><div className={css.connector} aria-hidden="true" />
      <div className={css.graphCenter}><p>{t('knowledge')}</p><h2>{concept.name}</h2><p>{concept.definition}</p></div>
      {concept.related.length > 0 && <><div className={css.connector} aria-hidden="true" /><div className={css.graphBranches}>{concept.related.map(id => reviewed(book)!.concepts.find(item => item.id === id)!).map(item => <button key={item.id} onClick={() => chooseConcept(props, item)}><span>{t('related')}</span><h3>{item.name}</h3><span aria-hidden="true">↗</span></button>)}</div></>}
      {groupConceptSources(book, concept).map(group => <button key={group.lessonId} className={css.graphSource} onClick={() => sourceSelection(props, group.primary, 'read')}><span>{t('linkedLessons')}</span><strong>{group.title}</strong><span>{group.pages.length ? `${t('page')} ${group.pages.map(page => page.label).join('、')} · ` : ''}{t('viewLesson')} →</span></button>)}
    </div><p className={css.note}>{t('associationNote')}</p></div>}
  </section>
}

function Shelf(props: BookProps) {
  const { t } = props
  const states = { current: 'indexPublished', missing: 'indexMissing', stale: 'indexStale', unreviewed: 'indexUnreviewed', invalid: 'indexInvalid' } as const
  const pendingAudio = props.books.flatMap(item => {
    const idx = reviewed(item)
    if (!idx) return []
    return (item.audio ?? []).flatMap(recording => {
      const state = item.transcripts?.[recording.id]?.state ?? 'none'
      if (state === 'reviewed') return []
      const matched = idx.lessons.find(row => row.id === recording.lessonId)
      return matched ? [{ book: item, lesson: matched, recording, state }] : []
    })
  })
  return <section aria-label={t('books')}>
    {!props.embedded && <div className={css.shelfHeading}><h2>{t('books')}</h2><span className={css.note}>{t('shelfCaption')}</span></div>}
    {pendingAudio.length > 0 && <details className={css.playlistBox}>
      <summary>{t('pendingAudioTitle').replace('{n}', String(pendingAudio.length))}</summary>
      <p className={css.note}>{t('pendingAudioHelp')}</p>
      {pendingAudio.map(item => <div key={`${item.book.book.id}:${item.recording.id}`} className={css.audioControls}>
        <span>{item.book.book.title} · {item.lesson.title} · {item.recording.title}</span>
        <small className={css.note}>{t(item.state === 'draft' ? 'audioTranscriptDraft' : item.state === 'stale' ? 'audioTranscriptStale' : 'audioTranscriptMissing')}</small>
        <Button size="sm" variant="outline" onClick={() => props.select({ bookId: item.book.book.id, lessonId: item.lesson.id, conceptId: conceptsFor(item.book, item.lesson.id)[0]?.id, pageId: item.lesson.pageIds[0]!, mode: 'read', view: 'reading', audioId: item.recording.id })}>{t('pendingAudioOpen')}</Button>
      </div>)}
    </details>}
    <div className={css.shelf}>{props.books.map(item => {
      const { book } = item
      const chapters = reviewed(item)?.lessons.filter(chapter => !chapter.supplemental)
      const confirmed = item.pages.filter(page => page.status === 'confirmed' && page.hasContent).length
      const total = Math.max(book.expectedPages ?? 0, item.pages.length)
      const percent = total ? Math.floor(confirmed / total * 100) : 0
      const pending = item.pages.filter(page => page.status === 'review').length
      return <article key={book.id} className={css.bookCard} data-subject={book.subject} aria-label={book.title}>
        <div className={css.bookCardTop}>
          <span className={css.miniBook} data-subject={book.subject} aria-hidden="true"><strong>{t(book.subject)}</strong></span>
          <div className={css.bookMeta}>
            <div className={css.bookHeading}><h3>{book.title}</h3><span className={css.bookStatus} data-ready={item.indexState === 'current' && !pending}>{pending ? t('pendingPages').replace('{n}', String(pending)) : t(states[item.indexState])}</span></div>
            <p className={css.note}>{chapters ? new Set(chapters.map(item => item.unit)).size + ' ' + t('unitCount') + ' · ' + chapters.length + ' ' + t('lessons') : t('sourceArchive') + ' · ' + t(states[item.indexState])}</p>
          </div>
        </div>
        <div className={css.bookProgress}>
          <div className={css.progress} role="progressbar" aria-label={t('proofreading') + ' · ' + book.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: percent + '%' }} /></div>
          <div className={css.progressLabel}><span>{t('confirmedPages').replace('{confirmed}', String(confirmed)).replace('{total}', String(total))}</span><span>{percent}%</span></div>
        </div>
        <div className={css.bookActions}>
          <Button size="sm" variant="primary" aria-label={book.title} onClick={() => props.select(initialSelection(item, 'reading'))}>{t('openBook')}</Button>
          {props.workbook && chapters?.length && book.subject !== 'other' ? <Button size="sm" variant="outline" onClick={() => props.select(initialSelection(item, 'workbook'))}>{t('practiceBook')}</Button> : null}
        </div>
      </article>
    })}</div>
    {!props.books.length && <p className={css.notice}>{t('searchEmpty')}</p>}
    <p className={css.shelfFootnote}>{t('shelfFootnote')}</p>
  </section>
}

/** Bridge the native resource subscription into the player's cancellable byte reader. */
function BookPlaylist(props: BookProps) {
  const [opened, setOpened] = useState(false)
  const [read, setRead] = useState<{ recording: LessonAudio; signal: AbortSignal; resolve(value: { mediaType: string; data: string }): void; reject(reason: unknown): void }>()
  const resource = props.useResource(read && !read.signal.aborted ? knowledgeAddress(props.sessionId, { kind: 'audio', bookId: props.book.book.id, audioId: read.recording.id, sha256: read.recording.sha256 }, props.refresh) : '')
  useEffect(() => {
    if (!read || read.signal.aborted) return
    if (resource.value?.kind === 'audio') { read.resolve(resource.value); setRead(undefined) }
    else if (resource.status === 'failed') { read.reject(resource.failure); setRead(undefined) }
  }, [resource, read])
  const chinese = props.book.book.subject === 'chinese', lessons = reviewed(props.book)?.lessons ?? []
  const matchLesson = (recording: LessonAudio) => lessons.find(item => item.pageIds.some(pageId => recording.pageIds.includes(pageId)))
  const canStartListening = (recording: LessonAudio) => Boolean(props.startTutoring && props.book.index && props.book.indexState === 'current' && props.book.book.enabled !== false && props.book.transcripts?.[recording.id]?.state === 'reviewed' && matchLesson(recording))
  return <details className={css.playlistBox} onToggle={e => setOpened(e.currentTarget.open)}><summary>{props.t(chinese ? 'chinesePlaylistTitle' : 'playlistTitle')}</summary>
    {opened && <EnglishPlaylist key={props.book.book.id} storageKey={`dsh-study:playlist-speed:${props.book.book.id}`} recordings={props.book.audio ?? []} groupLabelOf={r => matchLesson(r)?.title} canJumpListening={canStartListening} onJumpListening={recording => {
      const matched = matchLesson(recording)
      if (matched && props.startTutoring && props.book.index) void props.startTutoring(props.sessionId, { kind: 'audio', bookId: props.book.book.id, lessonId: matched.id, indexSha256: props.book.index.review.candidateSha256, audioId: recording.id, sha256: recording.sha256 }, crypto.randomUUID())
    }} titleKey={chinese ? 'chinesePlaylistTitle' : 'playlistTitle'} disclaimerKey={chinese ? 'chinesePlaylistDisclaimer' : 'playlistDisclaimer'} t={props.t} loadAudio={(recording, signal) => new Promise((resolve, reject) => {
      setRead({ recording, signal, resolve, reject })
      signal.addEventListener('abort', () => { reject(new Error('aborted')); setRead(prev => prev?.signal === signal ? undefined : prev) }, { once: true })
    })} />}
  </details>
}

function BookCatalog(props: BookProps) {
  const { book, lesson, t } = props
  const index = reviewed(book)
  if (!index) return <Button variant="outline" onClick={() => props.select({ ...props.selection, view: 'reading', mode: 'original' })}>{t('sourceArchive')}</Button>
  return <section aria-label={t('catalog')}><h2>{book.book.title}</h2>
    {(book.book.subject === 'english' || book.book.subject === 'chinese') && !!book.audio?.length && <BookPlaylist key={book.book.id} {...props} />}
    <div className={css.directory}>
      <UnitGroups lessons={index.lessons} activeLesson={lesson} t={t}
        unitHeader={unit => <GenerateLearning key={book.index!.review.candidateSha256} {...props} book={book} target={{ unit }} label={unit} />}
        renderLesson={item => <button key={item.id} className={css.lessonRow} onClick={() => chooseLesson(props, item, 'reading')}>
          <span>{item.title}</span><span className={css.note}>{conceptsFor(book, item.id).map(concept => concept.name).join(' · ')}</span><span aria-hidden="true">→</span>
        </button>} />
    </div>
    {index.concepts.length > 0 && <details className={css.foldedConcepts}><summary>{t('bookConcepts')} · {index.concepts.length}</summary>
      <div className={css.topicStrip}>{index.concepts.map(item => <Button key={item.id} variant="outline" onClick={() => chooseConcept(props, item, 'map')}>{item.name}</Button>)}</div>
    </details>}
  </section>
}

function initialSelection(book: KnowledgeBook, view: View = 'library'): Selection {
  const index = reviewed(book), lesson = index?.lessons.find(item => !item.supplemental) ?? index?.lessons[0]
  return { bookId: book.book.id, lessonId: lesson?.id ?? '', conceptId: lesson && conceptsFor(book, lesson.id)[0]?.id, pageId: lesson?.pageIds[0] ?? book.pages[0]?.id ?? '', mode: 'read', view }
}

/** Tested independently of DSH's shell; all reads still use the native resource seat. */
export function KnowledgeContent(props: ReadProps & { books: KnowledgeBook[]; focus?: { bookId: string; lessonId: string; audioId?: string | undefined; workbook?: boolean; sequence?: number } | undefined; navigation?: { value: Selection | undefined; select(value: Selection): void } }) {
  const { books, t } = props
  const [localSelection, setLocalSelection] = useState<Selection>(() => initialSelection(books[0]!))
  const stored = props.navigation ? props.navigation.value ?? initialSelection(books[0]!) : localSelection
  const top = useRef<HTMLDivElement>(null)
  const appliedFocus = useRef('')
  const select = (next: Selection) => {
    if (props.navigation) props.navigation.select(next)
    else setLocalSelection(next)
    if (next.view !== stored.view || next.bookId !== stored.bookId || next.lessonId !== stored.lessonId) {
      top.current?.focus({ preventScroll: true })
      top.current?.scrollIntoView?.({ block: 'start' })
    }
  }
  useEffect(() => {
    if (!props.focus) return
    const key = `${props.focus.sequence ?? 0}:${props.focus.bookId}:${props.focus.lessonId}:${props.focus.audioId ?? ''}`
    if (appliedFocus.current === key) return
    const target = books.find(item => item.book.id === props.focus!.bookId)
    const targetLesson = target ? reviewed(target)?.lessons.find(item => item.id === props.focus!.lessonId) : undefined
    if (!target || !targetLesson) return
    appliedFocus.current = key
    select({ bookId: target.book.id, lessonId: targetLesson.id, conceptId: conceptsFor(target, targetLesson.id)[0]?.id, pageId: targetLesson.pageIds[0]!, mode: 'read', view: props.focus.workbook && props.workbook ? 'workbook' : 'reading', ...(props.focus.audioId ? { audioId: props.focus.audioId, focusSequence: props.focus.sequence } : {}) })
  }, [props.focus, books])
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState<'all' | 'chinese' | 'math' | 'english'>('all')
  const filtered = books.filter(item => subject === 'all' || item.book.subject === subject)
  const book = books.find(item => item.book.id === stored.bookId) ?? books[0]!
  const selection = book.book.id === stored.bookId ? stored : initialSelection(book)
  const lesson = reviewed(book)?.lessons.find(item => item.id === selection.lessonId) ?? reviewed(book)?.lessons.find(item => !item.supplemental)
  const concept = conceptsFor(book, lesson?.id ?? '').find(item => item.id === selection.conceptId) ?? conceptsFor(book, lesson?.id ?? '')[0]
  const context: BookProps = { ...props, book, lesson, concept, selection, select }
  const text = query.trim().toLocaleLowerCase()
  const matches = (value: string) => value.toLocaleLowerCase().includes(text)
  const results = text ? filtered.flatMap(item => {
    const base = { ...context, book: item }
    return [
      ...(matches(item.book.title) ? [{ id: `book:${item.book.id}`, label: item.book.title, open: () => select(initialSelection(item, 'reading')) }] : []),
      ...(reviewed(item)?.lessons.filter(lesson => matches(`${lesson.title} ${lesson.unit}`)).map(lesson => ({ id: `${item.book.id}:${lesson.id}`, label: `${item.book.title} · ${lesson.unit} · ${lesson.title}`, open: () => chooseLesson(base, lesson, 'reading') })) ?? []),
      ...(item.audio?.filter(recording => matches(`${recording.title} ${recording.description}`)).flatMap(recording => { const lesson = reviewed(item)?.lessons.find(lesson => lesson.id === recording.lessonId); return lesson ? [{ id: `${item.book.id}:audio:${recording.id}`, label: `${item.book.title} · ${recording.title}`, open: () => chooseLesson(base, lesson, 'reading') }] : [] }) ?? []),
      ...(reviewed(item)?.concepts.filter(concept => matches(`${concept.name} ${concept.definition}`)).map(concept => ({ id: `${item.book.id}:concept:${concept.id}`, label: `${item.book.title} · ${concept.name}`, open: () => chooseConcept(base, concept, 'map') })) ?? []),
    ]
  }) : []
  const inLesson = selection.view === 'reading' || selection.view === 'map' || selection.view === 'workbook'
  return <div ref={top} tabIndex={-1}>
    {!props.embedded && <header className={css.heading}><h1>{t('title')}</h1></header>}
    <div className={css.toolbar}><label className={css.search}><input type="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={event => setQuery(event.target.value)} /></label>
      <div className={css.subjectFilters} role="group" aria-label={t('subjectFilter')}>
        {(['all', 'chinese', 'math', 'english'] as const).map(value => <Button key={value} size="sm" variant={subject === value ? 'primary' : 'outline'} aria-label={t('subjectFilter') + ': ' + t(value)} aria-pressed={subject === value} onClick={() => setSubject(value)}>{t(value)}</Button>)}
      </div>
      {props.embedded && <Button variant="outline" size="sm" onClick={props.retry}>{t('refresh')}</Button>}
    </div>
    {text ? <section className={css.searchResults} aria-label={t('searchResults')}><Button variant="outline" size="sm" onClick={() => setQuery('')}>{t('clear')}</Button>{results.length ? results.map(result => <button key={result.id} className={css.relation} onClick={() => { result.open(); setQuery('') }}>{result.label} →</button>) : <p>{t('searchEmpty')}</p>}</section> : <>
      {selection.view !== 'library' && <nav className={css.breadcrumb} aria-label={t('currentLocation')}>
        <button onClick={() => select({ ...selection, view: 'library' })}>{t('books')}</button>
        <span aria-hidden="true">/</span>{inLesson && lesson
          ? <><button onClick={() => select({ ...selection, view: 'catalog' })}>{book.book.title}</button><span aria-hidden="true">/</span><span aria-current="page">{lesson.title}</span></>
          : <span aria-current="page">{inLesson ? book.book.title : t('catalog')}</span>}
      </nav>}
      {selection.view !== 'library' && book.indexState !== 'current' && <p className={css.notice} role="status">{t(book.indexState)}</p>}
      {selection.view === 'library' && <Shelf {...context} books={filtered} />}
      {selection.view === 'catalog' && <BookCatalog key={book.book.id} {...context} />}
      {inLesson && <>
        {lesson && <div className={css.lessonViews}><SegmentedControl id="knowledge-lesson" label={t('libraryView')} value={selection.view}
          options={[{ value: 'reading', label: t('guidedReading') }, { value: 'map', label: t('knowledgeMap') }, ...(props.workbook && book.book.subject !== 'other' ? [{ value: 'workbook' as const, label: t('practiceBook') }] : [])]}
          onChange={view => select({ ...selection, view })} /></div>}
        <div className={css.workbench} {...(lesson ? { role: 'tabpanel', id: 'knowledge-lesson-' + selection.view + '-panel', 'aria-labelledby': 'knowledge-lesson-' + selection.view } : {})}>
          {lesson && <Outline {...context} />}
          {selection.view === 'workbook' && lesson && props.workbook
            ? <Workbooks key={JSON.stringify([props.sessionId, book.book.id, lesson.id])} books={[book]} workbook={props.workbook} openWorkbookPaper={props.openWorkbookPaper} sessionId={props.sessionId} t={t} lessonId={lesson.id} manage={() => requestKnowledgeSection('manage')} notify={props.audioActions?.notify}
                audio={book.book.subject === 'english' && <LessonAudioPanel {...context} lesson={lesson} actions={props.audioActions} focusAudioId={undefined} focusSequence={undefined} />}
                mistakes={props.renderMistakes?.(book.book.id,lesson.pageIds)} />
            : selection.view === 'map' && lesson ? <ConceptMap {...context} /> : <Reader {...context} />}
          {lesson && <Inspector {...context} />}
        </div>
      </>}
    </>}
  </div>
}

type ShelfOptions = { toggle: (book: Textbook) => Promise<void>; pair: () => Promise<TextbookPairing> }

function ManageShelf({ books, shelf, t, retry }: { books: KnowledgeBook[]; shelf: ShelfOptions; t: Translate; retry: () => void }) {
  const [pairing, setPairing] = useState<TextbookPairing | undefined>(undefined)
  useEffect(() => {
    if (!pairing) return
    const timer = window.setTimeout(() => setPairing(undefined), Math.max(0, pairing.expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [pairing])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function pair() {
    setBusy(true); setError(''); setPairing(undefined)
    try { setPairing(await shelf.pair()) } catch (reason) { setError(reason instanceof Error ? reason.message : t('failed')) }
    finally { setBusy(false) }
  }
  return <div className={css.management}>
    <section><h2>{t('phonePair')}</h2><p className={css.note}>{t('phoneHint')}</p>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void pair()}>{t(pairing ? 'renewQr' : 'makeQr')}</Button>
      {pairing && <><QRCodeSVG value={JSON.stringify(pairing)} title={t('phonePair')} size={240} marginSize={4} />
        <p className={css.note}>{t('qrExpiry')}</p><details><summary>{t('manualPair')}</summary><label>{t('pairInfo')}<textarea rows={4} readOnly value={JSON.stringify(pairing)} onFocus={event => event.target.select()} /></label></details></>}
      {error && <p role="alert">{error}</p>}
    </section>
    <details><summary>{t('enabledBooks')}</summary><p className={css.note}>{t('enabledHint')}</p>
      {books.map(({ book, pages }) => <label key={book.id}><input type="checkbox" checked={book.enabled !== false} disabled={busy} onChange={() => { setBusy(true); setError(''); void shelf.toggle(book).then(retry).catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))).finally(() => setBusy(false)) }} />
        {book.title}<small>{t('bookPages').replace('{n}', String(pages.length))}</small></label>)}
      <Button size="sm" variant="outline" onClick={retry}>{t('refresh')}</Button>
    </details>
  </div>
}

type Props = PropsRuntime<'main'> & PropsLocale<typeof NS> & PropsRenderSlots<'student.knowledge.tools' | 'student.mistakes'> & Pick<ReadProps, 'workbook' | 'openWorkbookPaper' | 'startTutoring' | 'startLesson' | 'embedded' | 'generation' | 'audioActions' | 'vocabulary' | 'chineseWordbook' | 'mathNotebook' | 'synthesizeSpeech'> & { shelf?: ShelfOptions; maintenance?: boolean; workspaceSessionId?: StudentSessionId }
export function KnowledgeLibrary({ t, workbook, openWorkbookPaper, useSessions, useResource, renderSlot, startTutoring, startLesson, generation, audioActions, vocabulary, chineseWordbook, mathNotebook, synthesizeSpeech, embedded, maintenance, workspaceSessionId, shelf }: Props) {
  const sessions = useSessions(selectStudentSessions, sameSessionList)
  const [focus, setFocus] = useState(() => readKnowledgeIntent())
  const focusedSession = (focus ? sessions.find(item => item.id === focus.sessionId)?.id : undefined) ?? workspaceSessionId
  const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions, focusedSession)
  const [refresh, setRefresh] = useState(0)
  const [manageView, setManageView] = useState<'books' | 'workbooks'>('books')
  const [navigation, setNavigation] = useState<{ workspace: string; value: Selection } | undefined>(undefined)
  useEffect(() => {
    const sync = () => {
      const next = readKnowledgeIntent()
      if (!next) return
      setFocus(next)
      clearKnowledgeIntent(next)
    }
    sync()
    return subscribeKnowledgeIntent(sync)
  }, [])
  const catalog = useResource<'student-knowledge'>(session ? knowledgeAddress(session.id, { kind: 'catalog' }, refresh) : '')
  const profile = useResource<'student-profile'>(session ? profileAddress(session.id, {}, refresh) : '')
  const learnerGrade = profile.value?.profile?.fields?.grade
  const books = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined
  const hiddenBookIds = useMemo(() => books?.filter(item => item.book.enabled === false).map(item => item.book.id) ?? [], [books])
  const activeBooks = books?.filter(item => item.book.enabled !== false)
  const retry = () => setRefresh(value => value + 1)
  const Container = embedded ? 'section' : 'main'
  return <Container className={embedded ? `${css.root} ${css.embedded} study-surface` : `${css.root} study-surface`} aria-label={t('title')}>
    {(!embedded || !books?.length) && <div className={css.workspace}>{!workspaceSessionId && <label>{t('workspace')}<select value={session?.cwd ?? ''} onChange={event => selectWorkspace(event.target.value)}>{workspaces.map(item => <option key={item.id} value={item.cwd}>{item.cwd}</option>)}</select></label>}<Button variant="outline" size="sm" onClick={retry}>{t('refresh')}</Button></div>}
    {!session ? <p>{t('noWorkspace')}</p> : <>
      {catalog.status === 'failed' && <Failure t={t} retry={retry} message={catalog.failure?.message} />}
      {!books || !activeBooks ? catalog.status !== 'failed' && <Loading t={t} /> : <><div hidden={!!shelf && maintenance}>{activeBooks.length ? <KnowledgeContent workbook={workbook} openWorkbookPaper={openWorkbookPaper} key={session.cwd} learnerGrade={learnerGrade} focus={focus} navigation={{ value: navigation && navigation.workspace === session.cwd ? navigation.value : undefined, select: value => setNavigation({ workspace: session.cwd!, value }) }} {...(embedded ? { embedded } : {})} books={activeBooks} renderMistakes={(bookId, pageIds) => renderSlot('student.mistakes', { sessionId: session.id, bookId, pageIds })} startTutoring={session.projectionValues?.agentPreset === 'student' ? startTutoring : undefined} generation={generation} audioActions={audioActions} vocabulary={vocabulary} chineseWordbook={chineseWordbook} mathNotebook={mathNotebook} synthesizeSpeech={synthesizeSpeech} useResource={useResource<'student-knowledge'>} {...{ sessionId: session.id, t, refresh, retry }} startLesson={session.projectionValues?.agentPreset === 'student' ? startLesson : undefined} /> : <section aria-label={t('books')}><h2>{t('books')}</h2><div className={css.notice}><span>{t(books.length ? 'noneEnabled' : 'empty')}</span>{embedded && <Button size="sm" variant="primary" onClick={() => requestKnowledgeSection('manage')}>{t('openManageBooks')}</Button>}</div></section>}</div>
</>}
      {maintenance && <div className={css.manageWrap}>
        {workbook && activeBooks && <div className={css.manageNav}>
          <SegmentedControl id="knowledge-manage-scope" label={t('wbManageScope')} value={manageView} onChange={setManageView}
            options={[{ value: 'books', label: t('wbManageBooks') }, { value: 'workbooks', label: t('wbManageWorkbooks') }]} />
        </div>}
        {manageView === 'workbooks' && workbook && activeBooks
          ? <Workbooks key={`workbooks:${session.id}`} sessionId={session.id} books={activeBooks} workbook={workbook} openWorkbookPaper={openWorkbookPaper} t={t} notify={audioActions?.notify} onRefresh={retry} />
          : <div key={`tools:${session.id}`}>{renderSlot('student.knowledge.tools', { sessionId: session.id, hiddenBookIds, pairing: shelf && books ? <ManageShelf key={session.cwd} books={books} shelf={shelf} t={t} retry={retry} /> : undefined })}</div>}
      </div>}
    </>}
  </Container>
}

/** Render the book shelf inside the knowledge main panel for the selected workspace. */
export function KnowledgeShelf(props: Props & { pairPhone: (id: StudentSessionId) => Promise<TextbookPairing>; setBookEnabled: (id: StudentSessionId, book: Textbook) => Promise<void> }) {
  return <KnowledgeLibrary {...props} shelf={{ toggle: book => props.setBookEnabled(props.workspaceSessionId!, book), pair: () => props.pairPhone(props.workspaceSessionId!) }} />
}
