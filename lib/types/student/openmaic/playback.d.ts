/** Authorized playback opening preserves original Student lesson and learner ownership. */
import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { StudentSessionId } from '../types.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentOpenmaicPlayback: StudentOpenmaicPlayback;
    }
}
/** A token-free classroom handoff or a local ownership failure; browser login belongs to the user. */
export type OpenmaicPlaybackResult = {
    status: 'opened';
    classroomUrl: string;
} | {
    status: 'unavailable' | 'ownership-unresolved';
    reason: string;
};
/** Browser opening is a Client action, not a model-visible secret exchange. */
export declare class StudentOpenmaicPlayback extends TypertRemoteService {
    static inject: string[];
    constructor(ctx: Context);
    /**
     * Return the original classroom link after checking the local learner and term; record the requested continuation.
     * @param sessionId - Registered main Student conversation identity.
     * @param lessonId - Original agent-authored lesson-log entry.
     * @param signal - Cancellation before returning the link and recording continuation.
     * @returns A link for the client to open; this does not certify browser login or page loading.
     */
    open(sessionId: StudentSessionId, lessonId: string, signal: AbortSignal): Promise<OpenmaicPlaybackResult>;
    private openLesson;
}
//# sourceMappingURL=playback.d.ts.map