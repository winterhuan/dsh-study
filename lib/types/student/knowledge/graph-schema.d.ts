import { z } from 'zod';
export declare const graphCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"browse">;
    pointId: z.ZodOptional<z.ZodString>;
    offset: z.ZodOptional<z.ZodInt>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"mistake">;
    mistakeId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"edit">;
    pointId: z.ZodString;
    details: z.ZodObject<{
        name: z.ZodString;
        definition: z.ZodString;
        example: z.ZodString;
        explanation: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"merge">;
    pointId: z.ZodString;
    aliasId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"relation">;
    pointId: z.ZodString;
    otherId: z.ZodString;
    type: z.ZodEnum<{
        related: "related";
        is_a: "is_a";
        requires: "requires";
    }>;
    incoming: z.ZodBoolean;
    add: z.ZodBoolean;
}, z.core.$strict>], "action">;
declare const node: z.ZodObject<{
    id: z.ZodString;
    subject: z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    name: z.ZodString;
    aliases: z.ZodArray<z.ZodString>;
    questions: z.ZodInt;
    correct: z.ZodInt;
    wrong: z.ZodInt;
    partial: z.ZodInt;
    retry: z.ZodInt;
}, z.core.$strict>;
declare const edge: z.ZodObject<{
    from: z.ZodString;
    to: z.ZodString;
    type: z.ZodEnum<{
        related: "related";
        is_a: "is_a";
        requires: "requires";
    }>;
}, z.core.$strip>;
export declare const graphReplySchema: z.ZodObject<{
    nodes: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        subject: z.ZodEnum<{
            chinese: "chinese";
            math: "math";
            english: "english";
        }>;
        name: z.ZodString;
        aliases: z.ZodArray<z.ZodString>;
        questions: z.ZodInt;
        correct: z.ZodInt;
        wrong: z.ZodInt;
        partial: z.ZodInt;
        retry: z.ZodInt;
    }, z.core.$strict>>;
    edges: z.ZodArray<z.ZodObject<{
        from: z.ZodString;
        to: z.ZodString;
        type: z.ZodEnum<{
            related: "related";
            is_a: "is_a";
            requires: "requires";
        }>;
    }, z.core.$strip>>;
    mistakePointIds: z.ZodArray<z.ZodString>;
    focus: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        definition: z.ZodString;
        example: z.ZodString;
        explanation: z.ZodString;
        lessons: z.ZodArray<z.ZodObject<{
            bookId: z.ZodString;
            book: z.ZodString;
            unitId: z.ZodNullable<z.ZodInt>;
            unit: z.ZodNullable<z.ZodString>;
            lessonId: z.ZodString;
            lesson: z.ZodString;
        }, z.core.$strip>>;
        questions: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            stem: z.ZodString;
            type: z.ZodString;
            reference: z.ZodNullable<z.ZodString>;
            explanation: z.ZodNullable<z.ZodString>;
            answers: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                source: z.ZodString;
                judgment: z.ZodEnum<{
                    correct: "correct";
                    wrong: "wrong";
                    partial: "partial";
                }>;
                response: z.ZodNullable<z.ZodString>;
                answeredAt: z.ZodNullable<z.ZodInt>;
                mistakeId: z.ZodNullable<z.ZodString>;
            }, z.core.$strip>>;
        }, z.core.$strip>>;
        offset: z.ZodInt;
    }, z.core.$strip>>;
}, z.core.$strip>;
/** Command accepted by the knowledge-graph handler. */
export type GraphCommand = z.infer<typeof graphCommandSchema>;
/** Reply returned by the knowledge-graph handler. */
export type GraphReply = z.infer<typeof graphReplySchema>;
export type GraphNode = z.infer<typeof node>;
export type GraphEdge = z.infer<typeof edge>;
export type GraphFocus = NonNullable<GraphReply['focus']>;
export {};
//# sourceMappingURL=graph-schema.d.ts.map