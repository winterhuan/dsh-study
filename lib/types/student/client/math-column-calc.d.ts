import { type ColumnProblem } from '../exams/column-calc.ts';
/** Structured column arithmetic input for `+`, `-` and single-digit `×` problems. */
export declare function MathColumnCalcInput({ problem, value, onChange, onBlur, disabled, markHint, }: {
    problem: ColumnProblem;
    value: string;
    onChange(next: string): void;
    onBlur?(): void;
    disabled?: boolean;
    markHint: string;
}): import("react").JSX.Element;
//# sourceMappingURL=math-column-calc.d.ts.map