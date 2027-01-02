import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { cx } from "./cx.js";
import styles from './components.module.css';
/** Accessible loading spinner replacing duplicated `.loading` keyframes across CSS modules. */
export function LoadingSpinner({ label, size = 'md', className }) {
    return (_jsxs("div", { className: cx(styles.loadingWrap, className), role: "status", "aria-live": "polite", "aria-busy": "true", children: [_jsx("span", { className: cx(styles.spinner, size === 'sm' ? styles.spinnerSm : styles.spinnerMd), "aria-hidden": "true" }), label && _jsx("span", { children: label })] }));
}
/** Calm paper-inset empty state guiding learners or parents to the next step. */
export function EmptyState({ icon, title, description, action, compact = false, className }) {
    return (_jsxs("div", { className: cx(styles.emptyState, compact && styles.emptyCompact, className), children: [icon !== undefined && _jsx("div", { className: styles.emptyIcon, "aria-hidden": "true", children: icon }), _jsx("h3", { className: styles.emptyTitle, children: title }), description !== undefined && _jsx("p", { className: styles.emptyDesc, children: description }), action !== undefined && _jsx("div", { className: styles.emptyAction, children: action })] }));
}
const NOTICE_CLASS = {
    neutral: undefined,
    info: styles.noticeInfo,
    success: styles.noticeSuccess,
    warn: styles.noticeWarn,
    danger: styles.noticeDanger,
    parent: styles.noticeParent,
};
/** Inline semantic banner for status hints, errors, parent notices, and intake reminders. */
export function InlineNotice({ tone = 'info', title, children, action, role, className, }) {
    const effectiveRole = role ?? (tone === 'danger' ? 'alert' : 'status');
    return (_jsxs("div", { className: cx(styles.notice, NOTICE_CLASS[tone], className), role: effectiveRole, children: [_jsxs("div", { className: styles.noticeBody, children: [title !== undefined && _jsx("div", { className: styles.noticeTitle, children: title }), children !== undefined && _jsx("div", { children: children })] }), action !== undefined && _jsx("div", { className: styles.noticeActions, children: action })] }));
}
/** Inline confirmation strip avoiding jarring modal interrupts for routine destructive or switch actions. */
export function ConfirmBanner({ tone = 'warn', title, description, confirmLabel, cancelLabel, onConfirm, onCancel, busy = false, className, }) {
    return (_jsxs("div", { className: cx(styles.confirmBanner, tone === 'danger' && styles.confirmBannerDanger, className), role: "alert", children: [_jsxs("div", { className: styles.noticeBody, children: [_jsx("div", { className: styles.noticeTitle, children: title }), description !== undefined && _jsx("div", { children: description })] }), _jsxs("div", { className: styles.confirmActions, children: [_jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: onConfirm, children: confirmLabel }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: onCancel, children: cancelLabel })] })] }));
}
//# sourceMappingURL=Feedback.js.map