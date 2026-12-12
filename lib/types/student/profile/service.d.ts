/** Authorized, read-only evidence aggregation and explicit personal-profile edits. */
import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { StudentSessionId } from '../types.ts';
import type { StudentTransportConfig } from '../types.ts';
import { type ProfileCommand, type PersonalProfile, type LearningProfileView } from './schema.ts';
import { type RewardCommand, type RewardResult } from '../rewards/schema.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentProfile: StudentProfile;
    }
}
/** Select an evidence page, exact topic or original course without limiting historical aggregation. */
export interface ProfileQuery {
    offset?: number;
    topicId?: string;
    courseId?: string;
    evidenceId?: string;
    rewardOffset?: number;
    weekly?: boolean;
}
/** Profile Remote owns evidence aggregation and explicit user edits independently of material actions. */
export declare class StudentProfile extends TypertRemoteService {
    private readonly config;
    static inject: string[];
    private sessionEventTick;
    constructor(ctx: Context, config: StudentTransportConfig);
    private agent;
    private evidence;
    /** Read evidence from individually authorized sessions, without running a model or fetching external grades.
     * @param sessionId - Main session owning the workspace.
     * @param query - Evidence page and optional topic.
     * @param signal - Cancels all session and catalog reads.
     * @returns Profile, recomputed topic states and one page of original evidence.
     */
    read(sessionId: StudentSessionId, query: ProfileQuery, signal: AbortSignal): Promise<LearningProfileView>;
    /** Read bounded context for an exact practice source, checking each historical session.
     * @param sessionId - Authorized learning session.
     * @param selection - Verified source revision and optional concept.
     * @param signal - Cancels historical reads.
     * @returns Historical data and diagnostic guidance; never writes a judgment.
     */
    practiceContext(sessionId: StudentSessionId, selection: TutoringSelection, signal: AbortSignal): Promise<string>;
    /** Save explicit user edits; stale versions leave the existing profile unchanged.
     * @param sessionId - Authorized workspace session.
     * @param command - Profile fields or an idempotent observation.
     * @param signal - Cancels before committing.
     * @returns The committed profile revision.
     */
    update(sessionId: StudentSessionId, command: ProfileCommand, signal: AbortSignal): Promise<PersonalProfile>;
    /** Update the adventure using host-read evidence; retries cannot award the same question twice.
     * @param sessionId - Authorized learning workspace.
     * @param command - Theme, evidence receipt or revision-checked family agreement.
     * @param signal - Cancels reads and prevents a commit after cancellation.
     * @returns Current rewards and the original receipt for an idempotent retry.
     */
    reward(sessionId: StudentSessionId, command: RewardCommand, signal: AbortSignal): Promise<RewardResult>;
    private watchFingerprint;
    /** Follow profile evidence while the resource is visible; no external learning actions occur.
     * @param sessionId - Authorized workspace session.
     * @param query - Evidence selection.
     * @param signal - Ends the owned read loop.
     * @returns Changed snapshots and recoverable failures.
     */
    watch(sessionId: StudentSessionId, query: ProfileQuery, signal: AbortSignal): AsyncIterable<{
        value: LearningProfileView;
    } | {
        error: string;
    }>;
}
//# sourceMappingURL=service.d.ts.map