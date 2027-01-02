/** Consistent section heading bar with optional eyebrow, count badge, subtitle, and right action slot. */
import type { ReactNode } from 'react';
export interface SectionHeaderProps {
    title: ReactNode;
    subtitle?: ReactNode | undefined;
    eyebrow?: ReactNode | undefined;
    count?: number | string | undefined;
    action?: ReactNode | undefined;
    level?: 2 | 3 | 4 | undefined;
    className?: string | undefined;
}
/** Section header replacing inconsistent flex/heading pairs across cards and workspaces. */
export declare function SectionHeader({ title, subtitle, eyebrow, count, action, level, className, }: SectionHeaderProps): import("react").JSX.Element;
//# sourceMappingURL=SectionHeader.d.ts.map