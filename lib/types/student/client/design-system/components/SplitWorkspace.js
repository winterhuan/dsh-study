import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cx } from "./cx.js";
import styles from './components.module.css';
const VARIANT_CLASS = {
    'sidebar-left': styles.splitSidebarLeft,
    'sidebar-right': styles.splitSidebarRight,
    'two-col': styles.splitTwoCol,
    'three-col': styles.splitThreeCol,
};
const GAP_CLASS = {
    sm: styles.splitGapSm,
    md: styles.splitGapMd,
    lg: styles.splitGapLg,
};
/** Container-query-driven responsive workspace splitting books/lists, main paper, and inspectors. */
export function SplitWorkspace({ variant = 'sidebar-left', sidebar, children, aside, stickyRails = false, leftWidth, rightWidth, gap = 'md', className, }) {
    const styleVars = {
        ...(leftWidth ? { '--study-split-left': leftWidth } : {}),
        ...(rightWidth ? { '--study-split-right': rightWidth } : {}),
    };
    return (_jsx("div", { className: cx(styles.splitHost, className), children: _jsxs("div", { className: cx(styles.splitGrid, VARIANT_CLASS[variant], GAP_CLASS[gap]), style: styleVars, children: [sidebar !== undefined && (_jsx("div", { className: cx(stickyRails && styles.splitSticky), children: sidebar })), _jsx("div", { children: children }), aside !== undefined && (_jsx("aside", { className: cx(styles.splitAside, stickyRails && styles.splitSticky), children: aside }))] }) }));
}
//# sourceMappingURL=SplitWorkspace.js.map