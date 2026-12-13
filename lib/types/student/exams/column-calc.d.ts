/** Deterministic parser and step-level diagnostic helper for primary column arithmetic. */
/** Parsed two-operand primary column arithmetic problem (`a + b`, `a - b` or `a × b`). */
export interface ColumnProblem {
    operator: '+' | '-' | '×';
    a: number;
    b: number;
    expected: number;
    /** Columns from left to right (e.g. ['百', '十', '个']). */
    places: string[];
    /** Expected carry (`+`/`×`) or borrow (`-`) flags per column index (same length as `places`). */
    expectedMarks: boolean[];
    /** Expected final digits left-to-right (empty string for leading blank). */
    expectedDigits: string[];
}
/** Structured learner submission captured from the interactive column-arithmetic grid. */
export interface ColumnWorkState {
    digits: string[];
    marks: boolean[];
}
/** Deterministic step diagnosis returned for parent review or tutoring hints (never a final grade). */
export interface ColumnDiagnosis {
    finalValue: string;
    isCorrect: boolean;
    notes: string[];
}
/** Extract a positive integer column arithmetic problem (`+`, `-`, `×`) from a question prompt when unambiguous. */
export declare function parseColumnArithmetic(prompt: string): ColumnProblem | undefined;
/** Serialize column grid input into a readable single-line answer preserving carry/borrow notes. */
export declare function formatColumnWorkAnswer(problem: ColumnProblem, state: ColumnWorkState): string;
/** Parse a previously serialized column work answer back into digit and mark arrays. */
export declare function parseColumnWorkAnswer(problem: ColumnProblem, text: string): ColumnWorkState;
/** Deterministically pinpoint carry/borrow or place-value mistakes in a learner's column arithmetic attempt. */
export declare function diagnoseColumnWork(problem: ColumnProblem, state: ColumnWorkState): ColumnDiagnosis;
//# sourceMappingURL=column-calc.d.ts.map