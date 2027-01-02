import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Badge } from "./Badge.js";
import { cx } from "./cx.js";
import styles from './components.module.css';
/** Section header replacing inconsistent flex/heading pairs across cards and workspaces. */
export function SectionHeader({ title, subtitle, eyebrow, count, action, level = 3, className, }) {
    const Heading = level === 2 ? 'h2' : level === 4 ? 'h4' : 'h3';
    const levelClass = level === 2 ? styles.sectionLevel2 : level === 4 ? styles.sectionLevel4 : styles.sectionLevel3;
    return (_jsxs("div", { className: cx(styles.sectionHeader, className), children: [_jsxs("div", { className: styles.sectionHeaderCopy, children: [eyebrow && _jsx("div", { className: styles.pageEyebrow, children: eyebrow }), _jsxs("div", { className: styles.sectionTitleRow, children: [_jsx(Heading, { className: cx(styles.sectionTitle, levelClass), children: title }), count !== undefined && _jsx(Badge, { tone: "neutral", children: count })] }), subtitle && _jsx("p", { className: styles.sectionSubtitle, children: subtitle })] }), action && _jsx("div", { className: styles.sectionAction, children: action })] }));
}
//# sourceMappingURL=SectionHeader.js.map