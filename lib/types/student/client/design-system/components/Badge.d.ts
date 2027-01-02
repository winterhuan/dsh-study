/** Unified semantic Badge, SubjectSpine, and subject normalization helpers. */
import type { ReactNode } from 'react';
export type SubjectKey = 'chinese' | 'math' | 'english' | 'other';
export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warn' | 'danger' | 'parent' | 'chinese' | 'math' | 'english';
/** Normalize arbitrary subject strings (Chinese/English labels or codes) to a canonical subject key. */
export declare function normalizeSubjectKey(subject?: string | null): SubjectKey;
/** Map a subject key or raw label to its corresponding Badge tone. */
export declare function subjectBadgeTone(subject?: string | null): BadgeTone;
export interface BadgeProps {
    tone?: BadgeTone | undefined;
    size?: 'sm' | 'md' | undefined;
    /** Show a subtle leading status dot. */
    dot?: boolean | undefined;
    className?: string | undefined;
    children: ReactNode;
}
/** Semantic pill badge used across workbenches, bookshelves, mistakes, exams, and teaching aids. */
export declare function Badge({ tone, size, dot, className, children }: BadgeProps): import("react").JSX.Element;
export interface SubjectSpineProps {
    /** Subject code or display label (e.g. `'chinese'`, `'数学'`, `'english'`). */
    subject?: string | null | undefined;
    size?: 'sm' | 'md' | 'lg' | undefined;
    className?: string | undefined;
}
/** Mini book-spine indicator giving consistent subject identity on shelves, sidebars, and notebook tabs. */
export declare function SubjectSpine({ subject, size, className }: SubjectSpineProps): import("react").JSX.Element;
//# sourceMappingURL=Badge.d.ts.map