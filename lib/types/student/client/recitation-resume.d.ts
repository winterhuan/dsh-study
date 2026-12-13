/** Browser-local recitation position; native submission remains the only learning evidence. */
import type { RecitationMaskMode } from '../tutoring/recitation.ts';
import type { StudentSessionId } from '../types.ts';
/** Persisted interface position for resuming text-backed recitation across reloads and new sessions. */
export interface RecitationResume {
    sessionId: StudentSessionId;
    workspace?: string | undefined;
    completed?: string[] | undefined;
    bookId: string;
    lessonId: string;
    indexSha256: string;
    contentSha256: string;
    title?: string | undefined;
    index: number;
    maskMode: RecitationMaskMode;
    total: number;
    completedCount: number;
    updatedAt: number;
}
/** Prefer this session's recitation, then another in the same workspace. */
export declare const readRecitationResume: (sessionId: StudentSessionId, workspace?: string) => RecitationResume | undefined;
/** Save unfinished recitation progress or clear the completed text. */
export declare const saveRecitationResume: (value: RecitationResume) => void;
//# sourceMappingURL=recitation-resume.d.ts.map