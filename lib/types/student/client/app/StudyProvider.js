import { jsx as _jsx } from "react/jsx-runtime";
/** Shared React context and toast overlay for the Study client application shell. */
import { createContext, useContext } from 'react';
import { Toast } from '@deepseek-ai/dsh-client-ui-primitives/client';
const StudyAppContext = createContext(null);
/** Provide shared Study navigation, toast, and RPC actions to descendant feature surfaces. */
export function StudyAppProvider({ value, children }) {
    return _jsx(StudyAppContext.Provider, { value: value, children: children });
}
/** Read the Study application context, returning null when mounted in isolated unit tests. */
export function useOptionalStudyApp() {
    return useContext(StudyAppContext);
}
/** Read the Study application context, throwing when called outside `StudyAppProvider`. */
export function useStudyApp() {
    const value = useContext(StudyAppContext);
    if (!value)
        throw new Error('useStudyApp must be called inside StudyAppProvider');
    return value;
}
/** Global toast overlay mounted in DSH `shell.overlay` and driven by `StudyToastController`. */
export function StudyToastOverlay({ useNotice, dismiss }) {
    const notice = useNotice(value => value);
    return notice ? (_jsx(Toast, { text: notice.message, ...(notice.tone === 'success' ? { tone: 'success' } : {}), onDone: dismiss }, notice.id)) : null;
}
//# sourceMappingURL=StudyProvider.js.map