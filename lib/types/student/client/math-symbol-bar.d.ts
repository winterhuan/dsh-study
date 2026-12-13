/** Collapsible pure client-side math symbol toolbar inserting at the active cursor position. */
import { type RefObject } from 'react';
/** Common primary-math operators, relations, fractions and geometry symbols. */
export declare const MATH_SYMBOLS: readonly ["×", "÷", "＝", "≠", "＜", "＞", "≤", "≥", "≈", "(", ")", "/", "……", "²", "³", "°", "∠", "⊥", "∥"];
/** Insert a symbol into a controlled input/textarea value at the current selection range. */
export declare function insertSymbolAtCursor(element: HTMLInputElement | HTMLTextAreaElement | null, currentValue: string, symbol: string): {
    nextValue: string;
    nextCursor: number;
};
/** Pure client-side collapsible toolbar for entering primary-math symbols without calling a model. */
export declare function MathSymbolBar({ targetRef, value, onChange, toggleLabel, toolbarLabel, disabled, defaultOpen, }: {
    targetRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
    value: string;
    onChange(next: string): void;
    toggleLabel: string;
    toolbarLabel: string;
    disabled?: boolean;
    defaultOpen?: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=math-symbol-bar.d.ts.map