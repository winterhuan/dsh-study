import { jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
/** Shared lightweight browser UI helpers for student RPC unwrapping, file reading, diff display and unload guards. */
import { useEffect } from 'react';
/** Unwrap a Typert remote call or throw its error message. */
export async function unwrapRemote(call) {
    const result = await call;
    if (!result.ok)
        throw new Error(result.error.message);
    return result.value;
}
/** Read a Blob/File as raw base64 data (without the `data:...;base64,` prefix). */
export function readFileAsBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string'
            ? resolve(reader.result.slice(reader.result.indexOf(',') + 1))
            : reject(reader.error);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}
/** Warn before leaving the page while an unsaved learner edit or review is active. */
export function useBeforeUnloadGuard(dirty) {
    useEffect(() => {
        if (!dirty)
            return;
        const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
}
/** Render contiguous text diff parts with semantic `<ins>`, `<del>`, and `<span>` tags. */
export function TextDiffView({ parts }) {
    return _jsx(_Fragment, { children: parts.map((part, index) => part.added
            ? _jsx("ins", { children: part.value }, index)
            : part.removed
                ? _jsx("del", { children: part.value }, index)
                : _jsx("span", { children: part.value }, index)) });
}
/** Create a lightweight in-memory one-shot intent channel with subscription support. */
export function createIntentChannel() {
    let current;
    let sequence = 0;
    const listeners = new Set();
    return {
        publish(intent) {
            sequence += 1;
            current = { ...intent, sequence };
            for (const listener of listeners)
                listener();
            return sequence;
        },
        read: () => current,
        consume(expected) {
            if (current && (expected === undefined || current.sequence === expected))
                current = undefined;
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
    };
}
//# sourceMappingURL=client-utils.js.map