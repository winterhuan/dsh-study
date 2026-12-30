import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { z } from 'zod';
import type { StudentSessionId, StudentTransportConfig } from '../types.ts';
import type { StudentRecordStore } from '../records/store.ts';
import { type ProfileCommand, type PersonalProfile, type LearningProfileView, type LearningEvidence } from './schema.ts';
import { type RewardCommand, type RewardResult } from '../rewards/schema.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentProfile: StudentProfile;
    }
}
declare const querySchema: z.ZodObject<{
    scope: z.ZodOptional<z.ZodObject<{
        pointId: z.ZodOptional<z.ZodString>;
        subject: z.ZodOptional<z.ZodString>;
        bookId: z.ZodOptional<z.ZodString>;
        unit: z.ZodOptional<z.ZodString>;
        lessonId: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    source: z.ZodOptional<z.ZodEnum<{
        practice: "practice";
        workbook: "workbook";
        exam: "exam";
        school: "school";
        standalone: "standalone";
        conversation: "conversation";
        classroom: "classroom";
    }>>;
    outcome: z.ZodOptional<z.ZodEnum<{
        unknown: "unknown";
        correct: "correct";
        incorrect: "incorrect";
    }>>;
    unassessedOnly: z.ZodOptional<z.ZodBoolean>;
    weekly: z.ZodOptional<z.ZodBoolean>;
    offset: z.ZodOptional<z.ZodNumber>;
    topicId: z.ZodOptional<z.ZodString>;
    courseId: z.ZodOptional<z.ZodString>;
    evidenceId: z.ZodOptional<z.ZodString>;
    rewardOffset: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
/** Evidence filters apply before pagination and leave historical aggregates unchanged. */
export type ProfileQuery = z.infer<typeof querySchema>;
/** Resolve only confirmed, revision-matched mistakes from already authorized evidence. */
export declare function attachMistakePoints(rows: LearningEvidence[], owner: string, catalog: Pick<StudentRecordStore['knowledgePoints'], 'get'>, questions: ReturnType<StudentRecordStore['mistakes']['questionsWithRevision']>, sources: ReturnType<StudentRecordStore['knowledgePoints']['sources']>): void;
/** Profile Remote owns evidence aggregation and explicit user edits independently of material actions. */
export declare class StudentProfile extends TypertRemoteService {
    private readonly config;
    static inject: string[];
    private readonly sessionEventTicks;
    constructor(ctx: Context, config: StudentTransportConfig);
    private readonly allowsSession;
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
export {};
//# sourceMappingURL=service.d.ts.map