import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Parent-selected textbook scope and editable question drafts. */
import { conceptOptions, entryConcepts, sameConcept } from "../exams/dictation-sources.js";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { chineseGradeDefaults } from "../chinese-wordbook/grade-band.js";
import { englishGradeDefaults } from "../vocabulary/grade-band.js";
import { buildDeterministicMentalMathDraft, MENTAL_MATH_TEMPLATES } from "../exams/mental-math.js";
import { MATH_DIAGRAM_PRESETS, mathDiagramSchema } from "../exams/math-diagram.js";
import { verifyMathDraftQuestions } from "../exams/math-check.js";
import { MathDiagramSvg } from "./math-diagram-svg.js";
import css from './exams.module.css';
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
    'short-answer': 'shortAnswer',
};
const MENTAL_TEMPLATE_KEYS = {
    'add-sub-20': 'tplAddSub20',
    'mul-div-table': 'tplMulDivTable',
    'multi-digit-add-sub': 'tplMultiAddSub',
    'multi-digit-mul-div': 'tplMultiMulDiv',
    'division-remainder': 'tplDivRem',
    'decimal-fraction': 'tplDecFrac',
    'unit-conversion': 'tplUnitConv',
    'column-add-sub': 'tplColAddSub',
    'column-mul-div': 'tplColMulDiv',
    'fill-box': 'tplFillBox',
    'compare-ops': 'tplCompareOps',
    'mixed-ops': 'tplMixedOps',
};
const DIAGRAM_KIND_KEYS = {
    clock: 'diagramClock',
    'number-line': 'diagramNumberLine',
    'grid-shape': 'diagramGridShape',
    'labeled-shape': 'diagramLabeledShape',
    'bar-model': 'diagramBarModel',
    'bar-chart': 'diagramBarChart',
};
/** Build a complete request from the confirmed index shown to the parent. */
export function ExamSetup({ books, busy, generate, createMentalMathDraft, createChineseSheet, listChineseWordbook, listChinesePassages, listChineseMistakes, createEnglishSheet, listEnglishWordbook, listEnglishMistakes, learnerGrade, onManageBooks, retryGeneration = false, t }) {
    const gradeDefaults = chineseGradeDefaults(learnerGrade);
    const enGradeDefaults = englishGradeDefaults(learnerGrade);
    const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState(''), [conceptIds, setConceptIds] = useState(undefined);
    const [title, setTitle] = useState(''), [kind, setKind] = useState('quiz'), [mode, setMode] = useState('online');
    const [count, setCount] = useState(5), [points, setPoints] = useState(50), [minutes, setMinutes] = useState(0), [hints, setHints] = useState(true);
    const [kinds, setKinds] = useState(['single-choice', 'fill']);
    const [mentalTemplate, setMentalTemplate] = useState('add-sub-20');
    const [mentalCount, setMentalCount] = useState(18);
    const [setupMode, setSetupMode] = useState('standard');
    const [sheetSource, setSheetSource] = useState('wordbook');
    const [sheetStyle, setSheetStyle] = useState(gradeDefaults.defaultDictationStyle);
    const [sheetMode, setSheetMode] = useState('paper');
    const [sheetAudio, setSheetAudio] = useState(true);
    const [sheetMask, setSheetMask] = useState('clue');
    const [sheetPoints, setSheetPoints] = useState(10);
    const [wordEntries, setWordEntries] = useState([]);
    const [pickedWordIds, setPickedWordIds] = useState([]);
    const [lessonSegments, setLessonSegments] = useState([]);
    const [pickedSegments, setPickedSegments] = useState([]);
    const [mistakeEntries, setMistakeEntries] = useState([]);
    const [pickedMistakeIds, setPickedMistakeIds] = useState([]);
    const [enSheetSource, setEnSheetSource] = useState('wordbook');
    const [enSheetFormat, setEnSheetFormat] = useState('listen-spell');
    const [enSheetStyle, setEnSheetStyle] = useState(enGradeDefaults.defaultDictationStyle);
    const [enSheetMeaning, setEnSheetMeaning] = useState(true);
    const [enWordEntries, setEnWordEntries] = useState([]);
    const [pickedEnWordIds, setPickedEnWordIds] = useState([]);
    const [enMistakeEntries, setEnMistakeEntries] = useState([]);
    const [pickedEnMistakeIds, setPickedEnMistakeIds] = useState([]);
    const identity = useRef({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' });
    const sheetIdentity = useRef({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' });
    const available = books.filter(book => book.book.enabled !== false && book.indexState === 'current' && book.index);
    const book = available.find(item => item.book.id === bookId) ?? available[0];
    const lessons = book?.index?.lessons.filter(lesson => !lesson.supplemental && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))) ?? [];
    const lesson = lessons.find(item => item.id === lessonId) ?? lessons[0];
    const concepts = book?.index?.concepts.filter(concept => concept.sources.some(source => source.lessonId === lesson?.id)) ?? [];
    const selected = (conceptIds ?? concepts.map(concept => concept.id)).filter(id => concepts.some(concept => concept.id === id));
    const visibleKinds = book?.book.subject === 'math'
        ? ['single-choice', 'true-false', 'fill', 'calculation', 'mental-math', 'written-calculation', 'word-problem']
        : book?.book.subject === 'chinese' || book?.book.subject === 'english'
            ? ['single-choice', 'true-false', 'fill', 'short-answer']
            : ['single-choice', 'true-false', 'fill', 'calculation'];
    const isChineseBook = book?.book.subject === 'chinese' && !!createChineseSheet;
    const isEnglishBook = book?.book.subject === 'english' && !!createEnglishSheet;
    useEffect(() => { setSheetStyle(gradeDefaults.defaultDictationStyle); }, [gradeDefaults.band]);
    useEffect(() => { setEnSheetStyle(enGradeDefaults.defaultDictationStyle); }, [enGradeDefaults.band]);
    useEffect(() => {
        if (setupMode === 'chinese-sheet' && !isChineseBook) {
            setSetupMode('standard');
            return;
        }
        if (setupMode === 'english-sheet' && !isEnglishBook) {
            setSetupMode('standard');
            return;
        }
        if (!book)
            return;
        let alive = true;
        if (setupMode === 'chinese-sheet') {
            if (sheetSource === 'wordbook' && listChineseWordbook) {
                void listChineseWordbook(book.book.id)
                    .then(rows => { if (alive) {
                    const entries = rows.filter(entry => entryConcepts(book, 'chinese', entry, lesson?.id ?? '').length);
                    setWordEntries(entries);
                    setPickedWordIds(entries.slice(0, 12).map(item => item.id));
                } })
                    .catch(() => { if (alive) {
                    setWordEntries([]);
                    setPickedWordIds([]);
                } });
            }
            else if (sheetSource === 'lesson' && lesson && listChinesePassages) {
                void listChinesePassages(book.book.id, lesson.id)
                    .then(segments => { if (alive) {
                    setLessonSegments(segments);
                    setPickedSegments(segments.slice(0, 4).map((_, idx) => idx));
                } })
                    .catch(() => { if (alive) {
                    setLessonSegments([]);
                    setPickedSegments([]);
                } });
            }
            else if (sheetSource === 'mistakes' && listChineseMistakes) {
                void listChineseMistakes()
                    .then(items => { if (alive) {
                    setMistakeEntries(items);
                    setPickedMistakeIds(items.slice(0, 12).map(item => item.id));
                } })
                    .catch(() => { if (alive) {
                    setMistakeEntries([]);
                    setPickedMistakeIds([]);
                } });
            }
        }
        else if (setupMode === 'english-sheet') {
            if (enSheetSource === 'wordbook' && listEnglishWordbook) {
                void listEnglishWordbook(book.book.id)
                    .then(rows => { if (alive) {
                    const entries = rows.filter(entry => entryConcepts(book, 'english', entry, lesson?.id ?? '').length);
                    setEnWordEntries(entries);
                    setPickedEnWordIds(entries.slice(0, 12).map(item => item.id));
                } })
                    .catch(() => { if (alive) {
                    setEnWordEntries([]);
                    setPickedEnWordIds([]);
                } });
            }
            else if (enSheetSource === 'mistakes' && listEnglishMistakes) {
                void listEnglishMistakes()
                    .then(items => { if (alive) {
                    setEnMistakeEntries(items);
                    setPickedEnMistakeIds(items.slice(0, 12).map(item => item.id));
                } })
                    .catch(() => { if (alive) {
                    setEnMistakeEntries([]);
                    setPickedEnMistakeIds([]);
                } });
            }
        }
        return () => { alive = false; };
    }, [isChineseBook, isEnglishBook, setupMode, sheetSource, enSheetSource, book?.book.id, lesson?.id]);
    if (!book)
        return _jsxs("div", { className: css.summary, children: [_jsx("p", { className: css.note, children: t('noBook') }), onManageBooks && _jsx("div", { className: css.actions, children: _jsx(Button, { size: "sm", variant: "primary", onClick: onManageBooks, children: t('openManageBooks') }) })] });
    if (isChineseBook && setupMode === 'chinese-sheet') {
        const selectedCount = sheetSource === 'wordbook' ? pickedWordIds.length : sheetSource === 'mistakes' ? pickedMistakeIds.length : pickedSegments.length;
        const canSubmit = !busy && !!lesson && !!book.index && selectedCount > 0 && concepts.length > 0;
        return _jsxs("form", { className: css.setup, onSubmit: event => {
                event.preventDefault();
                if (!canSubmit || !lesson || !book.index)
                    return;
                const fields = {
                    title: title.trim() || `${lesson.title} · ${t(sheetSource === 'lesson' ? 'recitation' : 'dictation')}`,
                    bookId: book.book.id,
                    lessonId: lesson.id,
                    indexSha256: book.index.review.candidateSha256,
                    source: sheetSource,
                    style: sheetSource === 'lesson' && sheetStyle === 'pinyin-tianzi' ? 'recitation-lines' : sheetStyle,
                    firstMode: sheetMode,
                    includeAudioPrompt: sheetAudio,
                    maskMode: sheetMask,
                    pointsPerQuestion: sheetPoints,
                    ...(sheetSource === 'wordbook' ? { entryIds: pickedWordIds } : sheetSource === 'mistakes' ? { mistakeIds: pickedMistakeIds } : { segmentIndexes: pickedSegments }),
                };
                const key = JSON.stringify(fields);
                if (sheetIdentity.current.key && sheetIdentity.current.key !== key)
                    sheetIdentity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key };
                sheetIdentity.current.key = key;
                createChineseSheet({ ...fields, paperId: sheetIdentity.current.paperId, requestId: sheetIdentity.current.requestId });
            }, children: [_jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.choice, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setSetupMode('standard'), children: t('setupModeStandard') }), _jsx(Button, { type: "button", size: "sm", variant: "primary", "aria-pressed": "true", onClick: () => setSetupMode('chinese-sheet'), children: t('setupModeChineseSheet') })] }), _jsxs("label", { children: [t('titleLabel'), _jsx("input", { maxLength: 200, value: title, placeholder: `${lesson?.title ?? ''} · ${t(sheetSource === 'lesson' ? 'recitation' : 'dictation')}`, onChange: event => setTitle(event.target.value) })] }), _jsxs("label", { children: [t('book'), _jsx("select", { value: book.book.id, onChange: event => { setBookId(event.target.value); setLessonId(''); setConceptIds(undefined); }, children: available.map(item => _jsxs("option", { value: item.book.id, children: [item.book.title, " \u00B7 ", t(item.book.subject)] }, item.book.id)) })] }), _jsxs("label", { children: [t('lesson'), _jsx("select", { value: lesson?.id ?? '', onChange: event => { setLessonId(event.target.value); setConceptIds(undefined); }, children: lessons.map(item => _jsx("option", { value: item.id, children: item.title }, item.id)) })] }), _jsxs("div", { className: css.choice, children: [_jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-source", checked: sheetSource === 'wordbook', onChange: () => { setSheetSource('wordbook'); setSheetStyle(gradeDefaults.defaultDictationStyle); } }), t('sheetSourceWordbook')] }), _jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-source", checked: sheetSource === 'lesson', onChange: () => { setSheetSource('lesson'); setSheetStyle('recitation-lines'); } }), t('sheetSourceLesson')] }), listChineseMistakes && _jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-source", checked: sheetSource === 'mistakes', onChange: () => { setSheetSource('mistakes'); setSheetStyle('tianzi'); } }), t('sheetSourceMistakes')] })] }), _jsxs("label", { children: [t('sheetStyle'), _jsxs("select", { value: sheetStyle, onChange: event => setSheetStyle(event.target.value), children: [sheetSource !== 'lesson' && _jsx("option", { value: "pinyin-tianzi", children: t('sheetStylePinyinTianzi') }), _jsx("option", { value: "tianzi", children: t('sheetStyleTianzi') }), _jsx("option", { value: "recitation-lines", children: t('sheetStyleRecitationLines') })] })] }), sheetSource === 'lesson' && _jsxs("div", { className: css.choice, children: [_jsxs("span", { children: [t('sheetMaskMode'), ":"] }), _jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-mask", checked: sheetMask === 'clue', onChange: () => setSheetMask('clue') }), t('sheetMaskClue')] }), _jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-mask", checked: sheetMask === 'blind', onChange: () => setSheetMask('blind') }), t('sheetMaskBlind')] })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('sheetPointsPerItem'), _jsx("input", { type: "number", min: 1, max: 100, value: sheetPoints, onChange: event => setSheetPoints(Number(event.target.value)) })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('firstMode') }), _jsx("div", { className: css.choice, children: ['paper', 'online'].map(value => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-mode", checked: sheetMode === value, onChange: () => setSheetMode(value) }), t(value)] }, value)) })] })] }), _jsxs("label", { className: css.choice, children: [_jsx("input", { type: "checkbox", checked: sheetAudio, onChange: event => setSheetAudio(event.target.checked) }), t('sheetIncludeAudio')] }), sheetSource === 'wordbook' ? _jsxs("fieldset", { children: [_jsxs("legend", { children: [t('sheetSourceWordbook'), " \u00B7 ", t('sheetSelectedCount').replace('{n}', String(pickedWordIds.length))] }), !wordEntries.length ? _jsx("p", { className: css.note, children: t('sheetWordbookEmpty') }) : _jsx("div", { className: css.choice, children: wordEntries.map(entry => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: pickedWordIds.includes(entry.id), disabled: !pickedWordIds.includes(entry.id) && pickedWordIds.length >= 24, onChange: event => setPickedWordIds(prev => event.target.checked ? [...prev, entry.id] : prev.filter(id => id !== entry.id)) }), entry.term, entry.pinyin ? `（${entry.pinyin}）` : ''] }, entry.id)) })] }) : sheetSource === 'mistakes' ? _jsxs("fieldset", { children: [_jsxs("legend", { children: [t('sheetSourceMistakes'), " \u00B7 ", t('sheetSelectedCount').replace('{n}', String(pickedMistakeIds.length))] }), !mistakeEntries.length ? _jsx("p", { className: css.note, children: t('sheetMistakesEmpty') }) : _jsx("div", { className: css.stack, children: mistakeEntries.map(item => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: pickedMistakeIds.includes(item.id), disabled: !pickedMistakeIds.includes(item.id) && pickedMistakeIds.length >= 24, onChange: event => setPickedMistakeIds(prev => event.target.checked ? [...prev, item.id] : prev.filter(id => id !== item.id)) }), " ", _jsx("strong", { children: item.reference }), " ", _jsxs("small", { children: ["\uFF08", t('sheetMistakePrev').replace('{a}', item.answer || t('sheetMistakeBlank')), "\uFF09"] })] }, item.id)) })] }) : _jsxs("fieldset", { children: [_jsxs("legend", { children: [t('sheetSourceLesson'), " \u00B7 ", t('sheetSelectedCount').replace('{n}', String(pickedSegments.length))] }), !lessonSegments.length ? _jsx("p", { className: css.note, children: t('sheetLessonEmpty') }) : _jsx("div", { className: css.stack, children: lessonSegments.map((seg, idx) => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: pickedSegments.includes(idx), disabled: !pickedSegments.includes(idx) && pickedSegments.length >= 12, onChange: event => setPickedSegments(prev => event.target.checked ? [...prev, idx].sort((a, b) => a - b) : prev.filter(item => item !== idx)) }), " ", idx + 1, ". ", seg.text] }, seg.id)) })] })] }), _jsxs("aside", { className: css.summary, children: [_jsx("p", { children: t('intro') }), _jsx("p", { className: css.note, children: t('studentPrint') }), _jsx(Button, { type: "submit", disabled: !canSubmit, children: t(busy ? 'sheetCreating' : 'sheetCreate') })] })] });
    }
    if (isEnglishBook && setupMode === 'english-sheet') {
        const selectedCount = enSheetSource === 'wordbook' ? pickedEnWordIds.length : pickedEnMistakeIds.length;
        const canSubmit = !busy && !!lesson && !!book.index && selectedCount > 0 && concepts.length > 0;
        return _jsxs("form", { className: css.setup, onSubmit: event => {
                event.preventDefault();
                if (!canSubmit || !lesson || !book.index)
                    return;
                const fields = {
                    title: title.trim() || `${lesson.title} · ${t('setupModeEnglishSheet')}`,
                    bookId: book.book.id,
                    lessonId: lesson.id,
                    indexSha256: book.index.review.candidateSha256,
                    source: enSheetSource,
                    mode: enSheetFormat,
                    style: enSheetStyle,
                    firstMode: sheetMode,
                    includeAudioPrompt: sheetAudio,
                    includeMeaningPrompt: enSheetMeaning,
                    pointsPerQuestion: sheetPoints,
                    ...(enSheetSource === 'wordbook' ? { entryIds: pickedEnWordIds } : { mistakeIds: pickedEnMistakeIds }),
                };
                const key = JSON.stringify(fields);
                if (sheetIdentity.current.key && sheetIdentity.current.key !== key)
                    sheetIdentity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key };
                sheetIdentity.current.key = key;
                createEnglishSheet({ ...fields, paperId: sheetIdentity.current.paperId, requestId: sheetIdentity.current.requestId });
            }, children: [_jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.choice, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setSetupMode('standard'), children: t('setupModeStandard') }), _jsx(Button, { type: "button", size: "sm", variant: "primary", "aria-pressed": "true", onClick: () => setSetupMode('english-sheet'), children: t('setupModeEnglishSheet') })] }), _jsxs("label", { children: [t('titleLabel'), _jsx("input", { maxLength: 200, value: title, placeholder: `${lesson?.title ?? ''} · ${t('setupModeEnglishSheet')}`, onChange: event => setTitle(event.target.value) })] }), _jsxs("label", { children: [t('book'), _jsx("select", { value: book.book.id, onChange: event => { setBookId(event.target.value); setLessonId(''); setConceptIds(undefined); }, children: available.map(item => _jsxs("option", { value: item.book.id, children: [item.book.title, " \u00B7 ", t(item.book.subject)] }, item.book.id)) })] }), _jsxs("label", { children: [t('lesson'), _jsx("select", { value: lesson?.id ?? '', onChange: event => { setLessonId(event.target.value); setConceptIds(undefined); }, children: lessons.map(item => _jsx("option", { value: item.id, children: item.title }, item.id)) })] }), _jsxs("div", { className: css.choice, children: [_jsxs("label", { children: [_jsx("input", { type: "radio", name: "en-sheet-source", checked: enSheetSource === 'wordbook', onChange: () => setEnSheetSource('wordbook') }), t('enSheetSourceWordbook')] }), listEnglishMistakes && _jsxs("label", { children: [_jsx("input", { type: "radio", name: "en-sheet-source", checked: enSheetSource === 'mistakes', onChange: () => setEnSheetSource('mistakes') }), t('enSheetSourceMistakes')] })] }), _jsxs("label", { children: [t('enSheetModeLabel'), _jsxs("select", { value: enSheetFormat, onChange: event => setEnSheetFormat(event.target.value), children: [_jsx("option", { value: "listen-spell", children: t('enSheetModeListen') }), _jsx("option", { value: "meaning-spell", children: t('enSheetModeMeaning') }), _jsx("option", { value: "context-cloze", children: t('enSheetModeCloze') })] })] }), _jsxs("label", { children: [t('sheetStyle'), _jsxs("select", { value: enSheetStyle, onChange: event => setEnSheetStyle(event.target.value), children: [_jsx("option", { value: "four-line", children: t('enSheetStyleFourLine') }), _jsx("option", { value: "lined", children: t('enSheetStyleLined') })] })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('sheetPointsPerItem'), _jsx("input", { type: "number", min: 1, max: 100, value: sheetPoints, onChange: event => setSheetPoints(Number(event.target.value)) })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('firstMode') }), _jsx("div", { className: css.choice, children: ['paper', 'online'].map(value => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "en-sheet-mode", checked: sheetMode === value, onChange: () => setSheetMode(value) }), t(value)] }, value)) })] })] }), _jsxs("label", { className: css.choice, children: [_jsx("input", { type: "checkbox", checked: sheetAudio, onChange: event => setSheetAudio(event.target.checked) }), t('sheetIncludeAudio')] }), enSheetFormat === 'listen-spell' && _jsxs("label", { className: css.choice, children: [_jsx("input", { type: "checkbox", checked: enSheetMeaning, onChange: event => setEnSheetMeaning(event.target.checked) }), t('enSheetIncludeMeaning')] }), enSheetSource === 'wordbook' ? _jsxs("fieldset", { children: [_jsxs("legend", { children: [t('enSheetSourceWordbook'), " \u00B7 ", t('sheetSelectedCount').replace('{n}', String(pickedEnWordIds.length))] }), !enWordEntries.length ? _jsx("p", { className: css.note, children: t('enSheetWordbookEmpty') }) : _jsx("div", { className: css.choice, children: enWordEntries.map(entry => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: pickedEnWordIds.includes(entry.id), disabled: !pickedEnWordIds.includes(entry.id) && pickedEnWordIds.length >= 24, onChange: event => setPickedEnWordIds(prev => event.target.checked ? [...prev, entry.id] : prev.filter(id => id !== entry.id)) }), entry.term, entry.meaning ? `（${entry.meaning}）` : ''] }, entry.id)) })] }) : _jsxs("fieldset", { children: [_jsxs("legend", { children: [t('enSheetSourceMistakes'), " \u00B7 ", t('sheetSelectedCount').replace('{n}', String(pickedEnMistakeIds.length))] }), !enMistakeEntries.length ? _jsx("p", { className: css.note, children: t('enSheetMistakesEmpty') }) : _jsx("div", { className: css.stack, children: enMistakeEntries.map(item => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: pickedEnMistakeIds.includes(item.id), disabled: !pickedEnMistakeIds.includes(item.id) && pickedEnMistakeIds.length >= 24, onChange: event => setPickedEnMistakeIds(prev => event.target.checked ? [...prev, item.id] : prev.filter(id => id !== item.id)) }), " ", _jsx("strong", { children: item.reference }), " ", _jsxs("small", { children: ["\uFF08", t('sheetMistakePrev').replace('{a}', item.answer || t('sheetMistakeBlank')), "\uFF09"] })] }, item.id)) })] })] }), _jsxs("aside", { className: css.summary, children: [_jsx("p", { children: t('intro') }), _jsx("p", { className: css.note, children: t('studentPrint') }), _jsx(Button, { type: "submit", disabled: !canSubmit, children: t(busy ? 'enSheetCreating' : 'enSheetCreate') })] })] });
    }
    function buildMentalDraft() {
        if (!book?.index || !lesson || !createMentalMathDraft)
            return;
        const firstConcept = concepts.find(item => selected.includes(item.id)) ?? concepts[0];
        if (!firstConcept)
            return;
        const source = firstConcept.sources.find(item => item.lessonId === lesson.id) ?? firstConcept.sources[0];
        const page = book.pages.find(item => item.id === source?.pageId);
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
        });
        createMentalMathDraft(draft);
    }
    return _jsxs("form", { className: css.setup, onSubmit: event => {
            event.preventDefault();
            if (!lesson || !book.index)
                return;
            const activeKinds = kinds.filter(item => visibleKinds.includes(item));
            const fallbackKinds = ['single-choice'];
            const fields = { title: title.trim() || `${lesson.title} · ${t(kind)}`, subject: book.book.subject, bookId: book.book.id, firstMode: mode, scopeTitle: lesson.title, indexSha256: book.index.review.candidateSha256,
                lessonIds: [lesson.id], conceptIds: selected, rules: { kind, feedback: kind === 'quiz' ? 'per-question' : 'after-submit', timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints }, questionKinds: activeKinds.length ? activeKinds : fallbackKinds, questionCount: count, totalPoints: points };
            const key = JSON.stringify(fields);
            if (identity.current.key && identity.current.key !== key)
                identity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key };
            identity.current.key = key;
            const request = { ...fields, paperId: identity.current.paperId, requestId: identity.current.requestId };
            identity.current.lastRequest = request;
            generate(request);
        }, children: [_jsxs("section", { className: css.stack, children: [isChineseBook && _jsxs("div", { className: css.choice, children: [_jsx(Button, { type: "button", size: "sm", variant: "primary", "aria-pressed": "true", onClick: () => setSetupMode('standard'), children: t('setupModeStandard') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setSetupMode('chinese-sheet'), children: t('setupModeChineseSheet') })] }), isEnglishBook && _jsxs("div", { className: css.choice, children: [_jsx(Button, { type: "button", size: "sm", variant: "primary", "aria-pressed": "true", onClick: () => setSetupMode('standard'), children: t('setupModeStandard') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setSetupMode('english-sheet'), children: t('setupModeEnglishSheet') })] }), _jsxs("label", { children: [t('titleLabel'), _jsx("input", { maxLength: 200, value: title, placeholder: lesson?.title, onChange: event => setTitle(event.target.value) })] }), _jsx("div", { className: css.choice, children: ['quiz', 'exam'].map(value => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "exam-kind", checked: kind === value, onChange: () => setKind(value) }), t(value)] }, value)) }), _jsx("p", { className: css.note, children: t(kind === 'quiz' ? 'quizHelp' : 'examHelp') }), _jsxs("label", { children: [t('book'), _jsx("select", { value: book.book.id, onChange: event => { setBookId(event.target.value); setLessonId(''); setConceptIds(undefined); }, children: available.map(item => _jsxs("option", { value: item.book.id, children: [item.book.title, " \u00B7 ", t(item.book.subject)] }, item.book.id)) })] }), _jsxs("label", { children: [t('lesson'), _jsx("select", { value: lesson?.id ?? '', onChange: event => { setLessonId(event.target.value); setConceptIds(undefined); }, children: lessons.map(item => _jsx("option", { value: item.id, children: item.title }, item.id)) })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('concepts') }), _jsx("div", { className: css.choice, children: concepts.map(concept => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: selected.includes(concept.id), onChange: () => setConceptIds(selected.includes(concept.id) ? selected.filter(id => id !== concept.id) : [...selected, concept.id]) }), concept.name] }, concept.id)) }), !concepts.length && _jsx("p", { children: t('noConcept') })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('kinds') }), _jsx("div", { className: css.choice, children: visibleKinds.map(value => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: kinds.includes(value), onChange: () => setKinds(kinds.includes(value) ? kinds.filter(kind => kind !== value) : [...kinds, value]) }), t(examKindKeys[value])] }, value)) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('count'), _jsx("input", { type: "number", min: 1, max: 50, required: true, value: count, onChange: event => setCount(Number(event.target.value)) })] }), _jsxs("label", { children: [t('total'), _jsx("input", { type: "number", min: count, max: 10000, step: 1, required: true, value: points, onChange: event => setPoints(Number(event.target.value)) })] }), _jsxs("label", { children: [t('minutes'), _jsx("input", { type: "number", min: 0, max: 600, value: minutes, onChange: event => setMinutes(Number(event.target.value)) })] })] }), kind === 'quiz' && _jsxs("label", { className: css.choice, children: [_jsx("input", { type: "checkbox", checked: hints, onChange: event => setHints(event.target.checked) }), t('hintAllowed')] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('firstMode') }), _jsx("div", { className: css.choice, children: ['online', 'paper'].map(value => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "exam-mode", checked: mode === value, onChange: () => setMode(value) }), t(value)] }, value)) })] }), book.book.subject === 'math' && createMentalMathDraft && _jsxs("fieldset", { className: css.stack, children: [_jsx("legend", { children: t('mentalMathTitle') }), _jsx("p", { className: css.note, children: t('mentalMathHelp') }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('mentalMathTemplate'), _jsx("select", { value: mentalTemplate, onChange: event => {
                                                    const next = event.target.value;
                                                    setMentalTemplate(next);
                                                    setMentalCount(next === 'column-add-sub' || next === 'column-mul-div' || next === 'mixed-ops' ? 6 : 18);
                                                }, children: MENTAL_MATH_TEMPLATES.map(tpl => _jsx("option", { value: tpl, children: t(MENTAL_TEMPLATE_KEYS[tpl]) }, tpl)) })] }), _jsxs("label", { children: [t('count'), _jsx("input", { type: "number", min: 3, max: 36, value: mentalCount, onChange: event => setMentalCount(Number(event.target.value)) })] })] }), _jsx("div", { children: _jsx(Button, { type: "button", variant: "outline", disabled: busy || !lesson || !selected.length, onClick: buildMentalDraft, children: t('mentalMathCreate') }) })] })] }), _jsxs("aside", { className: css.summary, children: [_jsx("p", { children: t('intro') }), _jsx("p", { className: css.note, children: t('studentPrint') }), _jsx(Button, { type: "submit", disabled: busy || !lesson || !selected.length || !kinds.length, children: t(busy ? 'generating' : 'generate') }), retryGeneration && identity.current.lastRequest && _jsx(Button, { type: "button", variant: "outline", disabled: busy, onClick: () => { const request = { ...identity.current.lastRequest, requestId: crypto.randomUUID() }; identity.current.requestId = request.requestId; identity.current.lastRequest = request; generate(request); }, children: t('retryGeneration') })] })] });
}
export function questionAnswerRules(question) {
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
    };
}
/** All answer and rule edits appear exclusively in the scoring-guide tab. */
export function ExamDraftEditor({ version, book, change, t, disabled = false, sessionId, transcript }) {
    const options = book ? conceptOptions(book, version.subject) : [];
    const mathWarnings = version.subject === 'math' ? verifyMathDraftQuestions(version.questions) : [];
    const warningsByQuestion = new Map(mathWarnings.map(item => [item.questionId, item]));
    const update = (question) => {
        const questions = version.questions.map(item => item.id === question.id ? question : item);
        change({ ...version, questions, totalPoints: Math.round(questions.reduce((sum, item) => sum + item.maxPoints, 0) * 100) / 100 });
    };
    const updateRules = (question, patch) => {
        const rules = { ...questionAnswerRules(question), ...patch };
        const savedRules = version.subject === 'math'
            ? rules
            : { caseSensitive: rules.caseSensitive, ignoreSpaces: rules.ignoreSpaces, ignorePunctuation: rules.ignorePunctuation, ignoreHyphen: rules.ignoreHyphen, contractionInsensitive: rules.contractionInsensitive };
        update({ ...question, caseSensitive: rules.caseSensitive, normalizeSpaces: rules.ignoreSpaces, answerRules: savedRules });
    };
    const lessonById = new Map((book?.index?.lessons ?? []).map(item => [item.id, item]));
    const pageById = new Map((book?.pages ?? []).map(item => [item.id, item]));
    const optionLabels = options.map(option => {
        const lesson = lessonById.get(option.lessonId);
        const page = option.pageId ? pageById.get(option.pageId) : undefined;
        return `${lesson?.title ?? ''} · ${page?.printedPage || page?.position || ''} · ${option.conceptTitle}`;
    });
    return _jsxs("div", { className: css.stack, children: [mathWarnings.length > 0 && _jsxs("div", { className: css.mathWarn, role: "alert", children: [_jsxs("strong", { children: [t('mathDraftWarnTitle'), " (", mathWarnings.length, ")"] }), mathWarnings.map(item => _jsxs("p", { children: [item.questionId, ": ", item.message] }, item.questionId))] }), _jsxs("label", { children: [t('titleLabel'), _jsx("input", { disabled: disabled, maxLength: 200, value: version.title, onChange: event => change({ ...version, title: event.target.value }) })] }), version.questions.map((question, index) => {
                const rules = questionAnswerRules(question);
                const warn = warningsByQuestion.get(question.id);
                const reference = question.concepts[0];
                const selectedOption = options.findIndex(option => sameConcept(option, reference));
                return _jsxs("article", { className: css.question, children: [_jsxs("h3", { children: [t('question'), " ", index + 1, " \u00B7 ", t(examKindKeys[question.kind])] }), warn && _jsx("p", { className: css.mathWarn, role: "alert", children: warn.message }), (version.subject === 'english' || version.subject === 'chinese') && book && _jsx(QuestionAudioBinding, { question: question, book: book, update: update, t: t, disabled: disabled, sessionId: sessionId, transcript: transcript }, question.id), version.subject === 'math' && _jsx(QuestionDiagramEditor, { question: question, update: update, disabled: disabled, t: t }, `diag:${question.id}`), _jsxs("label", { children: [t('prompt'), _jsx("textarea", { disabled: disabled, rows: 3, value: question.prompt, maxLength: 4000, onChange: event => update({ ...question, prompt: event.target.value }) })] }), question.kind === 'single-choice' && _jsxs("label", { children: [t('options'), _jsx("textarea", { disabled: disabled, rows: 4, value: question.options.join('\n'), onChange: event => update({ ...question, options: event.target.value.split('\n') }) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('answer'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.acceptedAnswers.join('\n'), onChange: event => update({ ...question, acceptedAnswers: event.target.value.split('\n') }) })] }), _jsxs("label", { children: [t('points'), _jsx("input", { disabled: disabled, type: "number", min: 0.01, max: 1000, step: 0.01, value: question.maxPoints, onChange: event => update({ ...question, maxPoints: Number(event.target.value) }) })] })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('answerRules') }), _jsxs("div", { className: css.choice, children: [_jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: !rules.caseSensitive, onChange: event => updateRules(question, { caseSensitive: !event.target.checked }) }), t('ruleIgnoreCase')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.ignoreSpaces, onChange: event => updateRules(question, { ignoreSpaces: event.target.checked }) }), t('ruleIgnoreSpaces')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.ignorePunctuation, onChange: event => updateRules(question, { ignorePunctuation: event.target.checked }) }), t('ruleIgnorePunctuation')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.ignoreHyphen, onChange: event => updateRules(question, { ignoreHyphen: event.target.checked }) }), t('ruleIgnoreHyphen')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.contractionInsensitive, onChange: event => updateRules(question, { contractionInsensitive: event.target.checked }) }), t('ruleIgnoreContractions')] }), version.subject === 'math' && _jsxs(_Fragment, { children: [_jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.normalizeMathOperators, onChange: event => updateRules(question, { normalizeMathOperators: event.target.checked }) }), t('ruleMathOperators')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.normalizeTrailingZeros, onChange: event => updateRules(question, { normalizeTrailingZeros: event.target.checked }) }), t('ruleTrailingZeros')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.normalizeRemainder, onChange: event => updateRules(question, { normalizeRemainder: event.target.checked }) }), t('ruleRemainder')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.equivalentFractionDecimal, onChange: event => updateRules(question, { equivalentFractionDecimal: event.target.checked }) }), t('ruleFractionDecimal')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.normalizeUnitAlias, onChange: event => updateRules(question, { normalizeUnitAlias: event.target.checked }) }), t('ruleUnitAlias')] })] })] }), _jsx("small", { className: css.note, children: t('answerRulesHelp') })] }), _jsxs("label", { children: [t('rubric'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.rubric, onChange: event => update({ ...question, rubric: event.target.value }) })] }), _jsxs("label", { children: [t('hint'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.hint, onChange: event => update({ ...question, hint: event.target.value }) })] }), _jsxs("label", { children: [t('concept'), _jsxs("select", { disabled: disabled, value: selectedOption, onChange: event => {
                                        const option = options[Number(event.target.value)];
                                        if (option)
                                            update({ ...question, concepts: [option] });
                                    }, children: [selectedOption < 0 && _jsxs("option", { value: -1, disabled: true, children: [reference.conceptTitle, " \u00B7 ", disabled ? reference.lessonId : t('rebindConcept')] }), optionLabels.map((label, number) => _jsx("option", { value: number, children: label }, number))] })] })] }, question.id);
            })] });
}
/** Optional English listening prompt, edited only in the parent draft. */
function QuestionAudioBinding({ question, book, update, t, disabled, sessionId, transcript }) {
    const legacy = question.audio;
    const prompt = question.audioPrompt ?? (legacy ? { kind: 'recording', audioId: legacy.audioId, sha256: legacy.sha256, startSeconds: legacy.segmentStart, endSeconds: legacy.segmentEnd, showText: false } : undefined);
    const recordings = book.audio ?? [];
    const recording = recordings.find(row => row.id === prompt?.audioId && row.sha256 === prompt.sha256);
    const [reviewed, setReviewed] = useState(null), [error, setError] = useState('');
    useEffect(() => {
        setReviewed(null);
        setError('');
        if (!recording || !sessionId || !transcript)
            return;
        const controller = new AbortController();
        void transcript(sessionId, { action: 'read', bookId: book.book.id, audioId: recording.id, sha256: recording.sha256 }, controller.signal).then(value => {
            if (!controller.signal.aborted && value?.state === 'reviewed' && value.audioId === recording.id && value.sha256 === recording.sha256)
                setReviewed(value);
        }).catch(() => { if (!controller.signal.aborted)
            setError(t('listeningLoadFailed')); });
        return () => controller.abort();
    }, [recording, sessionId, transcript, book.book.id, t]);
    function change(audioPrompt) {
        const { audio: _audio, audioPrompt: _prompt, ...rest } = question;
        update({ ...rest, ...(audioPrompt ? { audioPrompt } : {}) });
    }
    return _jsxs("fieldset", { children: [_jsx("legend", { children: t('listeningOptional') }), _jsxs("label", { children: [t('listeningKind'), _jsxs("select", { disabled: disabled, value: prompt?.kind ?? '', onChange: event => {
                            if (event.target.value === 'tts')
                                change({ kind: 'tts', text: '', showText: false });
                            else if (event.target.value === 'recording')
                                change({ kind: 'recording', showText: false });
                            else
                                change(undefined);
                        }, children: [_jsx("option", { value: "", children: t('listeningNone') }), _jsx("option", { value: "tts", children: t('listeningTts') }), _jsx("option", { value: "recording", children: t('listeningRecording') })] })] }), prompt?.kind === 'recording' && _jsxs(_Fragment, { children: [_jsxs("label", { children: [t('listeningBind'), _jsxs("select", { disabled: disabled, value: prompt.audioId ?? '', onChange: event => {
                                    const selected = recordings.find(row => row.id === event.target.value);
                                    change({ ...prompt, audioId: selected?.id, sha256: selected?.sha256 });
                                }, children: [_jsx("option", { value: "", children: t('choose') }), recordings.map(row => _jsx("option", { value: row.id, children: row.title }, row.id))] })] }), reviewed && _jsxs("label", { children: [t('listeningSegment'), _jsxs("select", { disabled: disabled, value: reviewed.segments.find(row => row.start === prompt.startSeconds && row.end === prompt.endSeconds)?.id ?? '', onChange: event => {
                                    const segment = reviewed.segments.find(row => row.id === event.target.value);
                                    change({ ...prompt, startSeconds: segment?.start, endSeconds: segment?.end });
                                }, children: [_jsx("option", { value: "", children: t('listeningWhole') }), reviewed.segments.map(row => _jsxs("option", { value: row.id, children: [row.start, "\u2013", row.end, "s \u00B7 ", row.text] }, row.id))] })] }), ['startSeconds', 'endSeconds'].map(field => _jsxs("label", { children: [t(field === 'startSeconds' ? 'listeningStart' : 'listeningEnd'), _jsx("input", { type: "number", min: 0, step: 0.1, disabled: disabled, value: prompt[field] ?? '', onChange: event => change({ ...prompt, [field]: event.target.value === '' ? undefined : Number(event.target.value) }) })] }, field))] }), error && _jsx("p", { role: "alert", children: error }), prompt && _jsxs(_Fragment, { children: [_jsxs("label", { children: [t('listeningText'), _jsx("textarea", { disabled: disabled, maxLength: 1200, value: prompt.text ?? '', onChange: event => change({ ...prompt, text: event.target.value || undefined }) })] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: prompt.showText, onChange: event => change({ ...prompt, showText: event.target.checked }) }), t('listeningShowText')] })] })] });
}
/** Optional deterministic SVG diagram editor with one-click primary-math presets and live preview. */
function QuestionDiagramEditor({ question, update, disabled, t }) {
    const [draftJson, setDraftJson] = useState(() => question.mathDiagram ? JSON.stringify(question.mathDiagram, null, 2) : '');
    const [parseError, setParseError] = useState('');
    const currentKind = question.mathDiagram?.kind ?? '';
    function selectKind(nextKind) {
        setParseError('');
        if (!nextKind) {
            const { mathDiagram: _removed, ...rest } = question;
            setDraftJson('');
            update(rest);
            return;
        }
        const preset = MATH_DIAGRAM_PRESETS[nextKind];
        if (!preset)
            return;
        setDraftJson(JSON.stringify(preset, null, 2));
        update({ ...question, mathDiagram: preset });
    }
    function editJson(raw) {
        setDraftJson(raw);
        if (!raw.trim()) {
            setParseError('');
            const { mathDiagram: _removed, ...rest } = question;
            update(rest);
            return;
        }
        try {
            const parsed = mathDiagramSchema.parse(JSON.parse(raw));
            setParseError('');
            update({ ...question, mathDiagram: parsed });
        }
        catch {
            setParseError(t('mathDiagramInvalid'));
        }
    }
    return _jsxs("fieldset", { className: css.stack, children: [_jsx("legend", { children: t('mathDiagramTitle') }), _jsxs("select", { disabled: disabled, "aria-label": t('mathDiagramTitle'), value: currentKind, onChange: event => selectKind(event.target.value), children: [_jsx("option", { value: "", children: t('mathDiagramNone') }), Object.keys(DIAGRAM_KIND_KEYS).map(kind => _jsx("option", { value: kind, children: t(DIAGRAM_KIND_KEYS[kind]) }, kind))] }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram }), (question.mathDiagram || draftJson) && _jsxs("label", { children: [t('mathDiagramJson'), _jsx("textarea", { disabled: disabled, rows: 4, value: draftJson, onChange: event => editJson(event.target.value) })] }), parseError && _jsx("p", { className: css.mathWarn, role: "alert", children: parseError })] });
}
//# sourceMappingURL=exams-setup.js.map