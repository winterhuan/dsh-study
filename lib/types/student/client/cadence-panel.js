import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Daily evening, weekend weekly and month-end spaced-review panel with Math depth, English streak, and Chinese reading volume. */
import { useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { READING_GENRES } from "../reading/schema.js";
import { buildBookChatPrompt, buildGenreReadingPrompt, categoryToGenre } from "../reading/parse.js";
import { statusLabel } from "./learning-profile.js";
import css from './workbench.module.css';
const PERIOD_TITLE_KEYS = {
    daily: 'cadDaily',
    weekly: 'cadWeekly',
    monthly: 'cadMonthly',
};
const STAGE_KEYS = {
    new: 'cadStageNew',
    daily: 'cadStageDaily',
    weekly: 'cadStageWeekly',
    monthly: 'cadStageMonthly',
};
const MATH_STAGE_KEYS = {
    uncorrected: 'cadMathUncorrected',
    redone: 'cadMathRedone',
    mastered: 'cadMathMastered',
    rechecked: 'cadMathRechecked',
};
const READING_CAT_KEYS = {
    book: 'cadChineseCatBook',
    story: 'cadChineseCatStory',
    science: 'cadChineseCatScience',
    poem: 'cadChineseCatPoem',
    workbook: 'cadChineseCatWorkbook',
};
const READING_GENRE_KEYS = {
    story: 'cadChineseGenreStory',
    science: 'cadChineseGenreScience',
    fable: 'cadChineseGenreFable',
    poem: 'cadChineseGenrePoem',
    info: 'cadChineseGenreInfo',
};
const SOURCE_KEYS = {
    evidence: 'cadSourceEvidence',
    due: 'cadSourceDue',
};
function percentOf(done, total) {
    return total > 0 ? Math.round((done / total) * 100) : 0;
}
/** Full daily/weekly/monthly spaced-review panel with discipline trackers (Math depth, English daily streak, Chinese reading volume). */
export function CadencePanel({ sessionId, data, learnerGrade, initialPeriod, actions, onPractice, onOpenLesson, onOpenReadingLibrary, onOpenNotebooks, onDraftTutor, onRefresh, notify, t, busy: parentBusy }) {
    const [period, setPeriod] = useState(initialPeriod ?? data.recommendedPeriod);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState('');
    const [readTitle, setReadTitle] = useState('');
    const [readCategory, setReadCategory] = useState('book');
    const [readPages, setReadPages] = useState('');
    const [readChars, setReadChars] = useState('');
    const [readContent, setReadContent] = useState('');
    const [readNote, setReadNote] = useState('');
    const current = data.periods[period];
    const pct = percentOf(current.doneItems, current.totalItems);
    const disabled = working || parentBusy;
    const { math, english, chinese } = data.disciplines;
    async function runAction(fn) {
        if (working)
            return;
        setWorking(true);
        setError('');
        try {
            await fn();
            onRefresh();
        }
        catch (reason) {
            const msg = reason instanceof Error ? reason.message : t('menuUnavailable');
            setError(msg);
            notify(msg, false);
        }
        finally {
            setWorking(false);
        }
    }
    async function handleToggleDone(itemKind, itemKey, done) {
        if (!actions)
            return;
        await runAction(async () => {
            await actions.command(sessionId, {
                action: 'complete-item',
                period: current.period,
                windowKey: current.windowKey,
                itemKind,
                itemKey,
                done,
            });
        });
    }
    async function handleCreatePaper(subject) {
        if (!actions)
            return;
        await runAction(async () => {
            await actions.createPaper(sessionId, {
                period: current.period,
                windowKey: current.windowKey,
                subject,
                requestId: crypto.randomUUID(),
                paperId: crypto.randomUUID(),
                firstMode: 'online',
                maxQuestions: 15,
            });
            notify(t('cadPaperCreated'), true);
        });
    }
    async function handleCreateMathVariantPaper() {
        if (!actions?.createMathVariantPaper || !math.focusItems.length)
            return;
        await runAction(async () => {
            await actions.createMathVariantPaper(sessionId, {
                requestId: crypto.randomUUID(),
                paperId: crypto.randomUUID(),
                title: `${t('cadMathVariantPaper')} · ${data.todayKey}`,
                mode: 'variant',
                firstMode: 'online',
                rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
                mistakeIds: math.focusItems.slice(0, 6).map(item => item.mistakeId),
                pointsPerQuestion: 10,
            });
            notify(t('cadMathVariantCreated'), true);
        });
    }
    async function handleEnglishTouch() {
        if (!actions)
            return;
        await runAction(async () => {
            await actions.command(sessionId, {
                action: 'english-touch',
                date: data.todayKey,
                kind: 'listening',
            });
            notify(t('cadEnglishTouchSaved'), true);
        });
    }
    async function handleMarkPassageRead(passage) {
        if (!actions)
            return;
        await runAction(async () => {
            await actions.command(sessionId, {
                action: 'log-reading',
                date: data.todayKey,
                title: passage.title,
                category: 'workbook',
                chars: passage.chars,
                pages: 1,
                sourceKey: passage.sourceKey,
            });
            notify(t('cadChineseReadingSaved'), true);
        });
    }
    async function handleAddReading() {
        if (!actions || !readTitle.trim())
            return;
        const pagesNum = readPages.trim() ? Math.max(0, Math.min(5000, Math.floor(Number(readPages)))) : 0;
        const charsNum = readChars.trim() ? Math.max(0, Math.min(500_000, Math.floor(Number(readChars)))) : undefined;
        await runAction(async () => {
            await actions.command(sessionId, {
                action: 'log-reading',
                date: data.todayKey,
                title: readTitle.trim(),
                category: readCategory,
                ...(charsNum !== undefined && Number.isFinite(charsNum) ? { chars: charsNum } : {}),
                ...(Number.isFinite(pagesNum) && pagesNum > 0 ? { pages: pagesNum } : {}),
                ...(readContent.trim() ? { content: readContent.trim() } : {}),
                ...(readNote.trim() ? { note: readNote.trim() } : {}),
            });
            setReadTitle('');
            setReadPages('');
            setReadChars('');
            setReadContent('');
            setReadNote('');
            notify(t('cadChineseReadingSaved'), true);
        });
    }
    async function handleRemoveReading(id) {
        if (!actions)
            return;
        await runAction(async () => {
            await actions.command(sessionId, { action: 'remove-reading', id });
            notify(t('cadChineseReadingRemoved'), true);
        });
    }
    const notebookTotal = current.notebookDue.english + current.notebookDue.chinese + current.notebookDue.math;
    return _jsxs("div", { className: css.stack, "aria-label": t('cadTitle'), children: [_jsxs("header", { className: css.section, children: [_jsxs("div", { className: css.between, children: [_jsx("h2", { children: t('cadTitle') }), _jsx("span", { className: css.badge, children: current.fromDate === current.toDate ? current.fromDate : `${current.fromDate} – ${current.toDate}` })] }), _jsx("small", { children: t('cadSubtitle') }), _jsx(SegmentedControl, { id: "cadence-period", label: t('cadTitle'), value: period, onChange: setPeriod, options: [
                            { value: 'daily', label: t('cadDaily') },
                            { value: 'weekly', label: t('cadWeekly') },
                            { value: 'monthly', label: t('cadMonthly') },
                        ] })] }), error && _jsx("div", { className: css.notice, role: "alert", children: error }), _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t(PERIOD_TITLE_KEYS[period]) }), _jsx("span", { className: `${css.badge} ${pct === 100 && current.totalItems > 0 ? css.badgeSuccess : css.badgeInfo}`, children: t('cadProgress').replace('{done}', String(current.doneItems)).replace('{total}', String(current.totalItems)) })] }), _jsx("div", { className: css.cadenceBar, role: "progressbar", "aria-label": t(PERIOD_TITLE_KEYS[period]), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, children: _jsx("span", { style: { width: `${pct}%` } }) })] }), _jsxs("article", { className: css.card, "aria-label": t('cadEnglishTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('cadEnglishTitle') }), _jsx("span", { className: `${css.badge} ${english.todayDone ? css.badgeSuccess : (english.gapDays ?? 0) >= 2 ? css.badgeError : css.badgeInfo}`, children: english.todayDone
                                    ? t('cadEnglishTodayDone').replace('{n}', String(english.streakDays))
                                    : english.gapDays !== null && english.gapDays >= 2
                                        ? t('cadEnglishGapWarn').replace('{n}', String(english.gapDays))
                                        : english.streakDays > 0
                                            ? t('cadEnglishTodayTodo').replace('{n}', String(english.streakDays))
                                            : t('cadEnglishNever') })] }), _jsx("small", { children: t('cadEnglishSubtitle') }), _jsx("div", { className: css.streakRow, "aria-label": t('cadEnglishTitle'), children: english.recentDays.map(dot => _jsxs("div", { className: css.streakDay, children: [_jsx("span", { className: css.streakDot, "data-done": dot.done ? 'true' : 'false' }), _jsx("small", { children: dot.date.slice(5) })] }, dot.date)) }), _jsxs("div", { className: css.filters, children: [actions && !english.todayDone && _jsx(Button, { size: "sm", variant: "primary", disabled: disabled, onClick: () => void handleEnglishTouch(), children: t('cadEnglishTouchBtn') }), english.dueVocabCount > 0 && onOpenNotebooks && _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => onOpenNotebooks('english'), children: t('cadEnglishGoVocab').replace('{n}', String(english.dueVocabCount)) }), english.recommendedLesson && onOpenLesson && _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => onOpenLesson(english.recommendedLesson.bookId, english.recommendedLesson.lessonId), children: t('cadEnglishGoLesson').replace('{title}', english.recommendedLesson.title) })] })] }), _jsxs("article", { className: css.card, "aria-label": t('cadMathTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('cadMathTitle') }), actions?.createMathVariantPaper && math.focusItems.length > 0 && _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => void handleCreateMathVariantPaper(), children: t('cadMathVariantPaper') })] }), _jsx("small", { children: t('cadMathSubtitle') }), _jsxs("div", { className: css.statGrid, children: [_jsxs("div", { className: css.statTile, children: [_jsx("strong", { children: math.uncorrected }), _jsx("small", { children: t('cadMathUncorrected') })] }), _jsxs("div", { className: css.statTile, children: [_jsx("strong", { children: math.redoneAwaitingVariant }), _jsx("small", { children: t('cadMathRedone') })] }), _jsxs("div", { className: css.statTile, children: [_jsx("strong", { children: math.mastered + math.rechecked }), _jsx("small", { children: t('cadMathMastered') })] })] }), !math.focusItems.length ? _jsx("small", { children: t('cadMathAllClear') }) : math.focusItems.slice(0, 4).map((item) => _jsxs("div", { className: css.topicCard, "data-tone": item.stage === 'redone' ? 'warn' : 'error', children: [_jsxs("div", { className: css.between, children: [_jsxs("small", { children: [item.sourceTitle, item.number ? ` · ${item.number}` : ''] }), _jsx("span", { className: `${css.badge} ${item.stage === 'redone' ? css.badgeWarn : css.badgeError}`, children: t(MATH_STAGE_KEYS[item.stage]) })] }), _jsx("p", { children: item.stemExcerpt }), _jsx("div", { className: css.filters, children: _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => void runAction(() => onPractice({ kind: 'mistake', mistakeId: item.mistakeId, revision: item.revision })), children: t('cadMathRedoAndVariant') }) })] }, item.mistakeId))] }), _jsxs("article", { className: css.card, "aria-label": t('cadChineseTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('cadChineseTitle') }), _jsx("span", { className: `${css.badge} ${chinese.todayCount > 0 ? css.badgeSuccess : css.badgeInfo}`, children: t('cadChinesePill').replace('{n}', String(chinese.monthCount)) })] }), _jsx("small", { children: t('cadChineseSubtitle') }), _jsx("small", { children: t('cadChineseStats')
                            .replace('{wk}', String(chinese.weekCount))
                            .replace('{wkChars}', String(chinese.weekChars))
                            .replace('{mo}', String(chinese.monthCount))
                            .replace('{total}', String(chinese.totalCount))
                            .replace('{totalChars}', String(chinese.totalChars)) }), chinese.workbookPassageTotal > 0 && _jsx("small", { children: t('cadChineseWbProgress').replace('{read}', String(chinese.workbookPassageRead)).replace('{total}', String(chinese.workbookPassageTotal)) }), _jsx("small", { children: t('cadChineseShelfStats')
                            .replace('{reading}', String(chinese.booksReading ?? 0))
                            .replace('{finished}', String(chinese.booksFinished ?? 0))
                            .replace('{priv}', String(chinese.libraryPassageCount ?? 0)) }), _jsxs("div", { className: css.section, children: [_jsx("small", { children: t('cadChineseGenreBalance').replace('{genre}', t(READING_GENRE_KEYS[chinese.leastReadGenre ?? 'science'])) }), _jsx("div", { className: css.filters, children: READING_GENRES.map(genre => (_jsxs("span", { className: `${css.badge} ${genre === (chinese.leastReadGenre ?? 'science') ? css.badgeWarn : ''}`, children: [t(READING_GENRE_KEYS[genre]), " ", chinese.genreCounts?.[genre] ?? 0] }, genre))) })] }), (chinese.activeBooks ?? []).length > 0 && _jsx("div", { className: css.section, children: (chinese.activeBooks ?? []).slice(0, 2).map(book => _jsxs("div", { className: css.between, children: [_jsxs("span", { children: [book.title, " \u00B7 ", _jsx("small", { children: t('cadChineseBookProgress').replace('{cur}', String(book.currentPage)).replace('{total}', String(book.totalPages)) })] }), onDraftTutor && _jsx(Button, { size: "sm", variant: "ghost", disabled: disabled, onClick: () => onDraftTutor(buildBookChatPrompt(book.title, book.genre, learnerGrade, { currentPage: book.currentPage, totalPages: book.totalPages })), children: t('cadChineseBookChat') })] }, book.id)) }), chinese.recommendedPassages.length > 0 && _jsxs("div", { className: css.section, children: [_jsx("strong", { children: t('cadChineseTodayPick') }), chinese.recommendedPassages.slice(0, 3).map(passage => _jsxs("details", { className: css.readingFold, children: [_jsx("summary", { children: t('cadChinesePassageMeta').replace('{title}', passage.title).replace('{n}', String(passage.chars)) }), _jsxs("div", { className: css.readingFoldBody, children: [_jsx("small", { children: t('cadChinesePassageSource').replace('{lesson}', passage.lessonTitle).replace('{page}', String(passage.pageNumber)) }), _jsx("p", { children: passage.content }), _jsxs("div", { className: css.filters, children: [actions && _jsx(Button, { size: "sm", variant: "primary", disabled: disabled, onClick: () => void handleMarkPassageRead(passage), children: t('cadChineseMarkRead') }), onDraftTutor && _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => onDraftTutor(buildBookChatPrompt(passage.title, categoryToGenre('workbook', passage.title), learnerGrade)), children: t('cadChineseDiscuss') })] })] })] }, passage.sourceKey))] }), _jsxs("div", { className: css.filters, children: [onOpenReadingLibrary && _jsx(Button, { size: "sm", variant: "primary", disabled: disabled, onClick: onOpenReadingLibrary, children: t('cadChineseOpenLibrary') }), onDraftTutor && _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => onDraftTutor(buildGenreReadingPrompt(chinese.leastReadGenre, learnerGrade)), children: t('cadChineseGenreMissingBtn').replace('{genre}', t(READING_GENRE_KEYS[chinese.leastReadGenre])) })] }), actions && _jsxs("details", { className: css.readingFold, children: [_jsx("summary", { children: t('cadChineseAddSummary') }), _jsx("div", { className: css.readingFoldBody, children: _jsxs("div", { className: css.form, children: [_jsxs("label", { children: [t('cadChineseAddTitle'), _jsx("input", { className: css.input, maxLength: 200, placeholder: t('cadChineseAddTitlePh'), value: readTitle, onChange: e => setReadTitle(e.target.value) })] }), _jsxs("label", { children: [t('cadChineseAddCategory'), _jsx("select", { value: readCategory, onChange: e => setReadCategory(e.target.value), children: ['book', 'story', 'science', 'poem'].map(cat => _jsx("option", { value: cat, children: t(READING_CAT_KEYS[cat]) }, cat)) })] }), _jsxs("div", { className: css.filters, children: [_jsxs("label", { children: [t('cadChineseAddPages'), _jsx("input", { className: css.input, type: "number", min: 0, max: 5000, value: readPages, onChange: e => setReadPages(e.target.value) })] }), _jsxs("label", { children: [t('cadChineseAddChars'), _jsx("input", { className: css.input, type: "number", min: 0, max: 500000, value: readChars, onChange: e => setReadChars(e.target.value) })] })] }), _jsxs("label", { children: [t('cadChineseAddContent'), _jsx("textarea", { rows: 3, maxLength: 8000, placeholder: t('cadChineseAddContentPh'), value: readContent, onChange: e => setReadContent(e.target.value) })] }), _jsxs("label", { children: [t('cadChineseAddNote'), _jsx("input", { className: css.input, maxLength: 500, value: readNote, onChange: e => setReadNote(e.target.value) })] }), _jsx("div", { children: _jsx(Button, { size: "sm", variant: "primary", disabled: disabled || !readTitle.trim(), onClick: () => void handleAddReading(), children: t('cadChineseAddSubmit') }) })] }) })] }), chinese.recentReadings.length > 0 && _jsxs("div", { className: css.section, children: [_jsx("small", { children: t('cadChineseRecent') }), chinese.recentReadings.slice(0, 5).map(entry => _jsxs("div", { className: css.between, children: [_jsxs("small", { children: [entry.date, " \u00B7 ", entry.title, entry.chars > 0 ? ` (${entry.chars})` : ''] }), _jsxs("div", { className: css.filters, children: [onDraftTutor && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => onDraftTutor(t('cadChineseDiscussPrompt').replace('{title}', entry.title)), children: t('cadChineseDiscuss') }), actions && _jsx(Button, { size: "sm", variant: "ghost", disabled: disabled, onClick: () => void handleRemoveReading(entry.id), children: t('cadChineseRemove') })] })] }, entry.id))] })] }), _jsxs("section", { className: css.section, "aria-label": t('cadLessonsTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('cadLessonsTitle') }), _jsx("span", { className: css.badge, children: current.lessons.length })] }), !current.lessons.length ? _jsx("p", { className: css.notice, children: t('cadLessonsEmpty') }) : current.lessons.map((item) => _jsxs("article", { className: css.topicCard, "data-tone": item.reviewedInWindow ? 'success' : item.status === 'weak' ? 'error' : item.due ? 'warn' : 'info', children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: item.lessonTitle }), _jsx("span", { className: `${css.badge} ${item.reviewedInWindow ? css.badgeSuccess : ''}`, children: item.reviewedInWindow ? t('cadReviewedAuto') : t(STAGE_KEYS[item.retentionStage]) })] }), _jsxs("small", { children: [item.bookTitle, " \u00B7 ", statusLabel(item.status, t), item.workbookReadyPages > 0 ? ` · ${t('cadWorkbookReady').replace('{n}', String(item.workbookReadyPages))}` : ''] }), _jsx("div", { className: css.evidenceMeta, children: item.sources.map(src => _jsx("span", { className: css.badge, children: t(SOURCE_KEYS[src]) }, src)) }), _jsxs("div", { className: css.filters, children: [item.selection && _jsx(Button, { size: "sm", variant: "primary", disabled: disabled, onClick: () => void runAction(() => onPractice(item.selection)), children: t('wbPractice') }), onOpenLesson && _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => onOpenLesson(item.bookId, item.lessonId), children: t('cadOpenLesson') }), actions && _jsx(Button, { size: "sm", variant: "ghost", disabled: disabled, onClick: () => void handleToggleDone('lesson', item.key, !item.manualDone), children: t(item.manualDone ? 'cadMarkedDone' : 'cadMarkDone') })] })] }, item.key))] }), _jsxs("section", { className: css.section, "aria-label": t('cadMistakesTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('cadMistakesTitle') }), _jsx("span", { className: css.badge, children: current.mistakes.length })] }), !current.mistakes.length ? _jsx("p", { className: css.muted, children: t('cadMistakesEmpty') }) : current.mistakes.map((item) => _jsxs("article", { className: css.topicCard, "data-tone": item.reviewedInWindow ? 'success' : item.status === 'weak' ? 'error' : 'warn', children: [_jsxs("div", { className: css.between, children: [_jsxs("small", { children: [item.sourceTitle, item.number ? ` · ${item.number}` : ''] }), _jsx("span", { className: `${css.badge} ${item.reviewedInWindow ? css.badgeSuccess : css.badgeWarn}`, children: item.reviewedInWindow ? t('cadReviewedAuto') : item.mathStage ? t(MATH_STAGE_KEYS[item.mathStage]) : statusLabel(item.status, t) })] }), _jsx("p", { children: item.stemExcerpt }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => void runAction(() => onPractice({ kind: 'mistake', mistakeId: item.mistakeId, revision: item.revision })), children: t('cadRedoMistake') }), actions && _jsx(Button, { size: "sm", variant: "ghost", disabled: disabled, onClick: () => void handleToggleDone('mistake', item.mistakeId, !item.manualDone), children: t(item.manualDone ? 'cadMarkedDone' : 'cadMarkDone') })] })] }, item.mistakeId))] }), notebookTotal > 0 && onOpenNotebooks && _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('cadNotebooksTitle') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => onOpenNotebooks(), children: t('cadNotebooksOpen') })] }), _jsx("small", { children: [
                            current.notebookDue.english > 0 ? `${t('wordbookTabEnglish')} ${current.notebookDue.english}` : '',
                            current.notebookDue.chinese > 0 ? `${t('wordbookTabChinese')} ${current.notebookDue.chinese}` : '',
                            current.notebookDue.math > 0 ? `${t('wordbookTabMath')} ${current.notebookDue.math}` : '',
                        ].filter(Boolean).join(' · ') })] }), actions && _jsxs("article", { className: css.card, "aria-label": t('cadPaperTitle'), children: [_jsx("h3", { children: t('cadPaperTitle') }), _jsx("small", { children: t('cadPaperHelp') }), _jsx("div", { className: css.filters, children: ['math', 'chinese', 'english'].map(subj => {
                            const available = current.availablePaperQuestions[subj];
                            return _jsx(Button, { size: "sm", variant: "outline", disabled: disabled || available === 0, onClick: () => void handleCreatePaper(subj), children: t('cadPaperCreate').replace('{subject}', t(subj)).replace('{n}', String(available)) }, subj);
                        }) }), current.examVersionIds.length > 0 && actions.openExamVersion && _jsxs("div", { className: css.section, children: [_jsx("small", { children: t('cadPaperExisting') }), _jsx("div", { className: css.filters, children: current.examVersionIds.map((vid, idx) => _jsx(Button, { size: "sm", variant: "ghost", onClick: () => actions.openExamVersion(sessionId, vid), children: t('cadPaperOpen').replace('{n}', String(idx + 1)) }, vid)) })] })] })] });
}
//# sourceMappingURL=cadence-panel.js.map