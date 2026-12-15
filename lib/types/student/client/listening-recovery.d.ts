import type { ListeningDraft, ListeningScope } from './listening-draft.ts';
import type { ListeningResume } from './listening-resume.ts';
/** Older text submissions identify the sentence in the original request. */
export declare function recoverScope(draft: ListeningDraft, segments: {
    id: string;
}[]): ListeningScope | undefined;
/** A position is meaningful only for the same reviewed recording and lesson. */
export declare function matchesListeningResume(saved: ListeningResume, target: {
    bookId: string;
    lessonId?: string | undefined;
    indexSha256?: string | undefined;
    audioId: string;
    sha256: string;
    revision: number;
    total: number;
}): boolean;
//# sourceMappingURL=listening-recovery.d.ts.map