import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Parent-selected textbook scope and editable question drafts. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './exams.module.css';
export const examKindKeys = { 'single-choice': 'singleChoice', 'true-false': 'trueFalse', fill: 'fill', calculation: 'calculation' };
/** Build a complete request from the confirmed index shown to the parent. */
export function ExamSetup({ books, busy, generate, onManageBooks, retryGeneration = false, t }) {
    const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState(''), [conceptIds, setConceptIds] = useState(undefined);
    const [title, setTitle] = useState(''), [kind, setKind] = useState('quiz'), [mode, setMode] = useState('online');
    const [count, setCount] = useState(5), [points, setPoints] = useState(50), [minutes, setMinutes] = useState(0), [hints, setHints] = useState(true);
    const [kinds, setKinds] = useState(['single-choice', 'fill']);
    const identity = useRef({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' });
    const available = books.filter(book => book.book.enabled !== false && book.indexState === 'current' && book.index);
    const book = available.find(item => item.book.id === bookId) ?? available[0];
    const lessons = book?.index?.lessons.filter(lesson => !lesson.supplemental && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))) ?? [];
    const lesson = lessons.find(item => item.id === lessonId) ?? lessons[0];
    const concepts = book?.index?.concepts.filter(concept => concept.sources.some(source => source.lessonId === lesson?.id)) ?? [];
    const selected = (conceptIds ?? concepts.map(concept => concept.id)).filter(id => concepts.some(concept => concept.id === id));
    if (!book)
        return _jsxs("div", { className: css.summary, children: [_jsx("p", { className: css.note, children: t('noBook') }), onManageBooks && _jsx("div", { className: css.actions, children: _jsx(Button, { size: "sm", variant: "primary", onClick: onManageBooks, children: t('openManageBooks') }) })] });
    return _jsxs("form", { className: css.setup, onSubmit: event => {
            event.preventDefault();
            if (!lesson || !book.index)
                return;
            const fields = { title: title.trim() || `${lesson.title} · ${t(kind)}`, subject: book.book.subject, bookId: book.book.id, firstMode: mode, scopeTitle: lesson.title, indexSha256: book.index.review.candidateSha256,
                lessonIds: [lesson.id], conceptIds: selected, rules: { kind, feedback: kind === 'quiz' ? 'per-question' : 'after-submit', timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints }, questionKinds: kinds, questionCount: count, totalPoints: points };
            const key = JSON.stringify(fields);
            if (identity.current.key && identity.current.key !== key)
                identity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key };
            identity.current.key = key;
            const request = { ...fields, paperId: identity.current.paperId, requestId: identity.current.requestId };
            identity.current.lastRequest = request;
            generate(request);
        }, children: [_jsxs("section", { className: css.stack, children: [_jsxs("label", { children: [t('titleLabel'), _jsx("input", { maxLength: 200, value: title, placeholder: lesson?.title, onChange: event => setTitle(event.target.value) })] }), _jsx("div", { className: css.choice, children: ['quiz', 'exam'].map(value => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "exam-kind", checked: kind === value, onChange: () => setKind(value) }), t(value)] }, value)) }), _jsx("p", { className: css.note, children: t(kind === 'quiz' ? 'quizHelp' : 'examHelp') }), _jsxs("label", { children: [t('book'), _jsx("select", { value: book.book.id, onChange: event => { setBookId(event.target.value); setLessonId(''); setConceptIds(undefined); }, children: available.map(item => _jsxs("option", { value: item.book.id, children: [item.book.title, " \u00B7 ", t(item.book.subject)] }, item.book.id)) })] }), _jsxs("label", { children: [t('lesson'), _jsx("select", { value: lesson?.id ?? '', onChange: event => { setLessonId(event.target.value); setConceptIds(undefined); }, children: lessons.map(item => _jsx("option", { value: item.id, children: item.title }, item.id)) })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('concepts') }), _jsx("div", { className: css.choice, children: concepts.map(concept => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: selected.includes(concept.id), onChange: () => setConceptIds(selected.includes(concept.id) ? selected.filter(id => id !== concept.id) : [...selected, concept.id]) }), concept.name] }, concept.id)) }), !concepts.length && _jsx("p", { children: t('noConcept') })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('kinds') }), _jsx("div", { className: css.choice, children: Object.keys(examKindKeys).map(value => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: kinds.includes(value), onChange: () => setKinds(kinds.includes(value) ? kinds.filter(kind => kind !== value) : [...kinds, value]) }), t(examKindKeys[value])] }, value)) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('count'), _jsx("input", { type: "number", min: 1, max: 50, required: true, value: count, onChange: event => setCount(Number(event.target.value)) })] }), _jsxs("label", { children: [t('total'), _jsx("input", { type: "number", min: count, max: 10000, step: 1, required: true, value: points, onChange: event => setPoints(Number(event.target.value)) })] }), _jsxs("label", { children: [t('minutes'), _jsx("input", { type: "number", min: 0, max: 600, value: minutes, onChange: event => setMinutes(Number(event.target.value)) })] })] }), kind === 'quiz' && _jsxs("label", { className: css.choice, children: [_jsx("input", { type: "checkbox", checked: hints, onChange: event => setHints(event.target.checked) }), t('hintAllowed')] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('firstMode') }), _jsx("div", { className: css.choice, children: ['online', 'paper'].map(value => _jsxs("label", { children: [_jsx("input", { type: "radio", name: "exam-mode", checked: mode === value, onChange: () => setMode(value) }), t(value)] }, value)) })] })] }), _jsxs("aside", { className: css.summary, children: [_jsx("p", { children: t('intro') }), _jsx("p", { className: css.note, children: t('studentPrint') }), _jsx(Button, { type: "submit", disabled: busy || !lesson || !selected.length || !kinds.length, children: t(busy ? 'generating' : 'generate') }), retryGeneration && identity.current.lastRequest && _jsx(Button, { type: "button", variant: "outline", disabled: busy, onClick: () => { const request = { ...identity.current.lastRequest, requestId: crypto.randomUUID() }; identity.current.requestId = request.requestId; identity.current.lastRequest = request; generate(request); }, children: t('retryGeneration') })] })] });
}
export function questionAnswerRules(question) {
    return question.answerRules ?? { caseSensitive: question.caseSensitive, ignoreSpaces: question.normalizeSpaces, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false };
}
/** All answer and rule edits appear exclusively in the scoring-guide tab. */
export function ExamDraftEditor({ version, book, change, t, disabled = false, sessionId, transcript }) {
    const update = (question) => {
        const questions = version.questions.map(item => item.id === question.id ? question : item);
        change({ ...version, questions, totalPoints: Math.round(questions.reduce((sum, item) => sum + item.maxPoints, 0) * 100) / 100 });
    };
    const updateRules = (question, patch) => {
        const rules = { ...questionAnswerRules(question), ...patch };
        update({ ...question, caseSensitive: rules.caseSensitive, normalizeSpaces: rules.ignoreSpaces, answerRules: rules });
    };
    return _jsxs("div", { className: css.stack, children: [_jsxs("label", { children: [t('titleLabel'), _jsx("input", { disabled: disabled, maxLength: 200, value: version.title, onChange: event => change({ ...version, title: event.target.value }) })] }), version.questions.map((question, index) => {
                const rules = questionAnswerRules(question);
                return _jsxs("article", { className: css.question, children: [_jsxs("h3", { children: [t('question'), " ", index + 1, " \u00B7 ", t(examKindKeys[question.kind])] }), version.subject === 'english' && book && _jsx(QuestionAudioBinding, { question: question, book: book, update: update, t: t, disabled: disabled, sessionId: sessionId, transcript: transcript }, question.id), _jsxs("label", { children: [t('prompt'), _jsx("textarea", { disabled: disabled, rows: 3, value: question.prompt, maxLength: 4000, onChange: event => update({ ...question, prompt: event.target.value }) })] }), question.kind === 'single-choice' && _jsxs("label", { children: [t('options'), _jsx("textarea", { disabled: disabled, rows: 4, value: question.options.join('\n'), onChange: event => update({ ...question, options: event.target.value.split('\n') }) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('answer'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.acceptedAnswers.join('\n'), onChange: event => update({ ...question, acceptedAnswers: event.target.value.split('\n') }) })] }), _jsxs("label", { children: [t('points'), _jsx("input", { disabled: disabled, type: "number", min: 0.01, max: 1000, step: 0.01, value: question.maxPoints, onChange: event => update({ ...question, maxPoints: Number(event.target.value) }) })] })] }), _jsxs("fieldset", { children: [_jsx("legend", { children: t('answerRules') }), _jsxs("div", { className: css.choice, children: [_jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: !rules.caseSensitive, onChange: event => updateRules(question, { caseSensitive: !event.target.checked }) }), t('ruleIgnoreCase')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.ignoreSpaces, onChange: event => updateRules(question, { ignoreSpaces: event.target.checked }) }), t('ruleIgnoreSpaces')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.ignorePunctuation, onChange: event => updateRules(question, { ignorePunctuation: event.target.checked }) }), t('ruleIgnorePunctuation')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.ignoreHyphen, onChange: event => updateRules(question, { ignoreHyphen: event.target.checked }) }), t('ruleIgnoreHyphen')] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", disabled: disabled, checked: rules.contractionInsensitive, onChange: event => updateRules(question, { contractionInsensitive: event.target.checked }) }), t('ruleIgnoreContractions')] })] }), _jsx("small", { className: css.note, children: t('answerRulesHelp') })] }), _jsxs("label", { children: [t('rubric'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.rubric, onChange: event => update({ ...question, rubric: event.target.value }) })] }), _jsxs("label", { children: [t('hint'), _jsx("textarea", { disabled: disabled, rows: 2, value: question.hint, onChange: event => update({ ...question, hint: event.target.value }) })] }), _jsxs("label", { children: [t('concept'), _jsx("select", { disabled: disabled, value: question.concepts[0].conceptId, onChange: event => {
                                        const concept = book?.index?.concepts.find(item => item.id === event.target.value), source = concept?.sources[0], page = book?.pages.find(page => page.id === source?.pageId);
                                        if (concept && source && page?.contentSha256 && book?.index)
                                            update({ ...question, concepts: [{ bookId: book.book.id, indexSha256: book.index.review.candidateSha256, conceptId: concept.id, conceptTitle: concept.name, lessonId: source.lessonId, pageId: source.pageId, contentSha256: page.contentSha256 }] });
                                    }, children: book?.index?.concepts.map(concept => _jsx("option", { value: concept.id, children: concept.name }, concept.id)) ?? _jsx("option", { value: question.concepts[0].conceptId, children: question.concepts[0].conceptTitle }) })] })] }, question.id);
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
//# sourceMappingURL=exams-setup.js.map