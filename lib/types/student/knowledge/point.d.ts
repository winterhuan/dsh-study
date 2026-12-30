import { z } from 'zod';
/** Shared identity for a knowledge point in a learner’s subject. */
export declare const knowledgePointSchema: z.ZodObject<{
    id: z.ZodString;
    subject: z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    name: z.ZodString;
}, z.core.$strict>;
export type KnowledgePoint = z.infer<typeof knowledgePointSchema>;
//# sourceMappingURL=point.d.ts.map