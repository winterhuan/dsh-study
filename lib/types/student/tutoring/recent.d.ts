/** Bounded native-message summaries; replay never runs teaching or writes learning results. */
import { Service, type Context } from '@deepseek-ai/cordis';
import type { Session } from '@deepseek-ai/dsh-session';
import { z } from 'zod';
declare const entry: z.ZodObject<{
    id: z.ZodString;
    seq: z.ZodNumber;
    at: z.ZodNumber;
    title: z.ZodString;
    question: z.ZodString;
    answer: z.ZodString;
    feedback: z.ZodString;
    recording: z.ZodBoolean;
}, z.core.$strip>;
/** A detached excerpt with a stable native message identity. */
export type RecentEntry = z.infer<typeof entry>;
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentRecent: StudentRecent;
    }
}
/** Owns projection readiness; consumers read through this service after session preparation. */
export declare class StudentRecent extends Service {
    static inject: string[];
    private handle;
    constructor(ctx: Context);
    [Service.init](): Promise<void>;
    /** Check whether the native inbox admitted this request. */
    accepted(session: Session, requestId: string): boolean;
    /** Read detached recent excerpts without retaining the observed session.
     * @param session - Live or query-prepared session.
     * @returns At most twenty native learning messages.
     */
    entries(session: Session): RecentEntry[];
}
export {};
//# sourceMappingURL=recent.d.ts.map