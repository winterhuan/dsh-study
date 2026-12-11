/** Browser-local listening position; native submission remains the only learning evidence. */
import type { StudentSessionId } from '../types.ts';
export interface ListeningResume {
    sessionId: StudentSessionId;
    bookId: string;
    lessonId: string;
    indexSha256?: string | undefined;
    audioId: string;
    sha256: string;
    title?: string | undefined;
    revision: number;
    index: number;
    updatedAt: number;
}
/** Read the saved position for one learning session. */
export declare function readListeningResume(sessionId: StudentSessionId): ListeningResume | undefined;
/** Save only the current interface position; never write a submission or attempt. */
export declare function saveListeningResume(value: ListeningResume): void;
//# sourceMappingURL=listening-resume.d.ts.map