/** Supported answer frames contain only Host templates; arbitrary widget JavaScript cannot submit answers. */
import { z } from 'zod';
import type { ActivityQuestion, ActivityCheckpoint } from '../learning/activity-schema.ts';
import type { Translate } from './locales.ts';
export declare const frameAnswerSchema: z.ZodObject<{
    type: z.ZodLiteral<"student-answer">;
    version: z.ZodLiteral<1>;
    instance: z.ZodString;
    nonce: z.ZodString;
    questionId: z.ZodString;
    revision: z.ZodLiteral<1>;
    requestId: z.ZodString;
    action: z.ZodEnum<{
        submit: "submit";
        draft: "draft";
    }>;
    answer: z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>;
}, z.core.$strict>;
/** Verify the actual browsing context as well as the exact registered question binding. */
export declare function frameAnswer(event: Pick<MessageEvent, 'source' | 'data'>, frame: Pick<HTMLIFrameElement, 'contentWindow'>, q: ActivityQuestion): {
    type: "student-answer";
    version: 1;
    instance: string;
    nonce: string;
    questionId: string;
    revision: 1;
    requestId: string;
    action: "submit" | "draft";
    answer: string | string[];
} | undefined;
/** Only escaped source text and bounded options enter the executable template. */
export declare function answerDocument(q: ActivityQuestion, draft: ActivityCheckpoint, t: Translate): string;
//# sourceMappingURL=learning-frame.d.ts.map