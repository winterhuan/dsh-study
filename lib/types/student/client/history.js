import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import css from './workbench.module.css';
export function HistoryFilters({ lessons, topics, scope, select, t }) {
    const choices = lessons.flatMap(row => row.textbook && row.selection?.kind === 'passage' && (!scope.subject || row.subject === scope.subject)
        ? [{ bookId: row.selection.bookId, book: row.textbook.title, unit: row.textbook.unit, lessonId: row.selection.lessonId, title: row.title }] : []);
    const points = new Map();
    for (const { knowledgePoint: point } of topics) {
        if (point && (!scope.subject || point.subject === scope.subject))
            points.set(point.id, point.name);
    }
    const books = new Map(choices.map(l => [l.bookId, l.book]));
    const current = choices.filter(l => l.bookId === scope.bookId);
    const units = new Set(current.map(l => l.unit).filter(Boolean));
    return _jsxs("div", { className: css.filters, children: [_jsxs("select", { "aria-label": t('wbFilters'), value: scope.subject ?? '', onChange: e => select({ subject: e.target.value || undefined }), children: [_jsx("option", { value: "", children: t('wbAllSubjects') }), ['math', 'english', 'chinese', 'other'].map(s => _jsx("option", { value: s, children: t(s) }, s))] }), _jsxs("select", { "aria-label": t('wbAllBooks'), value: scope.bookId ?? '', onChange: e => select({ subject: scope.subject, bookId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: t('wbAllBooks') }), [...books].map(([id, title]) => _jsx("option", { value: id, children: title }, id))] }), scope.bookId && _jsxs(_Fragment, { children: [_jsxs("select", { "aria-label": t('wbAllUnits'), value: scope.unit ?? '', onChange: e => select({ ...scope, unit: e.target.value || undefined, lessonId: undefined }), children: [_jsx("option", { value: "", children: t('wbAllUnits') }), [...units].map(unit => _jsx("option", { value: unit, children: unit }, unit))] }), _jsxs("select", { "aria-label": t('wbAllLessons'), value: scope.lessonId ?? '', onChange: e => select({ ...scope, lessonId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: t('wbAllLessons') }), current.filter(l => !scope.unit || l.unit === scope.unit).map(l => _jsx("option", { value: l.lessonId, children: l.title }, l.lessonId))] })] }), _jsxs("select", { "aria-label": t('wbAllPoints'), value: scope.pointId ?? '', onChange: e => select({ ...scope, pointId: e.target.value || undefined }), children: [_jsx("option", { value: "", children: t('wbAllPoints') }), [...points].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => _jsx("option", { value: id, children: name }, id))] })] });
}
const rate = (correct, total) => total ? `${correct}/${total} (${Math.round(correct * 1000 / total) / 10}%)` : '—';
export function HistoryStats({ data, t }) {
    if (!data.total)
        return _jsx("small", { children: t('wbNoGraded') });
    return _jsxs("section", { className: css.card, "aria-label": t('wbAccuracy'), children: [_jsxs("div", { className: css.between, children: [_jsxs("strong", { className: "study-tabular", children: [t('wbAccuracy'), " \u00B7 ", rate(data.correct, data.total)] }), _jsxs("small", { className: "study-tabular", children: [t('wbWrongCount'), " ", data.wrong, " \u00B7 ", t('wbPartial'), " ", data.partial] })] }), _jsxs("small", { className: "study-tabular", children: [t('wbCorrectedCount'), " ", data.corrected, " \u00B7 ", t('wbConsolidatedCount'), " ", data.consolidated] }), data.latestAt !== null && _jsxs("small", { children: [t('wbLatestAnswer'), " ", new Date(data.latestAt).toLocaleDateString()] }), !!(data.recent || data.previous) && _jsxs("div", { className: css.historyMetricRow, children: [_jsxs("small", { className: css.historyMetricPill, children: [t('wbLatestSeven'), " ", rate(data.recentCorrect, data.recent)] }), _jsxs("small", { className: css.historyMetricPill, children: [t('wbPriorSeven'), " ", rate(data.previousCorrect, data.previous)] })] })] });
}
//# sourceMappingURL=history.js.map