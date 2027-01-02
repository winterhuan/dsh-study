import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cx } from "./cx.js";
import styles from './components.module.css';
/** Toggleable filter chip with optional tabular count badge. */
export function FilterChip({ label, count, active = false, onClick, className }) {
    return (_jsxs("button", { type: "button", className: cx(styles.chip, active && styles.chipActive, className), "aria-pressed": active, onClick: onClick, children: [_jsx("span", { children: label }), count !== undefined && _jsx("span", { className: styles.chipCount, children: count })] }));
}
/** Standard two-row filter bar separating search/select controls from quick-toggle filter chips. */
export function FilterBar({ search, controls, chips, trailing, className }) {
    const hasTopRow = search !== undefined || controls !== undefined || trailing !== undefined;
    return (_jsxs("div", { className: cx(styles.filterBar, className), children: [hasTopRow && (_jsxs("div", { className: styles.filterRow, children: [search && (_jsx("div", { className: styles.filterSearch, children: _jsx("input", { type: "search", className: "study-field-input", value: search.value, onChange: event => search.onChange(event.target.value), placeholder: search.placeholder, "aria-label": search.ariaLabel ?? search.placeholder }) })), controls && _jsx("div", { className: styles.filterControls, children: controls }), trailing && _jsx("div", { className: styles.filterControls, children: trailing })] })), chips && _jsx("div", { className: styles.filterChips, children: chips })] }));
}
//# sourceMappingURL=FilterBar.js.map