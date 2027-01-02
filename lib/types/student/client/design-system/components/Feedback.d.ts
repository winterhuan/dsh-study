/** Unified feedback primitives: LoadingSpinner, EmptyState, InlineNotice, and ConfirmBanner. */
import type { ReactNode } from 'react';
export interface LoadingSpinnerProps {
    label?: string | undefined;
    size?: 'sm' | 'md' | undefined;
    className?: string | undefined;
}
/** Accessible loading spinner replacing duplicated `.loading` keyframes across CSS modules. */
export declare function LoadingSpinner({ label, size, className }: LoadingSpinnerProps): import("react").JSX.Element;
export interface EmptyStateProps {
    icon?: ReactNode | undefined;
    title: ReactNode;
    description?: ReactNode | undefined;
    action?: ReactNode | undefined;
    compact?: boolean | undefined;
    className?: string | undefined;
}
/** Calm paper-inset empty state guiding learners or parents to the next step. */
export declare function EmptyState({ icon, title, description, action, compact, className }: EmptyStateProps): import("react").JSX.Element;
export type NoticeTone = 'neutral' | 'info' | 'success' | 'warn' | 'danger' | 'parent';
export interface InlineNoticeProps {
    tone?: NoticeTone | undefined;
    title?: ReactNode | undefined;
    children?: ReactNode | undefined;
    action?: ReactNode | undefined;
    role?: 'status' | 'alert' | 'note' | undefined;
    className?: string | undefined;
}
/** Inline semantic banner for status hints, errors, parent notices, and intake reminders. */
export declare function InlineNotice({ tone, title, children, action, role, className, }: InlineNoticeProps): import("react").JSX.Element;
export interface ConfirmBannerProps {
    tone?: 'warn' | 'danger' | undefined;
    title: ReactNode;
    description?: ReactNode | undefined;
    confirmLabel: string;
    cancelLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
    busy?: boolean | undefined;
    className?: string | undefined;
}
/** Inline confirmation strip avoiding jarring modal interrupts for routine destructive or switch actions. */
export declare function ConfirmBanner({ tone, title, description, confirmLabel, cancelLabel, onConfirm, onCancel, busy, className, }: ConfirmBannerProps): import("react").JSX.Element;
//# sourceMappingURL=Feedback.d.ts.map