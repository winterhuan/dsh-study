/** Browser-safe shared Zod primitives for Vocabulary, Chinese Wordbook, and Math Notebook schemas. */
import { z } from 'zod';
/** 64-character lowercase SHA-256 hex digest used by textbook-backed notebook sources. */
export declare const notebookDigestSchema: z.ZodString;
/** Shared textbook-page source fields common to all subject notebooks. */
export declare const notebookSourceBaseShape: {
    bookId: z.ZodString;
    pageId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodOptional<z.ZodString>;
    contentSha256: z.ZodString;
};
/** Shared identity, revision, and timestamp fields common to all subject notebook entries. */
export declare const notebookEntryBaseShape: {
    id: z.ZodString;
    revision: z.ZodNumber;
    createdAt: z.ZodNumber;
    updatedAt: z.ZodNumber;
};
/** Build the standard six-action discriminated command schema shared by all subject notebooks. */
export declare function buildNotebookCommandSchema<AddShape extends z.ZodRawShape, UpdateShape extends z.ZodRawShape, ListExtra extends z.ZodRawShape>(spec: {
    addShape: AddShape;
    updateShape: UpdateShape;
    listExtra: ListExtra;
}): z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"extract">;
    bookId: z.ZodString;
    lessonId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"list">;
    bookId: z.ZodOptional<z.ZodString>;
    lessonId: z.ZodOptional<z.ZodString>;
} & ListExtra extends infer T ? { -readonly [P in keyof T]: T[P]; } : never, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"add">;
    requestId: z.ZodString;
} & AddShape extends infer T_1 ? { -readonly [P_1 in keyof T_1]: T_1[P_1]; } : never, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"add-batch">;
    requestId: z.ZodString;
    items: z.ZodArray<z.ZodObject<{ -readonly [P_2 in keyof AddShape]: AddShape[P_2]; }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"update">;
    requestId: z.ZodString;
    id: z.ZodString;
    revision: z.ZodNumber;
} & UpdateShape extends infer T_2 ? { -readonly [P_3 in keyof T_2]: T_2[P_3]; } : never, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"remove">;
    requestId: z.ZodString;
    id: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>], "action">;
//# sourceMappingURL=notebook-schema-core.d.ts.map