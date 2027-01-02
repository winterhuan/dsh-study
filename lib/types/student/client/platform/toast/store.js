/** Unified global toast snapshot store supporting semantic tones and legacy boolean notifications. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
/** Create a lightweight snapshot-backed toast controller for the Study plugin overlay. */
export function createStudyToastController() {
    const store = createSnapshotStore(undefined);
    let nextId = 0;
    return {
        store,
        notify(message, successOrTone = true) {
            const tone = typeof successOrTone === 'boolean'
                ? (successOrTone ? 'success' : 'error')
                : successOrTone;
            store.set({
                id: ++nextId,
                message,
                tone,
                success: tone === 'success',
            });
        },
        dismiss() {
            store.set(undefined);
        },
    };
}
//# sourceMappingURL=store.js.map