/** Step progress indicator for multi-step review, textbook intake, and exam workflows. */
import type { ReactNode } from 'react';
export type StepStatus = 'completed' | 'current' | 'upcoming';
export interface StepItem {
    readonly id: string;
    readonly label: ReactNode;
    readonly description?: ReactNode | undefined;
    readonly status: StepStatus;
}
export interface StepIndicatorProps {
    steps: readonly StepItem[];
    onSelect?: ((id: string) => void) | undefined;
    ariaLabel?: string | undefined;
    className?: string | undefined;
}
/** Accessible horizontal stepper highlighting completed, current, and upcoming workflow stages. */
export declare function StepIndicator({ steps, onSelect, ariaLabel, className }: StepIndicatorProps): import("react").JSX.Element;
//# sourceMappingURL=StepIndicator.d.ts.map