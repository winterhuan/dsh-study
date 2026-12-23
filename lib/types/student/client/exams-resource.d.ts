/** Exam reads share the native resource lifecycle; no mutation is encoded in an address. */
import type { Context } from '@deepseek-ai/cordis';
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client';
import { z } from 'zod';
import type { StudentSessionId } from '../types.ts';
import type { ExamAttemptView, ExamPaperCard, ExamVersionReceipt } from '../exams/schema.ts';
export interface ExamResource {
    papers?: ExamPaperCard[];
    attempts?: ExamAttemptView[];
    workspaceId?: string;
    version?: ExamVersionReceipt;
    attempt?: ExamAttemptView;
    image?: {
        data: string;
        mediaType: string;
    };
}
declare const querySchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"list">;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"version">;
    id: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"attempt">;
    id: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"image">;
    id: z.ZodString;
    photoId: z.ZodString;
}, z.core.$strip>], "kind">;
type Query = z.infer<typeof querySchema>;
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface ResourceProtocolMap {
        'student-exams': ExamResource;
    }
}
/** Address one authorized paper, attempt or retained image. */
export declare function examAddress(session: StudentSessionId, query: Query, refresh?: number): string;
/** Poll records while visible, skipping duplicate yields and reusing immutable version receipts. */
export declare function examProvider(remote: Pick<Context['remote']['student'], 'exams' | 'examImage'>): ResourceProvider<'student-exams'>;
export {};
//# sourceMappingURL=exams-resource.d.ts.map