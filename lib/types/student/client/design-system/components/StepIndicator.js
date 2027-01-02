import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { cx } from "./cx.js";
import styles from './components.module.css';
/** Accessible horizontal stepper highlighting completed, current, and upcoming workflow stages. */
export function StepIndicator({ steps, onSelect, ariaLabel, className }) {
    return (_jsx("ol", { className: cx(styles.stepper, className), "aria-label": ariaLabel, children: steps.map((step, index) => {
            const statusClass = step.status === 'current'
                ? styles.stepCurrent
                : step.status === 'completed'
                    ? styles.stepCompleted
                    : undefined;
            const content = (_jsxs(_Fragment, { children: [_jsx("span", { className: styles.stepIndex, "aria-hidden": "true", children: step.status === 'completed' ? '✓' : index + 1 }), _jsxs("span", { className: styles.stepText, children: [_jsx("span", { className: styles.stepLabel, children: step.label }), step.description !== undefined && _jsx("span", { className: styles.stepDesc, children: step.description })] })] }));
            return (_jsxs("li", { className: cx(styles.stepItem, statusClass), "aria-current": step.status === 'current' ? 'step' : undefined, children: [onSelect ? (_jsx("button", { type: "button", className: cx(styles.stepBtn, styles.stepBtnInteractive), onClick: () => onSelect(step.id), children: content })) : (_jsx("span", { className: styles.stepBtn, children: content })), index < steps.length - 1 && _jsx("span", { className: styles.stepDivider, "aria-hidden": "true" })] }, step.id));
        }) }));
}
//# sourceMappingURL=StepIndicator.js.map