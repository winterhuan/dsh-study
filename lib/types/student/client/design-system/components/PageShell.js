import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cx } from "./cx.js";
import styles from './components.module.css';
const WIDTH_CLASS = {
    md: styles.pageWidthMd,
    lg: styles.pageWidthLg,
    xl: styles.pageWidthXl,
    full: styles.pageWidthFull,
};
/** Shared outer shell for Knowledge Library, Exams, Mistakes, Reading, and Textbooks pages. */
export function PageShell({ title, subtitle, eyebrow, breadcrumb, actions, navigation, toolbar, maxWidth = 'xl', ground = 'desk', ariaLabel, className, children, }) {
    const hasHeader = title !== undefined || subtitle !== undefined || eyebrow !== undefined || breadcrumb !== undefined || actions !== undefined;
    return (_jsx("div", { className: cx('study-surface', styles.pageShell, ground === 'paper' && styles.pageShellPaper, className), "aria-label": ariaLabel, children: _jsxs("div", { className: cx(styles.pageInner, WIDTH_CLASS[maxWidth]), children: [hasHeader && (_jsxs("header", { className: styles.pageHeader, children: [_jsxs("div", { className: styles.pageHeading, children: [breadcrumb && _jsx("div", { className: styles.pageBreadcrumb, children: breadcrumb }), eyebrow && _jsx("div", { className: styles.pageEyebrow, children: eyebrow }), title !== undefined && _jsx("h1", { className: styles.pageTitle, children: title }), subtitle !== undefined && _jsx("p", { className: styles.pageSubtitle, children: subtitle })] }), actions && _jsx("div", { className: styles.pageActions, children: actions })] })), navigation && _jsx("div", { className: styles.pageNavRow, children: navigation }), toolbar && _jsx("div", { className: styles.pageToolbar, children: toolbar }), _jsx("div", { className: styles.pageBody, children: children })] }) }));
}
//# sourceMappingURL=PageShell.js.map