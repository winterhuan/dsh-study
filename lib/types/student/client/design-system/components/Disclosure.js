import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Accessible paper disclosure panel replacing stacked raw `<details>` blocks. */
import { useId, useState } from 'react';
import { cx } from "./cx.js";
import styles from './components.module.css';
/** Collapsible disclosure surface supporting both controlled and uncontrolled usage. */
export function Disclosure({ summary, subtitle, badge, defaultOpen = false, open: controlledOpen, onOpenChange, variant = 'paper', className, children, }) {
    const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
    const isControlled = controlledOpen !== undefined;
    const isOpen = isControlled ? controlledOpen : uncontrolledOpen;
    const bodyId = useId();
    function toggle() {
        const next = !isOpen;
        if (!isControlled)
            setUncontrolledOpen(next);
        onOpenChange?.(next);
    }
    return (_jsxs("div", { className: cx(styles.disclosure, variant === 'subtle' && styles.disclosureSubtle, className), children: [_jsxs("button", { type: "button", className: styles.disclosureTrigger, "aria-expanded": isOpen, "aria-controls": bodyId, onClick: toggle, children: [_jsxs("span", { className: styles.disclosureHeading, children: [_jsx("span", { className: styles.disclosureTitle, children: summary }), badge, subtitle && _jsx("span", { className: styles.disclosureSubtitle, children: subtitle })] }), _jsx("span", { className: cx(styles.disclosureChevron, isOpen && styles.disclosureChevronOpen), "aria-hidden": "true", children: "\u25B8" })] }), isOpen && (_jsx("div", { id: bodyId, className: styles.disclosureBody, children: children }))] }));
}
//# sourceMappingURL=Disclosure.js.map