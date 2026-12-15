/** Browser-local listening position; native submission remains the only learning evidence. */
import type { StudentSessionId } from '../types.ts';
/** Persisted interface position for resuming sentence listening across reloads and new sessions. */
export interface ListeningResume {
    sessionId: StudentSessionId;
    workspace?: string | undefined;
    completed?: string[] | undefined;
    bookId: string;
    lessonId: string;
    indexSha256?: string | undefined;
    audioId: string;
    sha256: string;
    title?: string | undefined;
    revision: number;
    index: number;
    total?: number | undefined;
    completedCount?: number | undefined;
    updatedAt: number;
}
/** Prefer this session's recording, then another in the same workspace. */
export declare const readListeningResume: (sessionId: StudentSessionId, workspace?: string) => ListeningResume | undefined;
/** Save unfinished listening progress or clear the completed recording. */
export declare const saveListeningResume: (value: ListeningResume) => void;
export declare const removeListeningResume: (value: ListeningResume) => void;
//# sourceMappingURL=listening-resume.d.ts.map