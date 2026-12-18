import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** One selection connects the shelf, whole-lesson reader and source-backed concept map. */
import { isStudentTaskSession, isStudentTaskWorkspace } from "../../task-session.js";
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, MarkdownText, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { knowledgeAddress } from "../resource.js";
import { profileAddress } from "../profile-resource.js";
import { EnglishPlaylist } from "../english-playlist.js";
import { LessonAudioPanel } from "./audio.js";
import { maskWorkedExampleSolutions, splitPageAnnotations } from "./annotations.js";
import { ChineseRubyText, hasConfirmedChinesePinyin, stripConfirmedChinesePinyin } from "./chinese-ruby.js";
import { chineseGradeDefaults } from "../../chinese-wordbook/grade-band.js";
import { englishGradeDefaults } from "../../vocabulary/grade-band.js";
import { audioBelongsToLesson } from "../../knowledge/audio-schema.js";
import { validVocabularyTerm } from "../../vocabulary/schema.js";
import { inferChineseWordCategory, validChineseTerm } from "../../chinese-wordbook/schema.js";
import { inferMathNotebookCategory, validMathNotebookTitle } from "../../math-notebook/schema.js";
import { clearKnowledgeIntent, readKnowledgeIntent, requestKnowledgeSection, subscribeKnowledgeIntent } from "../knowledge-intent.js";
import { useTextSpeaker } from "../english-speech.js";
import { hasChineseText } from "../text-diff.js";
import { PhonicsChips } from "../phonics-chips.js";
import css from './library.module.css';
import { Workbooks } from "./workbooks.js";
const reviewed = (book) => book.indexState === 'current' ? book.index : null;
const conceptsFor = (book, lessonId) => reviewed(book)?.concepts.filter(concept => concept.sources.some(source => source.lessonId === lessonId)) ?? [];
const pageLabel = (page) => page.printedPage || String(page.position);
function Loading({ t }) { return _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('loading'), children: _jsx("span", { className: css.spinner }) }); }
function Failure({ t, retry, message }) { return _jsxs("div", { className: css.notice, role: "alert", children: [_jsx("span", { children: message ?? t('failed') }), _jsx(Button, { variant: "outline", size: "sm", onClick: retry, children: t('retry') })] }); }
function SourceImage({ bookId, page, cover = false, ...props }) {
    const image = props.useResource(knowledgeAddress(props.sessionId, { kind: 'image', bookId, pageId: page.id, revision: page.revision, image: 'original', index: 0 }, props.refresh));
    if (image.status === 'failed')
        return cover ? _jsx("span", { children: props.t('original') }) : _jsx(Failure, { ...props, message: image.failure?.message });
    return image.value?.kind === 'image' ? _jsx("img", { className: cover ? undefined : css.original, src: `data:${image.value.mediaType};base64,${image.value.data}`, alt: `${props.t('original')} · ${pageLabel(page)}` }) : _jsx(Loading, { t: props.t });
}
/** Remove only importer metadata; retain later subheadings and all source text. */
export function readingText(markdown, first, subjectOrEnglish = false) {
    let text = markdown.replace(/\n---\s*\n+印刷页码：[^\n]*\s*$/u, '');
    const heading = /^# ([^\n]*)\n+/u.exec(text);
    if (heading && (first || heading[1].includes('（续）')))
        text = text.slice(heading[0].length);
    else if (heading)
        text = text.replace(/^# /u, '## ');
    return splitPageAnnotations(text, subjectOrEnglish);
}
/** Expand a selected term to the sentence that contains it for source evidence. */
function sentenceAround(text, term) {
    const normalized = text.normalize('NFKC').replace(/\s+/gu, ' ');
    const at = normalized.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
    if (at < 0)
        return;
    let start = at, end = at + term.length;
    while (start > 0 && !/[.!?。！？\n]/u.test(normalized[start - 1]))
        start--;
    while (end < normalized.length && !/[.!?。！？\n]/u.test(normalized[end]))
        end++;
    return normalized.slice(start, Math.min(end + 1, normalized.length)).trim().slice(0, 500);
}
function ReadingPage({ bookId, page, first, book, lesson, maskSolutions = false, rubyMode = 'ruby', ...props }) {
    const resource = props.useResource(knowledgeAddress(props.sessionId, { kind: 'page', bookId, pageId: page.id, revision: page.revision }, props.refresh));
    const value = resource.value?.kind === 'page' ? resource.value : undefined;
    const labels = { code: { copyLabel: props.t('copy'), copiedLabel: props.t('copied') }, footnotes: props.t('source') };
    const english = book.book.subject === 'english';
    const chinese = book.book.subject === 'chinese';
    const math = book.book.subject === 'math';
    const body = readingText(value?.markdown ?? '', first, book.book.subject);
    const hasRuby = chinese && hasConfirmedChinesePinyin(body.text);
    const masked = math && maskSolutions ? maskWorkedExampleSolutions(body.text) : undefined;
    const images = { resolve: (path) => value?.images?.[path] };
    const [captured, setCaptured] = useState(undefined);
    const [wordMessage, setWordMessage] = useState('');
    const [wordBusy, setWordBusy] = useState(false);
    const sectionRef = useRef(null);
    const speech = useTextSpeaker(props.synthesizeSpeech ? (request, signal) => props.synthesizeSpeech(props.sessionId, request, signal) : undefined);
    const canSpeak = (text) => (english && text.length >= 1 && text.length <= 160 && /[a-z]/iu.test(text))
        || (chinese && text.length >= 1 && text.length <= 30 && hasChineseText(text));
    const canSelectMath = (text) => math && text.length >= 2 && text.length <= 80 && validMathNotebookTitle(text);
    const canCapture = !!props.vocabulary && english && !!lesson?.id && !!page.contentSha256 && !!value?.markdown;
    const canCaptureChinese = !!props.chineseWordbook && chinese && !!lesson?.id && !!page.contentSha256 && !!value?.markdown;
    const canCaptureMath = !!props.mathNotebook && math && !!lesson?.id && !!page.contentSha256 && !!value?.markdown;
    function selectWord() {
        if (!english && !chinese && !math)
            return;
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) {
            setCaptured(undefined);
            return;
        }
        const container = sectionRef.current;
        if (container && sel.anchorNode && !container.contains(sel.anchorNode))
            return;
        const selection = sel.toString().trim();
        setWordMessage('');
        setCaptured(canSpeak(selection) || canSelectMath(selection) ? selection : undefined);
    }
    useEffect(() => {
        if (!english && !chinese && !math)
            return;
        const onSelectionChange = () => {
            const sel = window.getSelection();
            const container = sectionRef.current;
            if (!sel || !sel.rangeCount || !container || !sel.anchorNode || !container.contains(sel.anchorNode))
                return;
            const selection = sel.toString().trim();
            if (canSpeak(selection) || canSelectMath(selection)) {
                setWordMessage('');
                setCaptured(selection);
            }
            else
                setCaptured(undefined);
        };
        document.addEventListener('selectionchange', onSelectionChange);
        return () => document.removeEventListener('selectionchange', onSelectionChange);
    }, [english, chinese, math]);
    async function addWord(term) {
        if (!props.vocabulary || !lesson?.id || !page.contentSha256)
            return;
        setWordBusy(true);
        setWordMessage('');
        try {
            const sentence = sentenceAround(value?.markdown ?? '', term);
            await props.vocabulary.command(props.sessionId, {
                action: 'add', requestId: crypto.randomUUID(), term,
                source: { bookId: book.book.id, pageId: page.id, lessonId: lesson.id, contentSha256: page.contentSha256, ...(book.indexState === 'current' && book.index ? { indexSha256: book.index.review.candidateSha256 } : {}), ...(sentence ? { sentence } : {}) },
            });
            setWordMessage(props.t('wordAdded'));
            setCaptured(undefined);
            window.getSelection()?.removeAllRanges();
        }
        catch (reason) {
            setWordMessage(reason instanceof Error ? reason.message : props.t('wordFailed'));
        }
        finally {
            setWordBusy(false);
        }
    }
    async function addChineseWord(term) {
        if (!props.chineseWordbook || !lesson?.id || !page.contentSha256)
            return;
        setWordBusy(true);
        setWordMessage('');
        try {
            const sentence = sentenceAround(value?.markdown ?? '', term);
            await props.chineseWordbook.command(props.sessionId, {
                action: 'add', requestId: crypto.randomUUID(), term, category: inferChineseWordCategory(term),
                source: { bookId: book.book.id, pageId: page.id, lessonId: lesson.id, contentSha256: page.contentSha256, ...(book.indexState === 'current' && book.index ? { indexSha256: book.index.review.candidateSha256 } : {}), ...(sentence ? { sentence } : {}) },
            });
            setWordMessage(props.t('chineseWordAdded'));
            setCaptured(undefined);
            window.getSelection()?.removeAllRanges();
        }
        catch (reason) {
            setWordMessage(reason instanceof Error ? reason.message : props.t('chineseWordFailed'));
        }
        finally {
            setWordBusy(false);
        }
    }
    async function addMathEntry(title) {
        if (!props.mathNotebook || !lesson?.id || !page.contentSha256)
            return;
        setWordBusy(true);
        setWordMessage('');
        try {
            const sourceExcerpt = sentenceAround(value?.markdown ?? '', title);
            await props.mathNotebook.command(props.sessionId, {
                action: 'add', requestId: crypto.randomUUID(), title: title.slice(0, 80), category: inferMathNotebookCategory(sourceExcerpt ?? title), expression: sourceExcerpt ?? title,
                source: { bookId: book.book.id, pageId: page.id, lessonId: lesson.id, contentSha256: page.contentSha256, ...(book.indexState === 'current' && book.index ? { indexSha256: book.index.review.candidateSha256 } : {}), ...(sourceExcerpt ? { excerpt: sourceExcerpt } : {}) },
            });
            setWordMessage(props.t('mathNoteAdded'));
            setCaptured(undefined);
            window.getSelection()?.removeAllRanges();
        }
        catch (reason) {
            setWordMessage(reason instanceof Error ? reason.message : props.t('mathNoteFailed'));
        }
        finally {
            setWordBusy(false);
        }
    }
    return _jsxs("section", { ref: sectionRef, "aria-label": `${props.t('page')} ${pageLabel(page)}`, onMouseUp: selectWord, onKeyUp: selectWord, children: [resource.status === 'failed' && _jsx(Failure, { ...props, message: resource.failure?.message }), !value ? resource.status !== 'failed' && _jsx(Loading, { t: props.t }) : !value.markdown ? _jsx("p", { className: css.notice, children: props.t('noText') }) : _jsxs(_Fragment, { children: [hasRuby && rubyMode === 'ruby'
                        ? _jsx(ChineseRubyText, { text: body.text, showPinyin: true, resolveImage: images.resolve })
                        : _jsx(MarkdownText, { text: hasRuby && rubyMode === 'plain' ? stripConfirmedChinesePinyin(body.text) : masked ? masked.masked : body.text, omitHtml: true, labels: labels, pathImages: images }), masked && masked.hiddenCount > 0 && _jsxs("details", { className: css.annotations, children: [_jsx("summary", { children: props.t('mathHiddenSolutions').replace('{n}', String(masked.hiddenCount)) }), _jsx(MarkdownText, { text: masked.hidden.join('\n\n---\n\n'), omitHtml: true, labels: labels, pathImages: images })] }), captured && _jsxs("div", { className: css.wordCapture, onMouseDown: event => event.preventDefault(), role: "region", "aria-label": props.t(math ? 'mathNoteAdd' : chinese ? 'chineseWordAdd' : 'wordAdd'), children: [_jsx("strong", { children: captured }), english && _jsx(PhonicsChips, { term: captured, t: props.t }), (english || chinese) && [false, true].map(slow => _jsx(Button, { size: "sm", variant: "outline", "aria-pressed": speech.playingKey === captured + slow, onClick: () => void speech.speak(captured + slow, captured, { slow, language: chinese ? 'zh' : 'en' }), children: props.t(speech.playingKey === captured + slow ? 'speechStop' : slow ? 'speechSlow' : 'speechRead') }, String(slow))), canCapture && validVocabularyTerm(captured) && _jsx(Button, { size: "sm", variant: "primary", disabled: wordBusy, onClick: () => void addWord(captured), children: props.t('wordAdd') }), canCaptureChinese && validChineseTerm(captured) && _jsx(Button, { size: "sm", variant: "primary", disabled: wordBusy, onClick: () => void addChineseWord(captured), children: props.t('chineseWordAdd') }), canCaptureMath && validMathNotebookTitle(captured) && _jsx(Button, { size: "sm", variant: "primary", disabled: wordBusy, onClick: () => void addMathEntry(captured), children: props.t('mathNoteAdd') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: wordBusy, onClick: () => setCaptured(undefined), children: props.t('wordCaptureClose') })] }), speech.error && _jsx("p", { role: "alert", children: props.t('speechFailed') }), wordMessage && _jsx("p", { role: "status", className: css.note, children: wordMessage }), body.annotation && _jsxs("details", { className: css.annotations, children: [_jsxs("summary", { children: [props.t(math ? 'mathAnnotations' : chinese && !body.annotation.startsWith('\n## 原页注音\n') ? 'chineseAnnotations' : 'pronunciation'), " \u00B7 ", pageLabel(page)] }), _jsx(MarkdownText, { text: body.annotation, omitHtml: true, labels: labels, pathImages: images })] })] })] });
}
function chooseLesson(props, lesson, view = props.selection.view) {
    props.select({ bookId: props.book.book.id, lessonId: lesson.id, conceptId: conceptsFor(props.book, lesson.id)[0]?.id, pageId: lesson.pageIds[0], mode: 'read', view });
}
function chooseConcept(props, concept, view = props.selection.view) {
    const source = concept.sources.find(source => source.lessonId === props.lesson?.id) ?? concept.sources[0];
    props.select({ bookId: props.book.book.id, lessonId: source.lessonId, conceptId: concept.id, pageId: source.pageId, mode: 'read', view });
}
function sourceSelection(props, source, mode) {
    props.select({ ...props.selection, lessonId: source.lessonId, pageId: source.pageId, mode, view: 'reading' });
}
function Outline(props) {
    const { book, lesson, t } = props;
    const lessons = reviewed(book)?.lessons ?? [];
    return _jsx("aside", { className: css.outline, children: _jsxs("nav", { className: css.tree, "aria-label": t('catalog'), children: [_jsx("p", { className: css.eyebrow, children: t('catalog') }), [...new Set(lessons.filter(item => !item.supplemental).map(item => item.unit))].map(unit => _jsxs("details", { className: css.unit, open: unit === lesson?.unit, children: [_jsx("summary", { children: unit }), lessons.filter(item => item.unit === unit && !item.supplemental).map(item => _jsx("button", { className: css.treeItem, "aria-current": lesson?.id === item.id ? 'true' : undefined, onClick: () => chooseLesson(props, item), children: item.title }, item.id))] }, unit)), lessons.some(item => item.supplemental) && _jsxs("details", { className: css.unit, open: lesson?.supplemental, children: [_jsx("summary", { children: t('supplements') }), lessons.filter(item => item.supplemental).map(item => _jsx("button", { className: css.treeItem, "aria-current": lesson?.id === item.id ? 'true' : undefined, onClick: () => chooseLesson(props, item), children: item.title }, item.id))] })] }) });
}
function Reader(props) {
    const { book, lesson, selection, select, t } = props;
    const [roleplayBusy, setRoleplayBusy] = useState(false), [roleplayError, setRoleplayError] = useState('');
    const chineseDefaults = chineseGradeDefaults(props.learnerGrade);
    const englishDefaults = englishGradeDefaults(props.learnerGrade);
    const [spacious, setSpacious] = useState(book.book.subject === 'chinese'
        ? chineseDefaults.defaultSpaciousLayout
        : book.book.subject === 'english'
            ? englishDefaults.defaultSpaciousLayout
            : false);
    const [rubyMode, setRubyMode] = useState(chineseDefaults.defaultShowRubyPinyin ? 'ruby' : 'plain');
    useEffect(() => {
        if (book.book.subject === 'chinese') {
            setSpacious(chineseDefaults.defaultSpaciousLayout);
            setRubyMode(chineseDefaults.defaultShowRubyPinyin ? 'ruby' : 'plain');
        }
        else if (book.book.subject === 'english') {
            setSpacious(englishDefaults.defaultSpaciousLayout);
        }
    }, [book.book.subject, chineseDefaults.band, englishDefaults.band]);
    const [maskSolutions, setMaskSolutions] = useState(() => {
        try {
            return window.localStorage.getItem('dsh-study:math-mask-solutions') === '1';
        }
        catch {
            return false;
        }
    });
    const english = book.book.subject === 'english';
    const chinese = book.book.subject === 'chinese';
    const math = book.book.subject === 'math';
    const pages = lesson ? lesson.pageIds.flatMap(id => book.pages.filter(page => page.id === id)) : book.pages;
    const source = pages.find(page => page.id === selection.pageId) ?? pages[0];
    const lessons = reviewed(book)?.lessons.filter(item => item.supplemental === lesson?.supplemental) ?? [];
    const index = lessons.findIndex(item => item.id === lesson?.id);
    const canRead = !!lesson || !!source?.hasContent;
    const mode = canRead ? selection.mode : 'original';
    const readingPages = lesson ? pages : source ? [source] : [];
    function toggleMaskSolutions() {
        setMaskSolutions(value => {
            const next = !value;
            try {
                window.localStorage.setItem('dsh-study:math-mask-solutions', next ? '1' : '0');
            }
            catch { /* ignore storage errors */ }
            return next;
        });
    }
    return _jsxs("article", { className: css.reader, "aria-label": lesson?.title ?? book.book.title, children: [_jsxs("header", { className: css.readerHead, children: [_jsxs("div", { children: [lesson && _jsx("p", { className: css.eyebrow, children: lesson.unit }), _jsx("h2", { children: lesson?.title ?? book.book.title })] }), _jsxs("div", { className: css.readerActions, children: [(english || chinese || math) && _jsx(Button, { size: "sm", variant: spacious ? 'primary' : 'outline', "aria-pressed": spacious, onClick: () => setSpacious(value => !value), children: t('englishLayout') }), chinese && _jsx(Button, { size: "sm", variant: rubyMode === 'ruby' ? 'primary' : 'outline', "aria-pressed": rubyMode === 'ruby', onClick: () => setRubyMode(value => value === 'ruby' ? 'plain' : 'ruby'), children: t(rubyMode === 'ruby' ? 'chineseRubyHide' : 'chineseRubyShow') }), math && _jsx(Button, { size: "sm", variant: maskSolutions ? 'primary' : 'outline', "aria-pressed": maskSolutions, onClick: toggleMaskSolutions, children: t('mathMaskSolutions') }), canRead && _jsx(SegmentedControl, { id: "knowledge-reader", label: t('mode'), value: mode, options: [{ value: 'read', label: t(lesson ? 'read' : 'pageText') }, { value: 'original', label: t('original') }], onChange: mode => select({ ...selection, mode }) })] })] }), (english || chinese || math) && props.startTutoring && lesson && !lesson.supplemental && book.book.enabled !== false && reviewed(book) && pages.length > 0 && pages.length <= 20 && pages.every(page => page.status === 'confirmed' && page.hasContent) && _jsxs("div", { className: css.readerActions, children: [(english || chinese) && ['script', 'blind'].map(mode => _jsx(Button, { size: "sm", variant: "outline", disabled: roleplayBusy, onClick: () => { setRoleplayBusy(true); setRoleplayError(''); void props.startTutoring(props.sessionId, { kind: 'roleplay', mode, bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 }, crypto.randomUUID()).catch(reason => setRoleplayError(reason instanceof Error ? reason.message : t('startFailed'))).finally(() => setRoleplayBusy(false)); }, children: t(chinese ? (mode === 'script' ? 'chineseRoleplayScript' : 'chineseRoleplayBlind') : (mode === 'script' ? 'roleplayScript' : 'roleplayBlind')) }, mode)), (english || chinese) && _jsx(Button, { size: "sm", variant: "outline", disabled: roleplayBusy, onClick: () => { setRoleplayBusy(true); setRoleplayError(''); void props.startTutoring(props.sessionId, { kind: 'recitation', bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 }, crypto.randomUUID()).catch(reason => setRoleplayError(reason instanceof Error ? reason.message : t('startFailed'))).finally(() => setRoleplayBusy(false)); }, children: t(chinese ? 'chineseRecite' : 'englishRecite') }), (english || chinese) && _jsx(Button, { size: "sm", variant: "outline", disabled: roleplayBusy, onClick: () => { setRoleplayBusy(true); setRoleplayError(''); void props.startTutoring(props.sessionId, { kind: 'writing', bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 }, crypto.randomUUID()).catch(reason => setRoleplayError(reason instanceof Error ? reason.message : t('startFailed'))).finally(() => setRoleplayBusy(false)); }, children: t(chinese ? 'chineseWriting' : 'englishWriting') }), math && _jsx(Button, { size: "sm", variant: "outline", disabled: roleplayBusy, onClick: () => { setRoleplayBusy(true); setRoleplayError(''); void props.startTutoring(props.sessionId, { kind: 'math-example', bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 }, crypto.randomUUID()).catch(reason => setRoleplayError(reason instanceof Error ? reason.message : t('startFailed'))).finally(() => setRoleplayBusy(false)); }, children: t('mathExampleStep') }), math && _jsx(Button, { size: "sm", variant: "outline", disabled: roleplayBusy, onClick: () => { setRoleplayBusy(true); setRoleplayError(''); void props.startTutoring(props.sessionId, { kind: 'math-variant', bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 }, crypto.randomUUID()).catch(reason => setRoleplayError(reason instanceof Error ? reason.message : t('startFailed'))).finally(() => setRoleplayBusy(false)); }, children: t('mathVariantPractice') })] }), roleplayError && _jsx("p", { role: "alert", children: roleplayError }), lesson && _jsxs("div", { className: css.lessonNav, children: [_jsx(Button, { variant: "outline", size: "sm", disabled: index <= 0, onClick: () => chooseLesson(props, lessons[index - 1]), children: t('previousLesson') }), _jsxs("span", { className: css.note, children: [index + 1, " / ", lessons.length, " ", t('lessons')] }), _jsx(Button, { variant: "outline", size: "sm", disabled: index >= lessons.length - 1, onClick: () => chooseLesson(props, lessons[index + 1]), children: t('nextLesson') })] }), lesson && _jsx(LessonAudioPanel, { ...props, lesson: lesson, actions: props.audioActions, focusAudioId: props.selection.audioId, focusSequence: props.selection.focusSequence }, `${book.book.id}:${lesson.id}`), _jsxs("div", { className: css.pageBody, ...(canRead ? { role: 'tabpanel', id: `knowledge-reader-${mode}-panel`, 'aria-labelledby': `knowledge-reader-${mode}` } : {}), children: [source && (!lesson || mode === 'original') && _jsxs("label", { className: css.sourceSelect, children: [t('sourcePages'), _jsx("select", { value: source.id, onChange: event => select({ ...selection, pageId: event.target.value }), children: pages.map(page => _jsxs("option", { value: page.id, children: [t('page'), " ", pageLabel(page)] }, page.id)) })] }), !source && _jsx("p", { className: css.note, children: t('noPages') }), source && mode === 'original' && _jsx(SourceImage, { ...props, bookId: book.book.id, page: source }, `${book.book.id}:${source.id}:${source.revision}`), mode === 'read' && _jsxs(_Fragment, { children: [_jsx("div", { className: css.markdown + (spacious ? ' ' + css.englishText : ''), children: readingPages.map((page, index) => _jsx(ReadingPage, { ...props, book: book, ...(lesson ? { lesson } : {}), bookId: book.book.id, page: page, first: !!lesson && index === 0, maskSolutions: maskSolutions, rubyMode: rubyMode }, `${book.book.id}:${page.id}:${page.revision}`)) }), lesson && _jsxs("div", { className: css.sourceFooter, children: [_jsx("span", { children: t('sourcePages') }), pages.map(page => _jsx("button", { onClick: () => select({ ...selection, pageId: page.id, mode: 'original' }), children: pageLabel(page) }, page.id))] })] })] }), props.renderMistakes && _jsxs("details", { className: css.sourceFooter, children: [_jsx("summary", { children: t('mistakes') }), props.renderMistakes(book.book.id, pages.map(p => p.id))] })] });
}
function Inspector(props) {
    const { book, lesson, concept, t, selection, select } = props;
    const concepts = reviewed(book)?.concepts ?? [];
    return _jsxs("aside", { className: css.inspector, children: [lesson && !lesson.supplemental && _jsx(StartLesson, { ...props, lesson: lesson }, `${props.sessionId}:${book.book.id}:${lesson.id}:${book.index?.review.candidateSha256}`), _jsxs("section", { "aria-label": t('associated'), children: [lesson && !lesson.supplemental && _jsx(GenerateLearning, { ...props, target: { lessonId: lesson.id }, label: lesson.title }, JSON.stringify([props.sessionId, book.book.id, book.index?.review.candidateSha256, lesson.id])), lesson && _jsx(ChapterCourses, { ...props, chapterId: lesson.id }), _jsxs("div", { className: css.pageConcepts, children: [_jsx("p", { className: css.eyebrow, children: t('associated') }), conceptsFor(book, lesson?.id ?? '').map(item => _jsx(Button, { size: "sm", variant: concept?.id === item.id ? 'primary' : 'outline', onClick: () => chooseConcept(props, item), children: item.name }, item.id))] })] }), concept && selection.view === 'reading' && _jsxs(Button, { variant: "outline", className: css.mapAction, onClick: () => select({ ...selection, view: 'map' }), children: [t('exploreMap'), " \u2192"] }), !concept ? _jsx("p", { className: css.note, children: t('noAssociation') }) : _jsxs("div", { className: css.knowledgeDetail, children: [_jsx("p", { className: css.eyebrow, children: t('selected') }), _jsx("h2", { children: concept.name }), _jsxs("div", { className: css.detailGroup, children: [_jsx("h3", { children: t('definition') }), _jsx("p", { children: concept.definition })] }), _jsxs("div", { className: css.example, children: [_jsx("h3", { children: t('example') }), _jsx("p", { children: concept.example })] }), _jsxs("div", { className: css.detailGroup, children: [_jsx("h3", { children: t('relations') }), _jsxs("p", { className: css.note, children: [t('basis'), " \u00B7 ", concept.foundation] }), concept.related.map(id => concepts.find(item => item.id === id)).map(item => _jsxs("button", { className: css.relation, onClick: () => chooseConcept(props, item), children: [item.name, _jsx("span", { "aria-hidden": "true", children: "\u2197" })] }, item.id))] }), concept.sources.map(source => _jsxs("div", { className: css.sourceCard, children: [_jsx("strong", { children: reviewed(book)?.lessons.find(item => item.id === source.lessonId)?.title }), _jsx(Button, { variant: "outline", size: "sm", onClick: () => sourceSelection(props, source, 'read'), children: t('viewSource') }), _jsxs("button", { className: css.relation, onClick: () => sourceSelection(props, source, 'original'), children: [t('original'), " \u00B7 ", pageLabel(book.pages.find(item => item.id === source.pageId))] })] }, `${source.lessonId}:${source.pageId}`)), _jsx("p", { className: css.note, children: t('associationNote') })] })] });
}
function ChapterCourses({ book, chapterId, generation, sessionId, t }) {
    const [pending, setPending] = useState(false), [error, setError] = useState('');
    const courses = book.courses?.filter(course => course.chapterId === chapterId) ?? [];
    if (!courses.length)
        return null;
    return _jsxs("div", { children: [_jsx("h3", { children: t('existingCourses') }), courses.map(course => _jsx(Button, { variant: "outline", disabled: pending || course.state !== 'ready' || !generation?.openCourse, onClick: () => { setPending(true); setError(''); void generation.openCourse(sessionId, course.id).catch(reason => setError(reason instanceof Error ? reason.message : t('startFailed'))).finally(() => setPending(false)); }, children: course.title }, course.id)), error && _jsx("p", { role: "alert", children: error })] });
}
function GenerateLearning({ book, target, label, sessionId, generation, t }) {
    const [requirement, setRequirement] = useState('');
    const [excluded, setExcluded] = useState([]);
    const [excludedAudio, setExcludedAudio] = useState([]);
    const attempts = useRef({});
    const busy = useRef(false);
    const [pending, setPending] = useState(undefined);
    const [error, setError] = useState('');
    const index = reviewed(book);
    if (!generation || !index)
        return null;
    const pages = book.pages.filter(page => index.lessons.some(lesson => !lesson.supplemental && ('unit' in target ? lesson.unit === target.unit : lesson.id === target.lessonId) && lesson.pageIds.includes(page.id)));
    const pageIds = pages.map(page => page.id).filter(id => !excluded.includes(id));
    const audio = (book.audio ?? []).filter(item => index.lessons.some(lesson => ('unit' in target ? lesson.unit === target.unit : lesson.id === target.lessonId) && audioBelongsToLesson(item, lesson)));
    const audioIds = audio.filter(item => !excludedAudio.includes(item.id)).map(item => item.id);
    async function start(mode) {
        if (busy.current || !generation || !index)
            return;
        busy.current = true;
        setPending(mode);
        setError('');
        const attempt = attempts.current[mode] ??= { id: crypto.randomUUID() };
        try {
            attempt.session ??= await generation.create(sessionId);
            await generation.submit(attempt.session, { bookId: book.book.id, indexSha256: index.review.candidateSha256, target, mode, audioIds, ...(excluded.length ? { pageIds } : {}), ...(requirement.trim() ? { requirement: requirement.trim() } : {}) }, attempt.id);
            delete attempts.current[mode];
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('startFailed'));
        }
        finally {
            busy.current = false;
            setPending(undefined);
        }
    }
    return _jsxs("div", { className: css.generate + ' ' + css.generateCard, role: "group", "aria-label": label, children: [_jsx("strong", { children: t('generateCourseTitle') }), _jsxs("small", { children: ['unit' in target ? t('thisUnit') : t('thisChapter'), " \u00B7 ", t('generateCourseHelp')] }), _jsxs("details", { children: [_jsx("summary", { children: t('selectPages') }), pages.map(page => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: !excluded.includes(page.id), onChange: event => setExcluded(previous => event.target.checked ? previous.filter(id => id !== page.id) : [...previous, page.id]) }), page.printedPage ?? page.position] }, page.id))] }), !!audio.length && _jsxs("fieldset", { disabled: !!pending, children: [_jsx("legend", { children: t('audioSelection') }), audio.map(item => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: audioIds.includes(item.id), onChange: event => setExcludedAudio(previous => event.target.checked ? previous.filter(id => id !== item.id) : [...previous, item.id]) }), item.title] }, item.id))] }), _jsx("input", { maxLength: 2000, "aria-label": t('teachingRequest'), placeholder: t('teachingRequest'), value: requirement, onChange: event => setRequirement(event.target.value) }), _jsx(Button, { size: "sm", variant: "outline", disabled: !!pending || !pageIds.length || audioIds.length > 3, onClick: () => void start('course'), children: t(pending ? 'starting' : 'course') }), error && _jsx("small", { role: "alert", children: error })] });
}
function StartLesson({ book, lesson, sessionId, startLesson, t }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const requestId = useRef(null);
    const busy = useRef(false);
    const available = !!startLesson && book.indexState === 'current' && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent));
    async function start() {
        if (!available || busy.current)
            return;
        busy.current = true;
        setPending(true);
        setError('');
        requestId.current ??= crypto.randomUUID();
        try {
            await startLesson(sessionId, { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 }, requestId.current);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('startFailed'));
        }
        finally {
            busy.current = false;
            setPending(false);
        }
    }
    return _jsxs("div", { className: css.detailGroup, children: [_jsx(Button, { variant: "primary", disabled: !available || pending, onClick: () => { void start(); }, children: t(pending ? 'starting' : 'startLesson') }), _jsx("p", { className: css.note, children: available ? t('startLessonHelp') : t(startLesson ? 'proofreadFirst' : 'learningSessionRequired') }), error && _jsx("p", { role: "alert", children: error })] });
}
function ConceptMap(props) {
    const { book, lesson, concept, t } = props;
    return _jsxs("section", { className: css.lessonMap, "aria-label": t('knowledgeMap'), children: [_jsxs("header", { children: [_jsx("p", { className: css.eyebrow, children: lesson?.unit }), _jsx("h2", { children: lesson?.title }), _jsx("p", { className: css.note, children: t('lessonMapHelp') })] }), !concept ? _jsxs("div", { className: css.emptyMap, children: [_jsx("p", { children: t('noAssociation') }), _jsx(Button, { variant: "outline", onClick: () => props.select({ ...props.selection, view: 'reading' }), children: t('viewLesson') })] }) : _jsxs("div", { className: css.graphArea, children: [_jsxs("div", { className: css.graph, children: [_jsxs("div", { className: css.graphFoundation, children: [_jsx("span", { children: t('basis') }), _jsx("h3", { children: concept.foundation })] }), _jsx("div", { className: css.connector, "aria-hidden": "true" }), _jsxs("div", { className: css.graphCenter, children: [_jsx("p", { children: t('knowledge') }), _jsx("h2", { children: concept.name }), _jsx("p", { children: concept.definition })] }), concept.related.length > 0 && _jsxs(_Fragment, { children: [_jsx("div", { className: css.connector, "aria-hidden": "true" }), _jsx("div", { className: css.graphBranches, children: concept.related.map(id => reviewed(book).concepts.find(item => item.id === id)).map(item => _jsxs("button", { onClick: () => chooseConcept(props, item), children: [_jsx("span", { children: t('related') }), _jsx("h3", { children: item.name }), _jsx("span", { "aria-hidden": "true", children: "\u2197" })] }, item.id)) })] }), concept.sources.map(source => _jsxs("button", { className: css.graphSource, onClick: () => sourceSelection(props, source, 'read'), children: [_jsx("span", { children: t('linkedLessons') }), _jsx("strong", { children: reviewed(book)?.lessons.find(item => item.id === source.lessonId)?.title }), _jsxs("span", { children: [t('viewLesson'), " \u2192"] })] }, `${source.lessonId}:${source.pageId}`))] }), _jsx("p", { className: css.note, children: t('associationNote') })] })] });
}
function Shelf(props) {
    const { t } = props;
    const states = { current: 'indexPublished', missing: 'indexMissing', stale: 'indexStale', unreviewed: 'indexUnreviewed', invalid: 'indexInvalid' };
    const pendingAudio = props.books.flatMap(item => {
        const idx = reviewed(item);
        if (!idx)
            return [];
        return (item.audio ?? []).flatMap(recording => {
            const state = item.transcripts?.[recording.id]?.state ?? 'none';
            if (state === 'reviewed')
                return [];
            const matched = idx.lessons.find(row => row.id === recording.lessonId);
            return matched ? [{ book: item, lesson: matched, recording, state }] : [];
        });
    });
    return _jsxs("section", { "aria-label": t('books'), children: [!props.embedded && _jsxs("div", { className: css.shelfHeading, children: [_jsx("h2", { children: t('books') }), _jsx("span", { className: css.note, children: t('shelfCaption') })] }), pendingAudio.length > 0 && _jsxs("details", { className: css.playlistBox, children: [_jsx("summary", { children: t('pendingAudioTitle').replace('{n}', String(pendingAudio.length)) }), _jsx("p", { className: css.note, children: t('pendingAudioHelp') }), pendingAudio.map(item => _jsxs("div", { className: css.audioControls, children: [_jsxs("span", { children: [item.book.book.title, " \u00B7 ", item.lesson.title, " \u00B7 ", item.recording.title] }), _jsx("small", { className: css.note, children: t(item.state === 'draft' ? 'audioTranscriptDraft' : item.state === 'stale' ? 'audioTranscriptStale' : 'audioTranscriptMissing') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => props.select({ bookId: item.book.book.id, lessonId: item.lesson.id, conceptId: conceptsFor(item.book, item.lesson.id)[0]?.id, pageId: item.lesson.pageIds[0], mode: 'read', view: 'reading', audioId: item.recording.id }), children: t('pendingAudioOpen') })] }, `${item.book.book.id}:${item.recording.id}`))] }), _jsx("div", { className: css.shelf, children: props.books.map(item => {
                    const { book } = item;
                    const chapters = reviewed(item)?.lessons.filter(chapter => !chapter.supplemental);
                    const confirmed = item.pages.filter(page => page.status === 'confirmed' && page.hasContent).length;
                    const total = Math.max(book.expectedPages ?? 0, item.pages.length);
                    const percent = total ? Math.floor(confirmed / total * 100) : 0;
                    const pending = item.pages.filter(page => page.status === 'review').length;
                    return _jsxs("article", { className: css.bookCard, "aria-label": book.title, children: [_jsxs("div", { className: css.bookCardTop, children: [_jsx("span", { className: css.miniBook, "data-subject": book.subject, "aria-hidden": "true", children: _jsx("strong", { children: t(book.subject) }) }), _jsxs("div", { className: css.bookMeta, children: [_jsxs("div", { className: css.bookHeading, children: [_jsx("h3", { children: book.title }), _jsx("span", { className: css.bookStatus, "data-ready": item.indexState === 'current' && !pending, children: pending ? t('pendingPages').replace('{n}', String(pending)) : t(states[item.indexState]) })] }), _jsx("p", { className: css.note, children: chapters ? new Set(chapters.map(item => item.unit)).size + ' ' + t('unitCount') + ' · ' + chapters.length + ' ' + t('lessons') : t('sourceArchive') + ' · ' + t(states[item.indexState]) })] })] }), _jsxs("div", { className: css.bookProgress, children: [_jsx("div", { className: css.progress, role: "progressbar", "aria-label": t('proofreading') + ' · ' + book.title, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": percent, children: _jsx("span", { style: { width: percent + '%' } }) }), _jsxs("div", { className: css.progressLabel, children: [_jsx("span", { children: t('confirmedPages').replace('{confirmed}', String(confirmed)).replace('{total}', String(total)) }), _jsxs("span", { children: [percent, "%"] })] })] }), _jsxs("div", { className: css.bookActions, children: [_jsx(Button, { size: "sm", variant: "primary", "aria-label": book.title, onClick: () => props.select(initialSelection(item, 'reading')), children: t('openBook') }), props.workbook && chapters?.length && book.subject !== 'other' ? _jsx(Button, { size: "sm", variant: "outline", onClick: () => props.select(initialSelection(item, 'workbook')), children: t('practiceBook') }) : null] })] }, book.id);
                }) }), !props.books.length && _jsx("p", { className: css.notice, children: t('searchEmpty') }), _jsx("p", { className: css.shelfFootnote, children: t('shelfFootnote') })] });
}
/** Bridge the native resource subscription into the player's cancellable byte reader. */
function BookPlaylist(props) {
    const [opened, setOpened] = useState(false);
    const [read, setRead] = useState();
    const resource = props.useResource(read && !read.signal.aborted ? knowledgeAddress(props.sessionId, { kind: 'audio', bookId: props.book.book.id, audioId: read.recording.id, sha256: read.recording.sha256 }, props.refresh) : '');
    useEffect(() => {
        if (!read || read.signal.aborted)
            return;
        if (resource.value?.kind === 'audio') {
            read.resolve(resource.value);
            setRead(undefined);
        }
        else if (resource.status === 'failed') {
            read.reject(resource.failure);
            setRead(undefined);
        }
    }, [resource, read]);
    const chinese = props.book.book.subject === 'chinese';
    const lessons = reviewed(props.book)?.lessons ?? [];
    const lessonTitleOf = (recording) => {
        const matched = lessons.find(item => item.pageIds.some(pageId => recording.pageIds.includes(pageId)));
        return matched?.title;
    };
    const canStartListening = (recording) => {
        if (!props.startTutoring || !props.book.index || props.book.indexState !== 'current' || props.book.book.enabled === false)
            return false;
        return props.book.transcripts?.[recording.id]?.state === 'reviewed' && lessons.some(item => item.pageIds.some(pageId => recording.pageIds.includes(pageId)));
    };
    return _jsxs("details", { className: css.playlistBox, onToggle: event => setOpened(event.currentTarget.open), children: [_jsx("summary", { children: props.t(chinese ? 'chinesePlaylistTitle' : 'playlistTitle') }), opened && _jsx(EnglishPlaylist, { storageKey: `dsh-study:playlist-speed:${props.book.book.id}`, recordings: props.book.audio ?? [], groupLabelOf: lessonTitleOf, canJumpListening: canStartListening, onJumpListening: recording => {
                    const matched = lessons.find(item => item.pageIds.some(pageId => recording.pageIds.includes(pageId)));
                    if (!matched || !props.startTutoring || !props.book.index)
                        return;
                    void props.startTutoring(props.sessionId, { kind: 'audio', bookId: props.book.book.id, lessonId: matched.id, indexSha256: props.book.index.review.candidateSha256, audioId: recording.id, sha256: recording.sha256 }, crypto.randomUUID());
                }, titleKey: chinese ? 'chinesePlaylistTitle' : 'playlistTitle', disclaimerKey: chinese ? 'chinesePlaylistDisclaimer' : 'playlistDisclaimer', t: props.t, loadAudio: (recording, signal) => new Promise((resolve, reject) => {
                    setRead({ recording, signal, resolve, reject });
                    signal.addEventListener('abort', () => { reject(new Error('aborted')); setRead(previous => previous?.signal === signal ? undefined : previous); }, { once: true });
                }) }, props.book.book.id)] });
}
function BookCatalog(props) {
    const { book, lesson, t } = props;
    const index = reviewed(book);
    if (!index)
        return _jsx(Button, { variant: "outline", onClick: () => props.select({ ...props.selection, view: 'reading', mode: 'original' }), children: t('sourceArchive') });
    const chapters = index.lessons.filter(item => !item.supplemental);
    const supplements = index.lessons.filter(item => item.supplemental);
    function lessonRow(item) {
        return _jsxs("button", { className: css.lessonRow, onClick: () => chooseLesson(props, item, 'reading'), children: [_jsx("span", { children: item.title }), _jsx("span", { className: css.note, children: conceptsFor(book, item.id).map(concept => concept.name).join(' · ') }), _jsx("span", { "aria-hidden": "true", children: "\u2192" })] }, item.id);
    }
    return _jsxs("section", { "aria-label": t('catalog'), children: [_jsx("h2", { children: book.book.title }), (book.book.subject === 'english' || book.book.subject === 'chinese') && !!book.audio?.length && _jsx(BookPlaylist, { ...props }, book.book.id), _jsxs("div", { className: css.directory, children: [[...new Set(chapters.map(item => item.unit))].map(unit => _jsxs("details", { open: lesson?.unit === unit, children: [_jsx("summary", { children: unit }), _jsx(GenerateLearning, { ...props, book: book, target: { unit }, label: unit }, book.index.review.candidateSha256), chapters.filter(item => item.unit === unit).map(lessonRow)] }, unit)), supplements.length > 0 && _jsxs("details", { open: lesson?.supplemental, children: [_jsx("summary", { children: t('supplements') }), supplements.map(lessonRow)] })] }), index.concepts.length > 0 && _jsxs("details", { className: css.foldedConcepts, children: [_jsxs("summary", { children: [t('bookConcepts'), " \u00B7 ", index.concepts.length] }), _jsx("div", { className: css.topicStrip, children: index.concepts.map(item => _jsx(Button, { variant: "outline", onClick: () => chooseConcept(props, item, 'map'), children: item.name }, item.id)) })] })] });
}
function initialSelection(book, view = 'library') {
    const index = reviewed(book), lesson = index?.lessons.find(item => !item.supplemental) ?? index?.lessons[0];
    return { bookId: book.book.id, lessonId: lesson?.id ?? '', conceptId: lesson && conceptsFor(book, lesson.id)[0]?.id, pageId: lesson?.pageIds[0] ?? book.pages[0]?.id ?? '', mode: 'read', view };
}
/** Tested independently of DSH's shell; all reads still use the native resource seat. */
export function KnowledgeContent(props) {
    const { books, t } = props;
    const [localSelection, setLocalSelection] = useState(() => initialSelection(books[0]));
    const stored = props.navigation ? props.navigation.value ?? initialSelection(books[0]) : localSelection;
    const top = useRef(null);
    const appliedFocus = useRef('');
    const select = (next) => {
        if (props.navigation)
            props.navigation.select(next);
        else
            setLocalSelection(next);
        if (next.view !== stored.view || next.bookId !== stored.bookId || next.lessonId !== stored.lessonId) {
            top.current?.focus({ preventScroll: true });
            top.current?.scrollIntoView?.({ block: 'start' });
        }
    };
    useEffect(() => {
        if (!props.focus)
            return;
        const key = `${props.focus.sequence ?? 0}:${props.focus.bookId}:${props.focus.lessonId}:${props.focus.audioId ?? ''}`;
        if (appliedFocus.current === key)
            return;
        const target = books.find(item => item.book.id === props.focus.bookId);
        const targetLesson = target ? reviewed(target)?.lessons.find(item => item.id === props.focus.lessonId) : undefined;
        if (!target || !targetLesson)
            return;
        appliedFocus.current = key;
        select({ bookId: target.book.id, lessonId: targetLesson.id, conceptId: conceptsFor(target, targetLesson.id)[0]?.id, pageId: targetLesson.pageIds[0], mode: 'read', view: 'reading', ...(props.focus.audioId ? { audioId: props.focus.audioId, focusSequence: props.focus.sequence } : {}) });
    }, [props.focus, books]);
    const [query, setQuery] = useState('');
    const [subject, setSubject] = useState('all');
    const filtered = books.filter(item => subject === 'all' || item.book.subject === subject);
    const book = books.find(item => item.book.id === stored.bookId) ?? books[0];
    const selection = book.book.id === stored.bookId ? stored : initialSelection(book);
    const lesson = reviewed(book)?.lessons.find(item => item.id === selection.lessonId) ?? reviewed(book)?.lessons.find(item => !item.supplemental);
    const concept = conceptsFor(book, lesson?.id ?? '').find(item => item.id === selection.conceptId) ?? conceptsFor(book, lesson?.id ?? '')[0];
    const context = { ...props, book, lesson, concept, selection, select };
    const text = query.trim().toLocaleLowerCase();
    const matches = (value) => value.toLocaleLowerCase().includes(text);
    const results = text ? filtered.flatMap(item => {
        const base = { ...context, book: item };
        return [
            ...(matches(item.book.title) ? [{ id: `book:${item.book.id}`, label: item.book.title, open: () => select(initialSelection(item, 'reading')) }] : []),
            ...(reviewed(item)?.lessons.filter(lesson => matches(`${lesson.title} ${lesson.unit}`)).map(lesson => ({ id: `${item.book.id}:${lesson.id}`, label: `${item.book.title} · ${lesson.unit} · ${lesson.title}`, open: () => chooseLesson(base, lesson, 'reading') })) ?? []),
            ...(item.audio?.filter(recording => matches(`${recording.title} ${recording.description}`)).flatMap(recording => { const lesson = reviewed(item)?.lessons.find(lesson => lesson.id === recording.lessonId); return lesson ? [{ id: `${item.book.id}:audio:${recording.id}`, label: `${item.book.title} · ${recording.title}`, open: () => chooseLesson(base, lesson, 'reading') }] : []; }) ?? []),
            ...(reviewed(item)?.concepts.filter(concept => matches(`${concept.name} ${concept.definition}`)).map(concept => ({ id: `${item.book.id}:concept:${concept.id}`, label: `${item.book.title} · ${concept.name}`, open: () => chooseConcept(base, concept, 'map') })) ?? []),
        ];
    }) : [];
    const inLesson = selection.view === 'reading' || selection.view === 'map' || selection.view === 'workbook';
    return _jsxs("div", { ref: top, tabIndex: -1, children: [!props.embedded && _jsx("header", { className: css.heading, children: _jsx("h1", { children: t('title') }) }), _jsxs("div", { className: css.toolbar, children: [_jsx("label", { className: css.search, children: _jsx("input", { type: "search", "aria-label": t('search'), placeholder: t('search'), value: query, onChange: event => setQuery(event.target.value) }) }), _jsx("div", { className: css.subjectFilters, role: "group", "aria-label": t('subjectFilter'), children: ['all', 'chinese', 'math', 'english'].map(value => _jsx(Button, { size: "sm", variant: subject === value ? 'primary' : 'outline', "aria-label": t('subjectFilter') + ': ' + t(value), "aria-pressed": subject === value, onClick: () => setSubject(value), children: t(value) }, value)) }), props.embedded && _jsx(Button, { variant: "outline", size: "sm", onClick: props.retry, children: t('refresh') })] }), text ? _jsxs("section", { className: css.searchResults, "aria-label": t('searchResults'), children: [_jsx(Button, { variant: "outline", size: "sm", onClick: () => setQuery(''), children: t('clear') }), results.length ? results.map(result => _jsxs("button", { className: css.relation, onClick: () => { result.open(); setQuery(''); }, children: [result.label, " \u2192"] }, result.id)) : _jsx("p", { children: t('searchEmpty') })] }) : _jsxs(_Fragment, { children: [selection.view !== 'library' && _jsxs("nav", { className: css.breadcrumb, "aria-label": t('currentLocation'), children: [_jsx("button", { onClick: () => select({ ...selection, view: 'library' }), children: t('books') }), _jsx("span", { "aria-hidden": "true", children: "/" }), inLesson && lesson
                                ? _jsxs(_Fragment, { children: [_jsx("button", { onClick: () => select({ ...selection, view: 'catalog' }), children: book.book.title }), _jsx("span", { "aria-hidden": "true", children: "/" }), _jsx("span", { "aria-current": "page", children: lesson.title })] })
                                : _jsx("span", { "aria-current": "page", children: inLesson ? book.book.title : t('catalog') })] }), selection.view !== 'library' && book.indexState !== 'current' && _jsx("p", { className: css.notice, role: "status", children: t(book.indexState) }), selection.view === 'library' && _jsx(Shelf, { ...context, books: filtered }), selection.view === 'catalog' && _jsx(BookCatalog, { ...context }, book.book.id), inLesson && _jsxs(_Fragment, { children: [lesson && _jsx("div", { className: css.lessonViews, children: _jsx(SegmentedControl, { id: "knowledge-lesson", label: t('libraryView'), value: selection.view, options: [{ value: 'reading', label: t('guidedReading') }, { value: 'map', label: t('knowledgeMap') }, ...(props.workbook && book.book.subject !== 'other' ? [{ value: 'workbook', label: t('practiceBook') }] : [])], onChange: view => select({ ...selection, view }) }) }), _jsxs("div", { className: css.workbench, ...(lesson ? { role: 'tabpanel', id: 'knowledge-lesson-' + selection.view + '-panel', 'aria-labelledby': 'knowledge-lesson-' + selection.view } : {}), children: [lesson && _jsx(Outline, { ...context }), selection.view === 'workbook' && lesson && props.workbook
                                        ? _jsx(Workbooks, { books: [book], workbook: props.workbook, sessionId: props.sessionId, t: t, lessonId: lesson.id, manage: () => requestKnowledgeSection('manage'), notify: props.audioActions?.notify, audio: book.book.subject === 'english' && _jsx(LessonAudioPanel, { ...context, lesson: lesson, actions: props.audioActions, focusAudioId: undefined, focusSequence: undefined }), mistakes: props.renderMistakes?.(book.book.id, lesson.pageIds) }, JSON.stringify([props.sessionId, book.book.id, lesson.id]))
                                        : selection.view === 'map' && lesson ? _jsx(ConceptMap, { ...context }) : _jsx(Reader, { ...context }), lesson && _jsx(Inspector, { ...context })] })] })] })] });
}
function ManageShelf({ books, shelf, t, retry }) {
    const [pairing, setPairing] = useState(undefined);
    useEffect(() => {
        if (!pairing)
            return;
        const timer = window.setTimeout(() => setPairing(undefined), Math.max(0, pairing.expiresAt - Date.now()));
        return () => window.clearTimeout(timer);
    }, [pairing]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function pair() {
        setBusy(true);
        setError('');
        setPairing(undefined);
        try {
            setPairing(await shelf.pair());
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('failed'));
        }
        finally {
            setBusy(false);
        }
    }
    return _jsxs("div", { className: css.management, children: [_jsxs("section", { children: [_jsx("h2", { children: t('phonePair') }), _jsx("p", { className: css.note, children: t('phoneHint') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void pair(), children: t(pairing ? 'renewQr' : 'makeQr') }), pairing && _jsxs(_Fragment, { children: [_jsx(QRCodeSVG, { value: JSON.stringify(pairing), title: t('phonePair'), size: 240, marginSize: 4 }), _jsx("p", { className: css.note, children: t('qrExpiry') }), _jsxs("details", { children: [_jsx("summary", { children: t('manualPair') }), _jsxs("label", { children: [t('pairInfo'), _jsx("textarea", { rows: 4, readOnly: true, value: JSON.stringify(pairing), onFocus: event => event.target.select() })] })] })] }), error && _jsx("p", { role: "alert", children: error })] }), _jsxs("details", { children: [_jsx("summary", { children: t('enabledBooks') }), _jsx("p", { className: css.note, children: t('enabledHint') }), books.map(({ book, pages }) => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: book.enabled !== false, disabled: busy, onChange: () => { setBusy(true); setError(''); void shelf.toggle(book).then(retry).catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))).finally(() => setBusy(false)); } }), book.title, _jsx("small", { children: t('bookPages').replace('{n}', String(pages.length)) })] }, book.id)), _jsx(Button, { size: "sm", variant: "outline", onClick: retry, children: t('refresh') })] })] });
}
/** Keep the catalog's source session stable while generation adds another session to the workspace. */
export function useLibraryWorkspace(candidates, source) {
    const sessions = candidates.filter(item => !isStudentTaskSession(item.id) && !isStudentTaskWorkspace(item.cwd));
    const [id, setId] = useState(source ?? sessions[0]?.id);
    const session = sessions.find(item => item.id === (source ?? id)) ?? (source ? undefined : sessions[0]);
    useEffect(() => { if (session)
        setId(session.id); }, [session?.id]);
    const workspaces = sessions.filter((item, index) => sessions.findIndex(other => other.cwd === item.cwd) === index);
    return { session, workspaces, selectWorkspace: (cwd) => setId(sessions.find(item => item.cwd === cwd)?.id) };
}
export function KnowledgeLibrary({ t, workbook, useSessions, useResource, renderSlot, startTutoring, startLesson, generation, audioActions, vocabulary, chineseWordbook, mathNotebook, synthesizeSpeech, embedded, maintenance, workspaceSessionId, shelf }) {
    const sessions = useSessions(state => state.ids.map(id => state.byId[id]).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student')), (a, b) => a.length === b.length && a.every((item, index) => item === b[index]));
    const [focus, setFocus] = useState(() => readKnowledgeIntent());
    const focusedSession = (focus ? sessions.find(item => item.id === focus.sessionId)?.id : undefined) ?? workspaceSessionId;
    const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions, focusedSession);
    const [refresh, setRefresh] = useState(0);
    const [manageView, setManageView] = useState('books');
    const [navigation, setNavigation] = useState(undefined);
    useEffect(() => {
        const sync = () => {
            const next = readKnowledgeIntent();
            if (!next)
                return;
            setFocus(next);
            clearKnowledgeIntent(next);
        };
        sync();
        return subscribeKnowledgeIntent(sync);
    }, []);
    const catalog = useResource(session ? knowledgeAddress(session.id, { kind: 'catalog' }, refresh) : '');
    const profile = useResource(session ? profileAddress(session.id, {}, refresh) : '');
    const learnerGrade = profile.value?.profile?.fields?.grade;
    const books = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined;
    const hiddenBookIds = useMemo(() => books?.filter(item => item.book.enabled === false).map(item => item.book.id) ?? [], [books]);
    const activeBooks = books?.filter(item => item.book.enabled !== false);
    const retry = () => setRefresh(value => value + 1);
    const Container = embedded ? 'section' : 'main';
    return _jsxs(Container, { className: embedded ? css.root + ' ' + css.embedded : css.root, "aria-label": t('title'), children: [(!embedded || !books?.length) && _jsxs("div", { className: css.workspace, children: [!workspaceSessionId && _jsxs("label", { children: [t('workspace'), _jsx("select", { value: session?.cwd ?? '', onChange: event => selectWorkspace(event.target.value), children: workspaces.map(item => _jsx("option", { value: item.cwd, children: item.cwd }, item.id)) })] }), _jsx(Button, { variant: "outline", size: "sm", onClick: retry, children: t('refresh') })] }), !session ? _jsx("p", { children: t('noWorkspace') }) : _jsxs(_Fragment, { children: [catalog.status === 'failed' && _jsx(Failure, { t: t, retry: retry, message: catalog.failure?.message }), !books || !activeBooks ? catalog.status !== 'failed' && _jsx(Loading, { t: t }) : _jsx(_Fragment, { children: _jsx("div", { hidden: !!shelf && maintenance, children: activeBooks.length ? _jsx(KnowledgeContent, { workbook: workbook, learnerGrade: learnerGrade, focus: focus ? { bookId: focus.bookId, lessonId: focus.lessonId, audioId: focus.audioId, sequence: focus.sequence } : undefined, navigation: { value: navigation && navigation.workspace === session.cwd ? navigation.value : undefined, select: value => setNavigation({ workspace: session.cwd, value }) }, ...(embedded ? { embedded } : {}), books: activeBooks, renderMistakes: (bookId, pageIds) => renderSlot('student.mistakes', { sessionId: session.id, bookId, pageIds }), startTutoring: session.projectionValues?.agentPreset === 'student' ? startTutoring : undefined, generation: generation, audioActions: audioActions, vocabulary: vocabulary, chineseWordbook: chineseWordbook, mathNotebook: mathNotebook, synthesizeSpeech: synthesizeSpeech, useResource: (useResource), sessionId: session.id, t, refresh, retry, startLesson: session.projectionValues?.agentPreset === 'student' ? startLesson : undefined }, session.cwd) : _jsxs("section", { "aria-label": t('books'), children: [_jsx("h2", { children: t('books') }), _jsxs("div", { className: css.notice, children: [_jsx("span", { children: t(books.length ? 'noneEnabled' : 'empty') }), embedded && _jsx(Button, { size: "sm", variant: "primary", onClick: () => requestKnowledgeSection('manage'), children: t('openManageBooks') })] })] }) }) }), maintenance && _jsxs("div", { className: css.manageWrap, children: [workbook && activeBooks && _jsx("div", { className: css.manageNav, children: _jsx(SegmentedControl, { id: "knowledge-manage-scope", label: t('wbManageScope'), value: manageView, onChange: setManageView, options: [{ value: 'books', label: t('wbManageBooks') }, { value: 'workbooks', label: t('wbManageWorkbooks') }] }) }), manageView === 'workbooks' && workbook && activeBooks
                                ? _jsx(Workbooks, { sessionId: session.id, books: activeBooks, workbook: workbook, t: t, notify: audioActions?.notify, onRefresh: retry }, `workbooks:${session.id}`)
                                : _jsx("div", { children: renderSlot('student.knowledge.tools', { sessionId: session.id, hiddenBookIds, pairing: shelf && books ? _jsx(ManageShelf, { books: books, shelf: shelf, t: t, retry: retry }, session.cwd) : undefined }) }, `tools:${session.id}`)] })] })] });
}
/** Render the book shelf inside the knowledge main panel for the selected workspace. */
export function KnowledgeShelf(props) {
    return _jsx(KnowledgeLibrary, { ...props, shelf: { toggle: book => props.setBookEnabled(props.workspaceSessionId, book), pair: () => props.pairPhone(props.workspaceSessionId) } });
}
//# sourceMappingURL=library.js.map