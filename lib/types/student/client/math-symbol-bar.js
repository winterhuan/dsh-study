import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Collapsible pure client-side math symbol toolbar inserting at the active cursor position. */
import { useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
/** Common primary-math operators, relations, fractions and geometry symbols. */
export const MATH_SYMBOLS = [
    '×', '÷', '＝', '≠', '＜', '＞', '≤', '≥', '≈',
    '(', ')', '/', '……', '²', '³', '°', '∠', '⊥', '∥',
];
/** Insert a symbol into a controlled input/textarea value at the current selection range. */
export function insertSymbolAtCursor(element, currentValue, symbol) {
    const start = element?.selectionStart ?? currentValue.length;
    const end = element?.selectionEnd ?? start;
    const nextValue = currentValue.slice(0, start) + symbol + currentValue.slice(end);
    return { nextValue, nextCursor: start + symbol.length };
}
/** Pure client-side collapsible toolbar for entering primary-math symbols without calling a model. */
export function MathSymbolBar({ targetRef, value, onChange, toggleLabel, toolbarLabel, disabled = false, defaultOpen = false, }) {
    const [open, setOpen] = useState(defaultOpen);
    return (_jsxs("div", { style: { display: 'flex', flexDirection: 'column', gap: 6 }, children: [_jsx("div", { children: _jsx(Button, { type: "button", size: "sm", variant: open ? 'outline' : 'ghost', disabled: disabled, "aria-expanded": open, onClick: () => setOpen(v => !v), children: toggleLabel }) }), open && (_jsx("div", { role: "toolbar", "aria-label": toolbarLabel, style: { display: 'flex', flexWrap: 'wrap', gap: 4 }, children: MATH_SYMBOLS.map(symbol => (_jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: disabled, onMouseDown: event => event.preventDefault(), onClick: () => {
                        const el = targetRef.current;
                        const { nextValue, nextCursor } = insertSymbolAtCursor(el, value, symbol);
                        onChange(nextValue);
                        if (el) {
                            requestAnimationFrame(() => {
                                el.focus();
                                try {
                                    el.setSelectionRange(nextCursor, nextCursor);
                                }
                                catch { /* ignore non-selectable inputs */ }
                            });
                        }
                    }, children: symbol }, symbol))) }))] }));
}
//# sourceMappingURL=math-symbol-bar.js.map