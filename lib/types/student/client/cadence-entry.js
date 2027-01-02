import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Compact workbench home entry card for daily/weekly/monthly review cadence and three-subject focus pills. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { Badge } from "./design-system/components/Badge.js";
import { cx } from "./design-system/components/cx.js";
import css from './workbench.module.css';
/** Localized title copy keys for daily, weekly and monthly cadence windows. */
export const PERIOD_TITLE_KEYS = {
    daily: 'cadDaily',
    weekly: 'cadWeekly',
    monthly: 'cadMonthly',
};
const PERIOD_SHORT_KEYS = { daily: 'cadDailyShort', weekly: 'cadWeeklyShort', monthly: 'cadMonthlyShort' };
/** Accessible horizontal progress bar shared by cadence cards and the full cadence panel. */
export function CadenceProgressBar({ label, pct }) {
    return _jsx("div", { className: css.cadenceBar, role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, children: _jsx("span", { style: { width: `${pct}%` } }) });
}
function CadenceSummaryBody({ data, t }) {
    const recommended = data.periods[data.recommendedPeriod];
    const pct = recommended.totalItems > 0 ? Math.round((recommended.doneItems / recommended.totalItems) * 100) : 0;
    const mathTodo = data.disciplines.math.uncorrected + data.disciplines.math.redoneAwaitingVariant;
    const { english: en, chinese: zh } = data.disciplines;
    return _jsxs(_Fragment, { children: [_jsx(CadenceProgressBar, { label: t(PERIOD_TITLE_KEYS[data.recommendedPeriod]), pct: pct }), _jsxs("div", { className: css.evidenceMeta, children: [_jsx(Badge, { tone: mathTodo > 0 ? 'warn' : 'math', size: "sm", children: t('cadMathPill').replace('{n}', String(mathTodo)) }), _jsx(Badge, { tone: en.todayDone ? 'success' : (en.gapDays ?? 0) >= 2 ? 'danger' : 'english', size: "sm", children: en.todayDone ? t('cadEnglishPillDone').replace('{n}', String(en.streakDays)) : t('cadEnglishPillTodo') }), _jsx(Badge, { tone: "chinese", size: "sm", children: t('cadChinesePill').replace('{n}', String(zh.monthCount)) })] })] });
}
/** Compact workbench home card highlighting the recommended review cycle, quick switches, and three-subject rhythm. */
export function CadenceEntry({ data, open, t }) {
    const recommended = data.periods[data.recommendedPeriod];
    return _jsxs("article", { className: cx('study-surface', css.cadenceCard), "aria-label": t('cadTitle'), children: [_jsxs("div", { className: css.between, children: [_jsxs("div", { className: css.cadenceHead, children: [_jsx("h3", { children: t('cadTitle') }), _jsxs(Badge, { tone: "accent", size: "sm", children: [t('cadRecommended'), " \u00B7 ", t(PERIOD_TITLE_KEYS[data.recommendedPeriod])] })] }), _jsx("small", { className: "study-tabular", children: t('cadProgress').replace('{done}', String(recommended.doneItems)).replace('{total}', String(recommended.totalItems)) })] }), _jsx(CadenceSummaryBody, { data: data, t: t }), _jsx("div", { className: css.cadenceChips, children: ['daily', 'weekly', 'monthly'].map(period => {
                    const item = data.periods[period];
                    return _jsxs(Button, { size: "sm", variant: period === data.recommendedPeriod ? 'primary' : 'outline', onClick: () => open(period), children: [t(PERIOD_SHORT_KEYS[period]), " \u00B7 ", item.doneItems, "/", item.totalItems] }, period);
                }) })] });
}
/** Single-tap compact cadence glance strip for the streamlined Today workbench view. */
export function CadenceStrip({ data, open, t }) {
    const recommended = data.periods[data.recommendedPeriod];
    return _jsxs("button", { type: "button", className: css.cadenceStrip, "aria-label": t('cadTitle'), onClick: () => open(data.recommendedPeriod), children: [_jsxs("div", { className: css.between, children: [_jsxs("strong", { children: [t(PERIOD_TITLE_KEYS[data.recommendedPeriod]), recommended.totalItems > 0 && ' · ' + recommended.doneItems + '/' + recommended.totalItems] }), _jsx("small", { children: t('wbCadenceOpen') })] }), recommended.totalItems > 0 && _jsx(CadenceSummaryBody, { data: data, t: t })] });
}
//# sourceMappingURL=cadence-entry.js.map