import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Interactive place-value column arithmetic grid with clickable carry/borrow marks. */
import { useRef } from 'react';
import { formatColumnWorkAnswer, parseColumnWorkAnswer, } from "../exams/column-calc.js";
/** Structured column arithmetic input for `+`, `-` and single-digit `×` problems. */
export function MathColumnCalcInput({ problem, value, onChange, onBlur, disabled = false, markHint, }) {
    const state = parseColumnWorkAnswer(problem, value);
    const inputsRef = useRef([]);
    const width = problem.places.length;
    const aChars = String(problem.a).padStart(width, ' ').split('');
    const bChars = String(problem.b).padStart(width, ' ').split('');
    const markGlyph = problem.operator === '-' ? '·' : '¹';
    function updateDigits(idx, raw) {
        const digit = raw.replace(/[^0-9]/gu, '').slice(-1);
        const nextDigits = state.digits.map((item, i) => i === idx ? digit : item);
        onChange(formatColumnWorkAnswer(problem, { ...state, digits: nextDigits }));
        if (digit && idx > 0)
            inputsRef.current[idx - 1]?.focus();
    }
    function toggleMark(idx) {
        if (disabled)
            return;
        const nextMarks = state.marks.map((flag, i) => i === idx ? !flag : flag);
        onChange(formatColumnWorkAnswer(problem, { ...state, marks: nextMarks }));
    }
    const cellStyle = { width: 34, height: 34, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'monospace', fontSize: 16 };
    return _jsxs("div", { role: "group", "aria-label": markHint, "data-math-column-calc": true, className: "study-surface", style: { display: 'inline-flex', flexDirection: 'column', gap: 4, padding: 10, border: '1px dashed var(--study-border-strong)', borderRadius: 'var(--study-radius-md)', background: 'var(--study-paper-subtle)', color: 'var(--study-ink)' }, children: [_jsx("div", { style: { display: 'flex', gap: 4, paddingLeft: 24 }, children: problem.places.map(place => _jsx("span", { style: { ...cellStyle, height: 18, fontSize: 11, color: 'var(--study-ink-secondary)' }, children: place }, place)) }), _jsx("div", { style: { display: 'flex', gap: 4, paddingLeft: 24 }, children: problem.places.map((place, idx) => _jsx("button", { type: "button", disabled: disabled, "aria-pressed": state.marks[idx], "aria-label": `${place}${problem.operator === '-' ? '退位点' : '进位'}`, onClick: () => toggleMark(idx), style: { width: 34, height: 22, border: '1px dotted var(--study-border-strong)', borderRadius: 'var(--study-radius-sm)', background: state.marks[idx] ? 'var(--study-accent-soft)' : 'transparent', color: state.marks[idx] ? 'var(--study-accent)' : 'inherit', cursor: 'pointer', fontSize: 13 }, children: state.marks[idx] ? markGlyph : '' }, place)) }), _jsx("div", { style: { display: 'flex', gap: 4, paddingLeft: 24 }, children: aChars.map((ch, idx) => _jsx("span", { style: cellStyle, children: ch.trim() }, idx)) }), _jsxs("div", { style: { display: 'flex', gap: 4, alignItems: 'center', borderBottom: '2px solid currentColor', paddingBottom: 4 }, children: [_jsx("span", { style: { width: 20, textAlign: 'center', fontSize: 16, fontWeight: 600 }, children: problem.operator }), bChars.map((ch, idx) => _jsx("span", { style: cellStyle, children: ch.trim() }, idx))] }), _jsx("div", { style: { display: 'flex', gap: 4, paddingLeft: 24, paddingTop: 2 }, children: problem.places.map((place, idx) => _jsx("input", { ref: el => { inputsRef.current[idx] = el; }, "aria-label": `${place}位数字`, inputMode: "numeric", maxLength: 2, disabled: disabled, value: state.digits[idx] ?? '', onChange: e => updateDigits(idx, e.target.value), onBlur: onBlur, style: { width: 34, height: 36, textAlign: 'center', fontSize: 16, fontFamily: 'var(--study-font-mono)', padding: 0, border: '1px solid var(--study-border)', borderRadius: 'var(--study-radius-sm)', background: 'var(--study-paper-bg)', color: 'var(--study-ink)' } }, place)) })] });
}
//# sourceMappingURL=math-column-calc.js.map