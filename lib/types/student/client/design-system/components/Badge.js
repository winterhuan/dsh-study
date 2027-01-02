import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cx } from "./cx.js";
import styles from './Badge.module.css';
/** Normalize arbitrary subject strings (Chinese/English labels or codes) to a canonical subject key. */
export function normalizeSubjectKey(subject) {
    const value = subject?.trim().toLowerCase() ?? '';
    if (!value)
        return 'other';
    if (value.includes('chinese') || value.includes('语文') || value.includes('阅读') || value.includes('作文'))
        return 'chinese';
    if (value.includes('math') || value.includes('数学') || value.includes('算术'))
        return 'math';
    if (value.includes('english') || value.includes('英语'))
        return 'english';
    return 'other';
}
/** Map a subject key or raw label to its corresponding Badge tone. */
export function subjectBadgeTone(subject) {
    const key = normalizeSubjectKey(subject);
    return key === 'other' ? 'neutral' : key;
}
const TONE_CLASS = {
    neutral: styles.toneNeutral,
    accent: styles.toneAccent,
    success: styles.toneSuccess,
    warn: styles.toneWarn,
    danger: styles.toneDanger,
    parent: styles.toneParent,
    chinese: styles.toneChinese,
    math: styles.toneMath,
    english: styles.toneEnglish,
};
/** Semantic pill badge used across workbenches, bookshelves, mistakes, exams, and teaching aids. */
export function Badge({ tone = 'neutral', size = 'sm', dot = false, className, children }) {
    return (_jsxs("span", { className: cx(styles.badge, size === 'md' ? styles.badgeMd : styles.badgeSm, TONE_CLASS[tone], className), children: [dot && _jsx("span", { className: styles.badgeDot, "aria-hidden": "true" }), children] }));
}
const SPINE_SUBJECT_CLASS = {
    chinese: styles.spineChinese,
    math: styles.spineMath,
    english: styles.spineEnglish,
    other: undefined,
};
const SPINE_SIZE_CLASS = {
    sm: styles.spineSm,
    md: styles.spineMd,
    lg: styles.spineLg,
};
/** Mini book-spine indicator giving consistent subject identity on shelves, sidebars, and notebook tabs. */
export function SubjectSpine({ subject, size = 'md', className }) {
    const key = normalizeSubjectKey(subject);
    return (_jsx("span", { className: cx(styles.spine, SPINE_SIZE_CLASS[size], SPINE_SUBJECT_CLASS[key], className), "data-subject": key, "aria-hidden": "true" }));
}
//# sourceMappingURL=Badge.js.map