import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Daily evening, weekend weekly and month-end spaced-review panel derived automatically from Study records. */
import { useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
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
const SOURCE_KEYS = {
    evidence: 'cadSourceEvidence',
    due: 'cadSourceDue',
};
function percentOf(done, total) {
    return total > 0 ? Math.round((done / total) * 100) : 0;
}
/** Full daily/weekly/monthly spaced-review panel with practice launchers and instant review paper builder. */
export function CadencePanel({ sessionId, data, initialPeriod, actions, onPractice, onOpenLesson, onOpenNotebooks, onRefresh, notify, t, busy: parentBusy }) {
    const [period, setPeriod] = useState(initialPeriod ?? data.recommendedPeriod);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState('');
    const current = data.periods[period];
    const pct = percentOf(current.doneItems, current.totalItems);
    const disabled = working || parentBusy;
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
    const notebookTotal = current.notebookDue.english + current.notebookDue.chinese + current.notebookDue.math;
    return _jsxs("div", { className: css.stack, "aria-label": t('cadTitle'), children: [_jsxs("header", { className: css.section, children: [_jsxs("div", { className: css.between, children: [_jsx("h2", { children: t('cadTitle') }), _jsx("span", { className: css.badge, children: current.fromDate === current.toDate ? current.fromDate : `${current.fromDate} – ${current.toDate}` })] }), _jsx("small", { children: t('cadSubtitle') }), _jsx(SegmentedControl, { id: "cadence-period", label: t('cadTitle'), value: period, onChange: setPeriod, options: [
                            { value: 'daily', label: t('cadDaily') },
                            { value: 'weekly', label: t('cadWeekly') },
                            { value: 'monthly', label: t('cadMonthly') },
                        ] })] }), error && _jsx("div", { className: css.notice, role: "alert", children: error }), _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t(PERIOD_TITLE_KEYS[period]) }), _jsx("span", { className: `${css.badge} ${pct === 100 && current.totalItems > 0 ? css.badgeSuccess : css.badgeInfo}`, children: t('cadProgress').replace('{done}', String(current.doneItems)).replace('{total}', String(current.totalItems)) })] }), _jsx("div", { className: css.cadenceBar, role: "progressbar", "aria-label": t(PERIOD_TITLE_KEYS[period]), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, children: _jsx("span", { style: { width: `${pct}%` } }) })] }), _jsxs("section", { className: css.section, "aria-label": t('cadLessonsTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('cadLessonsTitle') }), _jsx("span", { className: css.badge, children: current.lessons.length })] }), !current.lessons.length ? _jsx("p", { className: css.notice, children: t('cadLessonsEmpty') }) : current.lessons.map((item) => _jsxs("article", { className: css.topicCard, "data-tone": item.reviewedInWindow ? 'success' : item.status === 'weak' ? 'error' : item.due ? 'warn' : 'info', children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: item.lessonTitle }), _jsx("span", { className: `${css.badge} ${item.reviewedInWindow ? css.badgeSuccess : ''}`, children: item.reviewedInWindow ? t('cadReviewedAuto') : t(STAGE_KEYS[item.retentionStage]) })] }), _jsxs("small", { children: [item.bookTitle, " \u00B7 ", statusLabel(item.status, t), item.workbookReadyPages > 0 ? ` · ${t('cadWorkbookReady').replace('{n}', String(item.workbookReadyPages))}` : ''] }), _jsx("div", { className: css.evidenceMeta, children: item.sources.map(src => _jsx("span", { className: css.badge, children: t(SOURCE_KEYS[src]) }, src)) }), _jsxs("div", { className: css.filters, children: [item.selection && _jsx(Button, { size: "sm", variant: "primary", disabled: disabled, onClick: () => void runAction(() => onPractice(item.selection)), children: t('wbPractice') }), onOpenLesson && _jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => onOpenLesson(item.bookId, item.lessonId), children: t('cadOpenLesson') }), actions && _jsx(Button, { size: "sm", variant: "ghost", disabled: disabled, onClick: () => void handleToggleDone('lesson', item.key, !item.manualDone), children: t(item.manualDone ? 'cadMarkedDone' : 'cadMarkDone') })] })] }, item.key))] }), _jsxs("section", { className: css.section, "aria-label": t('cadMistakesTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('cadMistakesTitle') }), _jsx("span", { className: css.badge, children: current.mistakes.length })] }), !current.mistakes.length ? _jsx("p", { className: css.muted, children: t('cadMistakesEmpty') }) : current.mistakes.map((item) => _jsxs("article", { className: css.topicCard, "data-tone": item.reviewedInWindow ? 'success' : item.status === 'weak' ? 'error' : 'warn', children: [_jsxs("div", { className: css.between, children: [_jsxs("small", { children: [item.sourceTitle, item.number ? ` · ${item.number}` : ''] }), _jsx("span", { className: `${css.badge} ${item.reviewedInWindow ? css.badgeSuccess : css.badgeWarn}`, children: item.reviewedInWindow ? t('cadReviewedAuto') : statusLabel(item.status, t) })] }), _jsx("p", { children: item.stemExcerpt }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: disabled, onClick: () => void runAction(() => onPractice({ kind: 'mistake', mistakeId: item.mistakeId, revision: item.revision })), children: t('cadRedoMistake') }), actions && _jsx(Button, { size: "sm", variant: "ghost", disabled: disabled, onClick: () => void handleToggleDone('mistake', item.mistakeId, !item.manualDone), children: t(item.manualDone ? 'cadMarkedDone' : 'cadMarkDone') })] })] }, item.mistakeId))] }), notebookTotal > 0 && onOpenNotebooks && _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('cadNotebooksTitle') }), _jsx(Button, { size: "sm", variant: "outline", onClick: onOpenNotebooks, children: t('cadNotebooksOpen') })] }), _jsx("small", { children: [
                            current.notebookDue.english > 0 ? `${t('wordbookTabEnglish')} ${current.notebookDue.english}` : '',
                            current.notebookDue.chinese > 0 ? `${t('wordbookTabChinese')} ${current.notebookDue.chinese}` : '',
                            current.notebookDue.math > 0 ? `${t('wordbookTabMath')} ${current.notebookDue.math}` : '',
                        ].filter(Boolean).join(' · ') })] }), actions && _jsxs("article", { className: css.card, "aria-label": t('cadPaperTitle'), children: [_jsx("h3", { children: t('cadPaperTitle') }), _jsx("small", { children: t('cadPaperHelp') }), _jsx("div", { className: css.filters, children: ['math', 'chinese', 'english'].map(subj => {
                            const available = current.availablePaperQuestions[subj];
                            return _jsx(Button, { size: "sm", variant: "outline", disabled: disabled || available === 0, onClick: () => void handleCreatePaper(subj), children: t('cadPaperCreate').replace('{subject}', t(subj)).replace('{n}', String(available)) }, subj);
                        }) }), current.examVersionIds.length > 0 && actions.openExamVersion && _jsxs("div", { className: css.section, children: [_jsx("small", { children: t('cadPaperExisting') }), _jsx("div", { className: css.filters, children: current.examVersionIds.map((vid, idx) => _jsx(Button, { size: "sm", variant: "ghost", onClick: () => actions.openExamVersion(sessionId, vid), children: t('cadPaperOpen').replace('{n}', String(idx + 1)) }, vid)) })] })] })] });
}
//# sourceMappingURL=cadence-panel.js.map