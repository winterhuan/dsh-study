/** Browser-safe shared Zod primitives for Vocabulary, Chinese Wordbook, and Math Notebook schemas. */
import { z } from 'zod'
import { textbookId } from './textbooks/schema.ts'

/** 64-character lowercase SHA-256 hex digest used by textbook-backed notebook sources. */
export const notebookDigestSchema = z.string().regex(/^[a-f0-9]{64}$/u)

/** Shared textbook-page source fields common to all subject notebooks. */
export const notebookSourceBaseShape = {
  bookId: textbookId,
  pageId: textbookId,
  lessonId: textbookId,
  indexSha256: notebookDigestSchema.optional(),
  contentSha256: notebookDigestSchema,
}

/** Shared identity, revision, and timestamp fields common to all subject notebook entries. */
export const notebookEntryBaseShape = {
  id: textbookId,
  revision: z.number().int().positive(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}

/** Build the standard six-action discriminated command schema shared by all subject notebooks. */
export function buildNotebookCommandSchema<
  AddShape extends z.ZodRawShape,
  UpdateShape extends z.ZodRawShape,
  ListExtra extends z.ZodRawShape,
>(spec: {
  addShape: AddShape
  updateShape: UpdateShape
  listExtra: ListExtra
}) {
  const addItem = z.object(spec.addShape).strict()
  return z.discriminatedUnion('action', [
    z.object({ action: z.literal('extract'), bookId: textbookId, lessonId: textbookId.optional() }).strict(),
    z.object({ action: z.literal('list'), bookId: textbookId.optional(), lessonId: textbookId.optional(), ...spec.listExtra }).strict(),
    z.object({ action: z.literal('add'), requestId: textbookId, ...spec.addShape }).strict(),
    z.object({ action: z.literal('add-batch'), requestId: textbookId, items: z.array(addItem).min(1).max(50) }).strict(),
    z.object({ action: z.literal('update'), requestId: textbookId, id: textbookId, revision: z.number().int().positive(), ...spec.updateShape }).strict(),
    z.object({ action: z.literal('remove'), requestId: textbookId, id: textbookId, revision: z.number().int().positive() }).strict(),
  ])
}
