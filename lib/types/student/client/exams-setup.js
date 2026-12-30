import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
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
/** Localized label keys for each exam question kind. */
export const examKindKeys = { 'single-choice': 'singleChoice', 'true-false': 'trueFalse', fill: 'fill', calculation: 'calculation', 'mental-math': 'mentalMath', 'written-calculation': 'writtenCalculation', 'word-problem': 'wordProblem', dictation: 'dictation', recitation: 'recitation', 'short-answer': 'shortAnswer' };
const MENTAL_TEMPLATE_KEYS = { 'add-sub-20': 'tplAddSub20', 'mul-div-table': 'tplMulDivTable', 'multi-digit-add-sub': 'tplMultiAddSub', 'multi-digit-mul-div': 'tplMultiMulDiv', 'division-remainder': 'tplDivRem', 'decimal-fraction': 'tplDecFrac', 'unit-conversion': 'tplUnitConv', 'column-add-sub': 'tplColAddSub', 'column-mul-div': 'tplColMulDiv', 'fill-box': 'tplFillBox', 'compare-ops': 'tplCompareOps', 'mixed-ops': 'tplMixedOps' };
const DIAGRAM_KIND_KEYS = { clock: 'diagramClock', 'number-line': 'diagramNumberLine', 'grid-shape': 'diagramGridShape', 'labeled-shape': 'diagramLabeledShape', 'bar-model': 'diagramBarModel', 'bar-chart': 'diagramBarChart' };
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
];
function ItemPickerFieldset({ legend, empty, items, picked, max, layout, keyOf, renderLabel, onChange, t }) {
    return _jsxs("fieldset", { children: [_jsxs("legend", { children: [legend, " \u00B7 ", t('sheetSelectedCount').replace('{n}', String(picked.length))] }), !items.length ? _jsx("p", { className: css.note, children: empty }) : _jsx("div", { className: layout === 'choice' ? css.choice : css.stack, children: items.map((item, idx) => {
                    const key = keyOf(item, idx), checked = picked.includes(key);
                    return _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: checked, disabled: !checked && picked.length >= max, onChange: e => onChange(prev => e.target.checked ? (typeof key === 'number' ? [...prev, key].sort((a, b) => Number(a) - Number(b)) : [...prev, key]) : prev.filter(id => id !== key)) }), renderLabel(item, idx)] }, String(key));
                }) })] });
}
/** Build a complete request from the confirmed index shown to the parent. */
export function ExamSetup({ books, busy, generate, createMentalMathDraft, createChineseSheet, listChineseWordbook, listChinesePassages, listChineseMistakes, createEnglishSheet, listEnglishWordbook, listEnglishMistakes, learnerGrade, onManageBooks, retryGeneration = false, t }) {
    const gradeDefaults = chineseGradeDefaults(learnerGrade), enGradeDefaults = englishGradeDefaults(learnerGrade);
    const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState(''), [conceptIds, setConceptIds] = useState(undefined);
    const [title, setTitle] = useState(''), [kind, setKind] = useState('quiz'), [mode, setMode] = useState('online');
    const [count, setCount] = useState(5), [points, setPoints] = useState(50), [minutes, setMinutes] = useState(0), [hints, setHints] = useState(true);
    const [kinds, setKinds] = useState(['single-choice', 'fill']);
    const [mentalTemplate, setMentalTemplate] = useState('add-sub-20'), [mentalCount, setMentalCount] = useState(18);
    const [setupMode, setSetupMode] = useState('standard');
    const [sheetSource, setSheetSource] = useState('wordbook'), [sheetStyle, setSheetStyle] = useState(gradeDefaults.defaultDictationStyle);
    const [sheetMode, setSheetMode] = useState('paper'), [sheetAudio, setSheetAudio] = useState(true), [sheetMask, setSheetMask] = useState('clue'), [sheetPoints, setSheetPoints] = useState(10);
    const [wordEntries, setWordEntries] = useState([]), [pickedWordIds, setPickedWordIds] = useState([]);
    const [lessonSegments, setLessonSegments] = useState([]), [pickedSegments, setPickedSegments] = useState([]);
    const [mistakeEntries, setMistakeEntries] = useState([]), [pickedMistakeIds, setPickedMistakeIds] = useState([]);
    const [enSheetSource, setEnSheetSource] = useState('wordbook'), [enSheetFormat, setEnSheetFormat] = useState('listen-spell');
    const [enSheetStyle, setEnSheetStyle] = useState(enGradeDefaults.defaultDictationStyle), [enSheetMeaning, setEnSheetMeaning] = useState(true);
    const [enWordEntries, setEnWordEntries] = useState([]), [pickedEnWordIds, setPickedEnWordIds] = useState([]);
    const [enMistakeEntries, setEnMistakeEntries] = useState([]), [pickedEnMistakeIds, setPickedEnMistakeIds] = useState([]);
    const identity = useRef({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' });
    const sheetIdentity = useRef({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' });
    const available = books.filter(b => b.book.enabled !== false && b.indexState === 'current' && b.index);
    const book = available.find(item => item.book.id === bookId) ?? available[0];
    const lessons = book?.index?.lessons.filter(l => !l.supplemental && l.pageIds.every(id => book.pages.some(p => p.id === id && p.status === 'confirmed' && p.hasContent))) ?? [];
    const lesson = lessons.find(item => item.id === lessonId) ?? lessons[0];
    const concepts = book?.index?.concepts.filter(c => c.sources.some(s => s.lessonId === lesson?.id)) ?? [];
    const selected = (conceptIds ?? concepts.map(c => c.id)).filter(id => concepts.some(c => c.id === id));
    const visibleKinds = book?.book.subject === 'math' ? ['single-choice', 'true-false', 'fill', 'calculation', 'mental-math', 'written-calculation', 'word-problem'] : book?.book.subject === 'chinese' || book?.book.subject === 'english' ? ['single-choice', 'true-false', 'fill', 'short-answer'] : ['single-choice', 'true-false', 'fill', 'calculation'];
    const isChineseBook = book?.book.subject === 'chinese' && !!createChineseSheet;
    const isEnglishBook = book?.book.subject === 'english' && !!createEnglishSheet;
    useEffect(() => { setSheetStyle(gradeDefaults.defaultDictationStyle); }, [gradeDefaults.band]);
    useEffect(() => { setEnSheetStyle(enGradeDefaults.defaultDictationStyle); }, [enGradeDefaults.band]);
    useEffect(() => {
        if ((setupMode === 'chinese-sheet' && !isChineseBook) || (setupMode === 'english-sheet' && !isEnglishBook)) {
            setSetupMode('standard');
            return;
        }
        if (!book)
            return;
        let alive = true;
        function loadInto(loader, setItems, setPicked, transform, pick) {
            void loader.then(rows => { if (!alive)
                return; const items = transform(rows); setItems(items); setPicked(pick(items)); })
                .catch(() => { if (alive) {
                setItems([]);
                setPicked([]);
            } });
        }
        if (setupMode === 'chinese-sheet') {
            if (sheetSource === 'wordbook' && listChineseWordbook)
                loadInto(listChineseWordbook(book.book.id), setWordEntries, setPickedWordIds, rows => rows.filter(e => entryConcepts(book, 'chinese', e, lesson?.id ?? '').length > 0), items => items.slice(0, 12).map(i => i.id));
            else if (sheetSource === 'lesson' && lesson && listChinesePassages)
                loadInto(listChinesePassages(book.book.id, lesson.id), setLessonSegments, setPickedSegments, rows => rows, items => items.slice(0, 4).map((_, idx) => idx));
            else if (sheetSource === 'mistakes' && listChineseMistakes)
                loadInto(listChineseMistakes(), setMistakeEntries, setPickedMistakeIds, rows => rows, items => items.slice(0, 12).map(i => i.id));
        }
        else if (setupMode === 'english-sheet') {
            if (enSheetSource === 'wordbook' && listEnglishWordbook)
                loadInto(listEnglishWordbook(book.book.id), setEnWordEntries, setPickedEnWordIds, rows => rows.filter(e => entryConcepts(book, 'english', e, lesson?.id ?? '').length > 0), items => items.slice(0, 12).map(i => i.id));
            else if (enSheetSource === 'mistakes' && listEnglishMistakes)
                loadInto(listEnglishMistakes(), setEnMistakeEntries, setPickedEnMistakeIds, rows => rows, items => items.slice(0, 12).map(i => i.id));
        }
        return () => { alive = false; };
    }, [isChineseBook, isEnglishBook, setupMode, sheetSource, enSheetSource, book?.book.id, lesson?.id]);
    if (!book)
        return _jsxs("div", { className: css.summary, children: [_jsx("p", { className: css.note, children: t('noBook') }), onManageBooks && _jsx("div", { className: css.actions, children: _jsx(Button, { size: "sm", variant: "primary", onClick: onManageBooks, children: t('openManageBooks') }) })] });
    const bookLessonFields = _jsxs(_Fragment, { children: [_jsxs("label", { children: [t('book'), _jsx("select", { value: book.book.id, onChange: e => { setBookId(e.target.value); setLessonId(''); setConceptIds(undefined); }, children: available.map(item => _jsxs("option", { value: item.book.id, children: [item.book.title, " \u00B7 ", t(item.book.subject)] }, item.book.id)) })] }), _jsxs("label", { children: [t('lesson'), _jsx("select", { value: lesson?.id ?? '', onChange: e => { setLessonId(e.target.value); setConceptIds(undefined); }, children: lessons.map(item => _jsx("option", { value: item.id, children: item.title }, item.id)) })] })] });
    const renderMistakeLabel = (item) => _jsxs(_Fragment, { children: [" ", _jsx("strong", { children: item.reference }), " ", _jsxs("small", { children: ["\uFF08", t('sheetMistakePrev').replace('{a}', item.answer || t('sheetMistakeBlank')), "\uFF09"] })] });
    function submitSheet(fields, dispatch) {
        const key = JSON.stringify(fields);
        if (sheetIdentity.current.key && sheetIdentity.current.key !== key)
            sheetIdentity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key };
        sheetIdentity.current.key = key;
        dispatch({ ...fields, paperId: sheetIdentity.current.paperId, requestId: sheetIdentity.current.requestId });
    }
    function renderSheetForm(cfg) {
        return _jsxs("form", { className: css.setup, onSubmit: e => { e.preventDefault(); cfg.onSubmit(); }, children: [_jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.choice, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setSetupMode('standard'), children: t('setupModeStandard') }), _jsx(Button, { type: "button", size: "sm", variant: "primary", "aria-pressed": "true", children: cfg.modeLabel })] }), _jsxs("label", { children: [t('titleLabel'), _jsx("input", { maxLength: 200, value: title, placeholder: cfg.placeholder, onChange: e => setTitle(e.target.value) })] }), bookLessonFields, cfg.controls, _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('sheetPointsPerItem'), _jsx("input", { type: "number", min: 1, max: 100, value: sheetPoints, onChange: e => setSheetPoints(Number(e.target.value)) })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('firstMode') }), _jsx("div", { className: css.choice, children: ['paper', 'online'].map(v => _jsxs("label", { children: [_jsx("input", { type: "radio", name: cfg.radioName, checked: sheetMode === v, onChange: () => setSheetMode(v) }), t(v)] }, v)) })] })] }), _jsxs("label", { className: css.choice, children: [_jsx("input", { type: "checkbox", checked: sheetAudio, onChange: e => setSheetAudio(e.target.checked) }), t('sheetIncludeAudio')] }), cfg.picker] }), _jsxs("aside", { className: css.summary, children: [_jsx("p", { children: t('intro') }), _jsx("p", { className: css.note, children: t('studentPrint') }), _jsx(Button, { type: "submit", disabled: !cfg.canSubmit, children: cfg.submitLabel })] })] });
    }
    if (isChineseBook && setupMode === 'chinese-sheet') {
        const selectedCount = sheetSource === 'wordbook' ? pickedWordIds.length : sheetSource === 'mistakes' ? pickedMistakeIds.length : pickedSegments.length;
        const canSubmit = !busy && !!lesson && !!book.index && selectedCount > 0 && concepts.length > 0;
        return renderSheetForm({
            modeLabel: t('setupModeChineseSheet'), placeholder: `${lesson?.title ?? ''} · ${t(sheetSource === 'lesson' ? 'recitation' : 'dictation')}`,
            radioName: 'zh-sheet-mode', canSubmit, submitLabel: t(busy ? 'sheetCreating' : 'sheetCreate'),
            onSubmit() {
                if (!canSubmit || !lesson || !book.index)
                    return;
                submitSheet({
                    title: title.trim() || `${lesson.title} · ${t(sheetSource === 'lesson' ? 'recitation' : 'dictation')}`,
                    bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256, source: sheetSource,
                    style: sheetSource === 'lesson' && sheetStyle === 'pinyin-tianzi' ? 'recitation-lines' : sheetStyle,
                    firstMode: sheetMode, includeAudioPrompt: sheetAudio, maskMode: sheetMask, pointsPerQuestion: sheetPoints,
                    ...(sheetSource === 'wordbook' ? { entryIds: pickedWordIds } : sheetSource === 'mistakes' ? { mistakeIds: pickedMistakeIds } : { segmentIndexes: pickedSegments }),
                }, createChineseSheet);
            },
            controls: _jsxs(_Fragment, { children: [_jsxs("div", { className: css.choice, children: [_jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-source", checked: sheetSource === 'wordbook', onChange: () => { setSheetSource('wordbook'); setSheetStyle(gradeDefaults.defaultDictationStyle); } }), t('sheetSourceWordbook')] }), _jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-source", checked: sheetSource === 'lesson', onChange: () => { setSheetSource('lesson'); setSheetStyle('recitation-lines'); } }), t('sheetSourceLesson')] }), listChineseMistakes && _jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-source", checked: sheetSource === 'mistakes', onChange: () => { setSheetSource('mistakes'); setSheetStyle('tianzi'); } }), t('sheetSourceMistakes')] })] }), _jsxs("label", { children: [t('sheetStyle'), _jsxs("select", { value: sheetStyle, onChange: e => setSheetStyle(e.target.value), children: [sheetSource !== 'lesson' && _jsx("option", { value: "pinyin-tianzi", children: t('sheetStylePinyinTianzi') }), _jsx("option", { value: "tianzi", children: t('sheetStyleTianzi') }), _jsx("option", { value: "recitation-lines", children: t('sheetStyleRecitationLines') })] })] }), sheetSource === 'lesson' && _jsxs("div", { className: css.choice, children: [_jsxs("span", { children: [t('sheetMaskMode'), ":"] }), ['clue', 'blind'].map(v => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "zh-sheet-mask", checked: sheetMask === v, onChange: () => setSheetMask(v) }), t(v === 'clue' ? 'sheetMaskClue' : 'sheetMaskBlind')] }, v))] })] }),
            picker: sheetSource === 'wordbook'
                ? _jsx(ItemPickerFieldset, { legend: t('sheetSourceWordbook'), empty: t('sheetWordbookEmpty'), items: wordEntries, picked: pickedWordIds, max: 24, layout: "choice", keyOf: e => e.id, renderLabel: e => _jsxs(_Fragment, { children: [e.term, e.pinyin ? `（${e.pinyin}）` : ''] }), onChange: setPickedWordIds, t: t })
                : sheetSource === 'mistakes'
                    ? _jsx(ItemPickerFieldset, { legend: t('sheetSourceMistakes'), empty: t('sheetMistakesEmpty'), items: mistakeEntries, picked: pickedMistakeIds, max: 24, layout: "stack", keyOf: i => i.id, renderLabel: renderMistakeLabel, onChange: setPickedMistakeIds, t: t })
                    : _jsx(ItemPickerFieldset, { legend: t('sheetSourceLesson'), empty: t('sheetLessonEmpty'), items: lessonSegments, picked: pickedSegments, max: 12, layout: "stack", keyOf: (_, idx) => idx, renderLabel: (seg, idx) => _jsxs(_Fragment, { children: [" ", idx + 1, ". ", seg.text] }), onChange: setPickedSegments, t: t }),
        });
    }
    if (isEnglishBook && setupMode === 'english-sheet') {
        const selectedCount = enSheetSource === 'wordbook' ? pickedEnWordIds.length : pickedEnMistakeIds.length;
        const canSubmit = !busy && !!lesson && !!book.index && selectedCount > 0 && concepts.length > 0;
        return renderSheetForm({
            modeLabel: t('setupModeEnglishSheet'), placeholder: `${lesson?.title ?? ''} · ${t('setupModeEnglishSheet')}`,
            radioName: 'en-sheet-mode', canSubmit, submitLabel: t(busy ? 'enSheetCreating' : 'enSheetCreate'),
            onSubmit() {
                if (!canSubmit || !lesson || !book.index)
                    return;
                submitSheet({
                    title: title.trim() || `${lesson.title} · ${t('setupModeEnglishSheet')}`,
                    bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256,
                    source: enSheetSource, mode: enSheetFormat, style: enSheetStyle, firstMode: sheetMode,
                    includeAudioPrompt: sheetAudio, includeMeaningPrompt: enSheetMeaning, pointsPerQuestion: sheetPoints,
                    ...(enSheetSource === 'wordbook' ? { entryIds: pickedEnWordIds } : { mistakeIds: pickedEnMistakeIds }),
                }, createEnglishSheet);
            },
            controls: _jsxs(_Fragment, { children: [_jsxs("div", { className: css.choice, children: [_jsxs("label", { children: [_jsx("input", { type: "radio", name: "en-sheet-source", checked: enSheetSource === 'wordbook', onChange: () => setEnSheetSource('wordbook') }), t('enSheetSourceWordbook')] }), listEnglishMistakes && _jsxs("label", { children: [_jsx("input", { type: "radio", name: "en-sheet-source", checked: enSheetSource === 'mistakes', onChange: () => setEnSheetSource('mistakes') }), t('enSheetSourceMistakes')] })] }), _jsxs("label", { children: [t('enSheetModeLabel'), _jsxs("select", { value: enSheetFormat, onChange: e => setEnSheetFormat(e.target.value), children: [_jsx("option", { value: "listen-spell", children: t('enSheetModeListen') }), _jsx("option", { value: "meaning-spell", children: t('enSheetModeMeaning') }), _jsx("option", { value: "context-cloze", children: t('enSheetModeCloze') })] })] }), _jsxs("label", { children: [t('sheetStyle'), _jsxs("select", { value: enSheetStyle, onChange: e => setEnSheetStyle(e.target.value), children: [_jsx("option", { value: "four-line", children: t('enSheetStyleFourLine') }), _jsx("option", { value: "lined", children: t('enSheetStyleLined') })] })] })] }),
            picker: _jsxs(_Fragment, { children: [enSheetFormat === 'listen-spell' && _jsxs("label", { className: css.choice, children: [_jsx("input", { type: "checkbox", checked: enSheetMeaning, onChange: e => setEnSheetMeaning(e.target.checked) }), t('enSheetIncludeMeaning')] }), enSheetSource === 'wordbook'
                        ? _jsx(ItemPickerFieldset, { legend: t('enSheetSourceWordbook'), empty: t('enSheetWordbookEmpty'), items: enWordEntries, picked: pickedEnWordIds, max: 24, layout: "choice", keyOf: e => e.id, renderLabel: e => _jsxs(_Fragment, { children: [e.term, e.meaning ? `（${e.meaning}）` : ''] }), onChange: setPickedEnWordIds, t: t })
                        : _jsx(ItemPickerFieldset, { legend: t('enSheetSourceMistakes'), empty: t('enSheetMistakesEmpty'), items: enMistakeEntries, picked: pickedEnMistakeIds, max: 24, layout: "stack", keyOf: i => i.id, renderLabel: renderMistakeLabel, onChange: setPickedEnMistakeIds, t: t })] }),
        });
    }
    function buildMentalDraft() {
        if (!book?.index || !lesson || !createMentalMathDraft)
            return;
        const firstConcept = concepts.find(item => selected.includes(item.id)) ?? concepts[0];
        if (!firstConcept)
            return;
        const source = firstConcept.sources.find(item => item.lessonId === lesson.id) ?? firstConcept.sources[0];
        const page = book.pages.find(item => item.id === source?.pageId);
        createMentalMathDraft(buildDeterministicMentalMathDraft({
            paperId: crypto.randomUUID(), title: title.trim() || `${lesson.title} · ${t(MENTAL_TEMPLATE_KEYS[mentalTemplate])}`, bookId: book.book.id, scopeTitle: lesson.title, firstMode: mode,
            rules: { kind, feedback: kind === 'quiz' ? 'per-question' : 'after-submit', timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints },
            template: mentalTemplate, count: Math.max(6, Math.min(36, mentalCount)), totalPoints: points, seed: Math.max(1, Date.now() % 2_000_000_000),
        }, {
            bookId: book.book.id, indexSha256: book.index.review.candidateSha256, lessonId: lesson.id, conceptId: firstConcept.id, conceptTitle: firstConcept.name,
            ...(source?.pageId ? { pageId: source.pageId } : {}), ...(page?.contentSha256 ? { contentSha256: page.contentSha256 } : {}),
        }));
    }
    const sheetToggle = isChineseBook ? { mode: 'chinese-sheet', label: 'setupModeChineseSheet' } : isEnglishBook ? { mode: 'english-sheet', label: 'setupModeEnglishSheet' } : undefined;
    return _jsxs("form", { className: css.setup, onSubmit: event => {
            event.preventDefault();
            if (!lesson || !book.index)
                return;
            const activeKinds = kinds.filter(item => visibleKinds.includes(item));
            const fields = { title: title.trim() || `${lesson.title} · ${t(kind)}`, subject: book.book.subject, bookId: book.book.id, firstMode: mode, scopeTitle: lesson.title, indexSha256: book.index.review.candidateSha256,
                lessonIds: [lesson.id], conceptIds: selected, rules: { kind, feedback: kind === 'quiz' ? 'per-question' : 'after-submit', timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints }, questionKinds: activeKinds.length ? activeKinds : ['single-choice'], questionCount: count, totalPoints: points };
            const key = JSON.stringify(fields);
            if (identity.current.key && identity.current.key !== key)
                identity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key };
            identity.current.key = key;
            const request = { ...fields, paperId: identity.current.paperId, requestId: identity.current.requestId };
            identity.current.lastRequest = request;
            generate(request);
        }, children: [_jsxs("section", { className: css.stack, children: [sheetToggle && _jsxs("div", { className: css.choice, children: [_jsx(Button, { type: "button", size: "sm", variant: "primary", "aria-pressed": "true", onClick: () => setSetupMode('standard'), children: t('setupModeStandard') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setSetupMode(sheetToggle.mode), children: t(sheetToggle.label) })] }), _jsxs("label", { children: [t('titleLabel'), _jsx("input", { maxLength: 200, value: title, placeholder: lesson?.title, onChange: e => setTitle(e.target.value) })] }), _jsx("div", { className: css.choice, children: ['quiz', 'exam'].map(v => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "exam-kind", checked: kind === v, onChange: () => setKind(v) }), t(v)] }, v)) }), _jsx("p", { className: css.note, children: t(kind === 'quiz' ? 'quizHelp' : 'examHelp') }), bookLessonFields, _jsxs("fieldset", { children: [_jsx("legend", { children: t('concepts') }), _jsx("div", { className: css.choice, children: concepts.map(c => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: selected.includes(c.id), onChange: () => setConceptIds(selected.includes(c.id) ? selected.filter(id => id !== c.id) : [...selected, c.id]) }), c.name] }, c.id)) }), !concepts.length && _jsx("p", { children: t('noConcept') })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('kinds') }), _jsx("div", { className: css.choice, children: visibleKinds.map(v => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: kinds.includes(v), onChange: () => setKinds(kinds.includes(v) ? kinds.filter(k => k !== v) : [...kinds, v]) }), t(examKindKeys[v])] }, v)) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('count'), _jsx("input", { type: "number", min: 1, max: 50, required: true, value: count, onChange: e => setCount(Number(e.target.value)) })] }), _jsxs("label", { children: [t('total'), _jsx("input", { type: "number", min: count, max: 10000, step: 1, required: true, value: points, onChange: e => setPoints(Number(e.target.value)) })] }), _jsxs("label", { children: [t('minutes'), _jsx("input", { type: "number", min: 0, max: 600, value: minutes, onChange: e => setMinutes(Number(e.target.value)) })] })] }), kind === 'quiz' && _jsxs("label", { className: css.choice, children: [_jsx("input", { type: "checkbox", checked: hints, onChange: e => setHints(e.target.checked) }), t('hintAllowed')] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('firstMode') }), _jsx("div", { className: css.choice, children: ['online', 'paper'].map(v => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "exam-mode", checked: mode === v, onChange: () => setMode(v) }), t(v)] }, v)) })] }), book.book.subject === 'math' && createMentalMathDraft && _jsxs("fieldset", { className: css.stack, children: [_jsx("legend", { children: t('mentalMathTitle') }), _jsx("p", { className: css.note, children: t('mentalMathHelp') }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('mentalMathTemplate'), _jsx("select", { value: mentalTemplate, onChange: e => { const next = e.target.value; setMentalTemplate(next); setMentalCount(next === 'column-add-sub' || next === 'column-mul-div' || next === 'mixed-ops' ? 6 : 18); }, children: MENTAL_MATH_TEMPLATES.map(tpl => _jsx("option", { value: tpl, children: t(MENTAL_TEMPLATE_KEYS[tpl]) }, tpl)) })] }), _jsxs("label", { children: [t('count'), _jsx("input", { type: "number", min: 3, max: 36, value: mentalCount, onChange: e => setMentalCount(Number(e.target.value)) })] })] }), _jsx("div", { children: _jsx(Button, { type: "button", variant: "outline", disabled: busy || !lesson || !selected.length, onClick: buildMentalDraft, children: t('mentalMathCreate') }) })] })] }), _jsxs("aside", { className: css.summary, children: [_jsx("p", { children: t('intro') }), _jsx("p", { className: css.note, children: t('studentPrint') }), _jsx(Button, { type: "submit", disabled: busy || !lesson || !selected.length || !kinds.length, children: t(busy ? 'generating' : 'generate') }), retryGeneration && identity.current.lastRequest && _jsx(Button, { type: "button", variant: "outline", disabled: busy, onClick: () => { const request = { ...identity.current.lastRequest, requestId: crypto.randomUUID() }; identity.current.requestId = request.requestId; identity.current.lastRequest = request; generate(request); }, children: t('retryGeneration') })] })] });
}
/** Resolve normalized answer-comparison flags for a question with safe defaults. */
export function questionAnswerRules(question) {
    const r = question.answerRules;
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
        const savedRules = version.subject === 'math' ? rules : { caseSensitive: rules.caseSensitive, ignoreSpaces: rules.ignoreSpaces, ignorePunctuation: rules.ignorePunctuation, ignoreHyphen: rules.ignoreHyphen, contractionInsensitive: rules.contractionInsensitive };
        update({ ...question, caseSensitive: rules.caseSensitive, normalizeSpaces: rules.ignoreSpaces, answerRules: savedRules });
    };
    const lessonById = new Map((book?.index?.lessons ?? []).map(item => [item.id, item]));
    const pageById = new Map((book?.pages ?? []).map(item => [item.id, item]));
    const optionLabels = options.map(o => `${lessonById.get(o.lessonId)?.title ?? ''} · ${(o.pageId ? pageById.get(o.pageId)?.printedPage || pageById.get(o.pageId)?.position : '') || ''} · ${o.conceptTitle}`);
    return _jsxs("div", { className: css.stack, children: [mathWarnings.length > 0 && _jsxs("div", { className: css.mathWarn, role: "alert", children: [_jsxs("strong", { children: [t('mathDraftWarnTitle'), " (", mathWarnings.length, ")"] }), mathWarnings.map(item => _jsxs("p", { children: [item.questionId, ": ", item.message] }, item.questionId))] }), _jsxs("label", { children: [t('titleLabel'), _jsx("input", { disabled: disabled, maxLength: 200, value: version.title, onChange: e => change({ ...version, title: e.target.value }) })] }), version.questions.map((question, index) => {
                const rules = questionAnswerRules(question), warn = warningsByQuestion.get(question.id), reference = question.workbookRef ? undefined : question.concepts[0], selectedOption = reference ? options.findIndex(o => sameConcept(o, reference)) : -1;
                const linkedCount = question.workbookRef?.knowledgePointIds?.length;
                return _jsxs("article", { className: css.question, children: [_jsxs("h3", { children: [t('question'), " ", index + 1, " \u00B7 ", t(examKindKeys[question.kind])] }), warn && _jsx("p", { className: css.mathWarn, role: "alert", children: warn.message }), (version.subject === 'english' || version.subject === 'chinese') && book && _jsx(QuestionAudioBinding, { question: question, book: book, update: update, t: t, disabled: disabled, sessionId: sessionId, transcript: transcript }, question.id), version.subject === 'math' && _jsx(QuestionDiagramEditor, { question: question, update: update, disabled: disabled, t: t }, `diag:${question.id}`), _jsxs("label", { children: [t('prompt'), _jsx("textarea", { disabled: disabled || question.workbookRef?.questionIndex !== undefined, rows: 3, value: question.prompt, maxLength: 4000, onChange: e => update({ ...question, prompt: e.target.value }) })] }), question.kind === 'single-choice' && _jsxs("label", { children: [t('options'), _jsx("textarea", { disabled: disabled, rows: 4, value: question.options.join('\n'), onChange: e => update({ ...question, options: e.target.value.split('\n') }) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('answer'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.acceptedAnswers.join('\n'), onChange: e => update({ ...question, acceptedAnswers: e.target.value.split('\n') }) })] }), _jsxs("label", { children: [t('points'), _jsx("input", { disabled: disabled, type: "number", min: 0.01, max: 1000, step: 0.01, value: question.maxPoints, onChange: e => update({ ...question, maxPoints: Number(e.target.value) }) })] })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('answerRules') }), _jsx("div", { className: css.choice, children: ANSWER_RULE_DEFS.filter(def => !def.mathOnly || version.subject === 'math').map(def => {
                                        const checked = def.inverted ? !rules[def.key] : rules[def.key];
                                        return _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: checked, onChange: e => updateRules(question, { [def.key]: def.inverted ? !e.target.checked : e.target.checked }) }), t(def.label)] }, def.key);
                                    }) }), _jsx("small", { className: css.note, children: t('answerRulesHelp') })] }), _jsxs("label", { children: [t('rubric'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.rubric, onChange: e => update({ ...question, rubric: e.target.value }) })] }), _jsxs("label", { children: [t('hint'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.hint, onChange: e => update({ ...question, hint: e.target.value }) })] }), question.workbookRef ? _jsxs("small", { className: css.note, children: [t('concept'), " \u00B7 ", [linkedCount, ...question.concepts.map(c => c.conceptTitle)].filter(Boolean).join(' · ') || t('unlinkedQuestion')] }) :
                            _jsxs("label", { children: [t('concept'), _jsxs("select", { disabled: disabled, value: selectedOption, onChange: e => { const o = options[Number(e.target.value)]; if (o)
                                            update({ ...question, concepts: [o] }); }, children: [selectedOption < 0 && _jsx("option", { value: -1, disabled: true, children: reference ? reference.conceptTitle + ' · ' + (disabled ? reference.lessonId : t('rebindConcept')) : t('unlinkedQuestion') }), optionLabels.map((label, number) => _jsx("option", { value: number, children: label }, number))] })] })] }, question.id);
            })] });
}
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
        const ctl = new AbortController();
        void transcript(sessionId, { action: 'read', bookId: book.book.id, audioId: recording.id, sha256: recording.sha256 }, ctl.signal).then(value => {
            if (!ctl.signal.aborted && value?.state === 'reviewed' && value.audioId === recording.id && value.sha256 === recording.sha256)
                setReviewed(value);
        }).catch(() => { if (!ctl.signal.aborted)
            setError(t('listeningLoadFailed')); });
        return () => ctl.abort();
    }, [recording, sessionId, transcript, book.book.id, t]);
    function change(audioPrompt) { const { audio: _a, audioPrompt: _p, ...rest } = question; update({ ...rest, ...(audioPrompt ? { audioPrompt } : {}) }); }
    return _jsxs("fieldset", { children: [_jsx("legend", { children: t('listeningOptional') }), _jsxs("label", { children: [t('listeningKind'), _jsxs("select", { disabled: disabled, value: prompt?.kind ?? '', onChange: e => change(e.target.value === 'tts' ? { kind: 'tts', text: '', showText: false } : e.target.value === 'recording' ? { kind: 'recording', showText: false } : undefined), children: [_jsx("option", { value: "", children: t('listeningNone') }), _jsx("option", { value: "tts", children: t('listeningTts') }), _jsx("option", { value: "recording", children: t('listeningRecording') })] })] }), prompt?.kind === 'recording' && _jsxs(_Fragment, { children: [_jsxs("label", { children: [t('listeningBind'), _jsxs("select", { disabled: disabled, value: prompt.audioId ?? '', onChange: e => { const sel = recordings.find(row => row.id === e.target.value); change({ ...prompt, audioId: sel?.id, sha256: sel?.sha256 }); }, children: [_jsx("option", { value: "", children: t('choose') }), recordings.map(row => _jsx("option", { value: row.id, children: row.title }, row.id))] })] }), reviewed && _jsxs("label", { children: [t('listeningSegment'), _jsxs("select", { disabled: disabled, value: reviewed.segments.find(row => row.start === prompt.startSeconds && row.end === prompt.endSeconds)?.id ?? '', onChange: e => { const seg = reviewed.segments.find(row => row.id === e.target.value); change({ ...prompt, startSeconds: seg?.start, endSeconds: seg?.end }); }, children: [_jsx("option", { value: "", children: t('listeningWhole') }), reviewed.segments.map(row => _jsxs("option", { value: row.id, children: [row.start, "\u2013", row.end, "s \u00B7 ", row.text] }, row.id))] })] }), ['startSeconds', 'endSeconds'].map(field => _jsxs("label", { children: [t(field === 'startSeconds' ? 'listeningStart' : 'listeningEnd'), _jsx("input", { type: "number", min: 0, step: 0.1, disabled: disabled, value: prompt[field] ?? '', onChange: e => change({ ...prompt, [field]: e.target.value === '' ? undefined : Number(e.target.value) }) })] }, field))] }), error && _jsx("p", { role: "alert", children: error }), prompt && _jsxs(_Fragment, { children: [_jsxs("label", { children: [t('listeningText'), _jsx("textarea", { disabled: disabled, maxLength: 1200, value: prompt.text ?? '', onChange: e => change({ ...prompt, text: e.target.value || undefined }) })] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: prompt.showText, onChange: e => change({ ...prompt, showText: e.target.checked }) }), t('listeningShowText')] })] })] });
}
function QuestionDiagramEditor({ question, update, disabled, t }) {
    const [draftJson, setDraftJson] = useState(() => question.mathDiagram ? JSON.stringify(question.mathDiagram, null, 2) : '');
    const [parseError, setParseError] = useState('');
    const removeDiagram = () => { const { mathDiagram: _removed, ...rest } = question; update(rest); };
    function selectKind(nextKind) {
        setParseError('');
        if (!nextKind) {
            setDraftJson('');
            removeDiagram();
            return;
        }
        const preset = MATH_DIAGRAM_PRESETS[nextKind];
        if (preset) {
            setDraftJson(JSON.stringify(preset, null, 2));
            update({ ...question, mathDiagram: preset });
        }
    }
    function editJson(raw) {
        setDraftJson(raw);
        if (!raw.trim()) {
            setParseError('');
            removeDiagram();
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
    return _jsxs("fieldset", { className: css.stack, children: [_jsx("legend", { children: t('mathDiagramTitle') }), _jsxs("select", { disabled: disabled, "aria-label": t('mathDiagramTitle'), value: question.mathDiagram?.kind ?? '', onChange: e => selectKind(e.target.value), children: [_jsx("option", { value: "", children: t('mathDiagramNone') }), Object.keys(DIAGRAM_KIND_KEYS).map(kind => _jsx("option", { value: kind, children: t(DIAGRAM_KIND_KEYS[kind]) }, kind))] }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram }), (question.mathDiagram || draftJson) && _jsxs("label", { children: [t('mathDiagramJson'), _jsx("textarea", { disabled: disabled, rows: 4, value: draftJson, onChange: e => editJson(e.target.value) })] }), parseError && _jsx("p", { className: css.mathWarn, role: "alert", children: parseError })] });
}
//# sourceMappingURL=exams-setup.js.map