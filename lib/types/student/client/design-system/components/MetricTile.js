import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { cx } from "./cx.js";
import styles from './components.module.css';
/** Compact metric tile supporting both static readout and interactive filter-button states. */
export function MetricTile({ label, value, unit, detail, active = false, onClick, className, }) {
    const content = (_jsxs(_Fragment, { children: [_jsx("span", { className: styles.metricLabel, children: label }), _jsxs("span", { className: styles.metricValueRow, children: [_jsx("strong", { className: styles.metricValue, children: value }), unit !== undefined && _jsx("span", { className: styles.metricUnit, children: unit })] }), detail !== undefined && _jsx("span", { className: styles.metricDetail, children: detail })] }));
    const tileClass = cx(styles.metricTile, onClick && styles.metricClickable, active && styles.metricActive, className);
    if (onClick) {
        return (_jsx("button", { type: "button", className: tileClass, "aria-pressed": active, onClick: onClick, children: content }));
    }
    return _jsx("div", { className: tileClass, children: content });
}
const COLS_CLASS = {
    2: styles.metricCols2,
    3: styles.metricCols3,
    4: styles.metricCols4,
};
/** Responsive grid container for `MetricTile` cards. */
export function MetricGrid({ columns = 3, className, children }) {
    return _jsx("div", { className: cx(styles.metricGrid, COLS_CLASS[columns], className), children: children });
}
//# sourceMappingURL=MetricTile.js.map