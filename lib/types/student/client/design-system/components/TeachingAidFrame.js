import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Badge } from "./Badge.js";
import { cx } from "./cx.js";
import styles from './components.module.css';
/** Shared outer shell giving Openmaic, Widget, Slide, PracticePack, Explainer, and Lab3D cards one cohesive look. */
export function TeachingAidFrame({ kindLabel, kindTone = 'accent', title, subtitle, badges, headerActions, notice, footer, tabIndex, onKeyDown, ariaLabel, className, children, }) {
    const hasHeader = kindLabel !== undefined || title !== undefined || subtitle !== undefined || badges !== undefined || headerActions !== undefined;
    return (_jsxs("div", { className: cx('study-surface', styles.aidFrame, className), tabIndex: tabIndex, onKeyDown: onKeyDown, "aria-label": ariaLabel, children: [hasHeader && (_jsxs("header", { className: styles.aidHeader, children: [_jsxs("div", { className: styles.aidTitleGroup, children: [kindLabel !== undefined && _jsx(Badge, { tone: kindTone, children: kindLabel }), title !== undefined && _jsx("span", { className: styles.aidTitle, children: title }), subtitle !== undefined && _jsx("span", { className: styles.aidSubtitle, children: subtitle }), badges] }), headerActions !== undefined && _jsx("div", { className: styles.aidActions, children: headerActions })] })), notice, _jsx("div", { className: styles.aidStage, children: children }), footer !== undefined && _jsx("footer", { className: styles.aidFooter, children: footer })] }));
}
//# sourceMappingURL=TeachingAidFrame.js.map