/** Unified search, filter chip, and select toolbar shared by mistakes, bank, exams, and notebooks. */
import type { ReactNode } from 'react';
export interface FilterChipProps {
    label: ReactNode;
    count?: number | string | undefined;
    active?: boolean | undefined;
    onClick: () => void;
    className?: string | undefined;
}
/** Toggleable filter chip with optional tabular count badge. */
export declare function FilterChip({ label, count, active, onClick, className }: FilterChipProps): import("react").JSX.Element;
export interface FilterBarProps {
    /** Optional controlled search input rendered at the leading position. */
    search?: {
        value: string;
        onChange: (value: string) => void;
        placeholder?: string | undefined;
        ariaLabel?: string | undefined;
    } | undefined;
    /** Additional dropdowns or compact inputs beside the search input. */
    controls?: ReactNode | undefined;
    /** Optional row of `FilterChip` items rendered below the search/controls row. */
    chips?: ReactNode | undefined;
    /** Optional trailing actions (e.g. clear filters, sort toggle). */
    trailing?: ReactNode | undefined;
    className?: string | undefined;
}
/** Standard two-row filter bar separating search/select controls from quick-toggle filter chips. */
export declare function FilterBar({ search, controls, chips, trailing, className }: FilterBarProps): import("react").JSX.Element;
//# sourceMappingURL=FilterBar.d.ts.map