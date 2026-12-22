import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Compact workbench home entry card for daily/weekly/monthly review cadence and three-subject focus pills. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './workbench.module.css';
const PERIOD_TITLE_KEYS = {
    daily: 'cadDaily',
    weekly: 'cadWeekly',
    monthly: 'cadMonthly',
};
/** Compact workbench home card highlighting the recommended review cycle, quick switches, and three-subject rhythm. */
export function CadenceEntry({ data, open, t }) {
    const recommended = data.periods[data.recommendedPeriod];
    const pct = recommended.totalItems > 0 ? Math.round((recommended.doneItems / recommended.totalItems) * 100) : 0;
    const mathTodo = data.disciplines.math.uncorrected + data.disciplines.math.redoneAwaitingVariant;
    const en = data.disciplines.english;
    const zh = data.disciplines.chinese;
    return _jsxs("article", { className: css.cadenceCard, "aria-label": t('cadTitle'), children: [_jsxs("div", { className: css.between, children: [_jsxs("div", { className: css.cadenceHead, children: [_jsx("h3", { children: t('cadTitle') }), _jsxs("span", { className: `${css.badge} ${css.badgeInfo}`, children: [t('cadRecommended'), " \u00B7 ", t(PERIOD_TITLE_KEYS[data.recommendedPeriod])] })] }), _jsx("small", { children: t('cadProgress').replace('{done}', String(recommended.doneItems)).replace('{total}', String(recommended.totalItems)) })] }), _jsx("div", { className: css.cadenceBar, role: "progressbar", "aria-label": t(PERIOD_TITLE_KEYS[data.recommendedPeriod]), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, children: _jsx("span", { style: { width: `${pct}%` } }) }), _jsxs("div", { className: css.evidenceMeta, children: [_jsx("span", { className: `${css.badge} ${mathTodo > 0 ? css.badgeWarn : css.badgeSuccess}`, children: t('cadMathPill').replace('{n}', String(mathTodo)) }), _jsx("span", { className: `${css.badge} ${en.todayDone ? css.badgeSuccess : (en.gapDays ?? 0) >= 2 ? css.badgeError : css.badgeInfo}`, children: en.todayDone ? t('cadEnglishPillDone').replace('{n}', String(en.streakDays)) : t('cadEnglishPillTodo') }), _jsx("span", { className: css.badge, children: t('cadChinesePill').replace('{n}', String(zh.monthCount)) })] }), _jsx("div", { className: css.cadenceChips, children: ['daily', 'weekly', 'monthly'].map(period => {
                    const item = data.periods[period];
                    return _jsxs(Button, { size: "sm", variant: period === data.recommendedPeriod ? 'primary' : 'outline', onClick: () => open(period), children: [t(period === 'daily' ? 'cadDailyShort' : period === 'weekly' ? 'cadWeeklyShort' : 'cadMonthlyShort'), " \u00B7 ", item.doneItems, "/", item.totalItems] }, period);
                }) })] });
}
/** Single-tap compact cadence glance strip for the streamlined Today workbench view. */
export function CadenceStrip({ data, open, t }) {
    const recommended = data.periods[data.recommendedPeriod];
    const pct = recommended.totalItems > 0 ? Math.round((recommended.doneItems / recommended.totalItems) * 100) : 0;
    const mathTodo = data.disciplines.math.uncorrected + data.disciplines.math.redoneAwaitingVariant;
    const en = data.disciplines.english;
    const zh = data.disciplines.chinese;
    return _jsxs("button", { type: "button", className: css.cadenceStrip, "aria-label": t('cadTitle'), onClick: () => open(data.recommendedPeriod), children: [_jsxs("div", { className: css.between, children: [_jsxs("strong", { children: [t('wbCadenceGlance'), " \u00B7 ", recommended.doneItems, "/", recommended.totalItems] }), _jsx("small", { children: t('wbCadenceOpen') })] }), _jsx("div", { className: css.cadenceBar, role: "progressbar", "aria-label": t(PERIOD_TITLE_KEYS[data.recommendedPeriod]), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, children: _jsx("span", { style: { width: `${pct}%` } }) }), _jsxs("div", { className: css.evidenceMeta, children: [_jsx("span", { className: `${css.badge} ${mathTodo > 0 ? css.badgeWarn : css.badgeSuccess}`, children: t('cadMathPill').replace('{n}', String(mathTodo)) }), _jsx("span", { className: `${css.badge} ${en.todayDone ? css.badgeSuccess : (en.gapDays ?? 0) >= 2 ? css.badgeError : css.badgeInfo}`, children: en.todayDone ? t('cadEnglishPillDone').replace('{n}', String(en.streakDays)) : t('cadEnglishPillTodo') }), _jsx("span", { className: css.badge, children: t('cadChinesePill').replace('{n}', String(zh.monthCount)) })] })] });
}
//# sourceMappingURL=cadence-entry.js.map