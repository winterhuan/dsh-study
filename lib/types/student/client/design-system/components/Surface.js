import { jsx as _jsx } from "react/jsx-runtime";
import { cx } from "./cx.js";
import styles from './components.module.css';
const VARIANT_CLASS = {
    paper: styles.surfacePaper,
    desk: styles.surfaceDesk,
    elevated: styles.surfaceElevated,
    subtle: styles.surfaceSubtle,
    focus: styles.surfaceFocus,
    callout: styles.surfaceCallout,
};
const TONE_CLASS = {
    neutral: undefined,
    accent: styles.surfaceToneAccent,
    success: styles.surfaceToneSuccess,
    warn: styles.surfaceToneWarn,
    danger: styles.surfaceToneDanger,
    parent: styles.surfaceToneParent,
};
const PAD_CLASS = {
    none: styles.padNone,
    sm: styles.padSm,
    md: styles.padMd,
    lg: styles.padLg,
};
/** Unified paper/desk surface card replacing ad-hoc `.card`/`.panel`/`.section` wrappers. */
export function Surface({ variant = 'paper', tone = 'neutral', padding = 'md', interactive = false, as = 'div', className, children, ...rest }) {
    const Tag = as;
    return (_jsx(Tag, { className: cx(styles.surface, VARIANT_CLASS[variant], TONE_CLASS[tone], PAD_CLASS[padding], interactive && styles.surfaceInteractive, className), ...rest, children: children }));
}
//# sourceMappingURL=Surface.js.map