/** Unified global toast snapshot store supporting semantic tones and legacy boolean notifications. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
export type StudyToastTone = 'info' | 'success' | 'warn' | 'error';
export interface StudyToastNotice {
    readonly id: number;
    readonly message: string;
    readonly tone: StudyToastTone;
    /** Backwards-compatible boolean mirror (`tone === 'success'`). */
    readonly success: boolean;
}
export interface StudyToastController {
    readonly store: ReturnType<typeof createSnapshotStore<StudyToastNotice | undefined>>;
    readonly notify: (message: string, successOrTone?: boolean | StudyToastTone) => void;
    readonly dismiss: () => void;
}
/** Create a lightweight snapshot-backed toast controller for the Study plugin overlay. */
export declare function createStudyToastController(): StudyToastController;
//# sourceMappingURL=store.d.ts.map