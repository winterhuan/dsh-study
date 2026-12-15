/** Browser-local text only; native admission remains the authority for submitted answers. */
import { z } from 'zod';
const scope = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('whole') }),
    z.object({ kind: z.literal('sentence'), segmentId: z.string().min(1) }),
]);
const schema = z.object({
    scope: scope.optional(), wholeCount: z.number().int().nonnegative().default(0),
    countedReceipt: z.string().optional(),
    revision: z.number().int().nonnegative(), index: z.number().int().nonnegative(), answer: z.string().max(8000),
    request: z.object({ id: z.string().max(160), payload: z.string().max(12000) }).optional(),
    receipt: z.string().max(160).optional(), hadRecording: z.boolean(),
    completed: z.array(z.string().max(160)).max(600).default([]),
});
/** Read a validated draft without allowing unavailable storage to prevent practice.
 * @param key - Session and source-scoped browser key.
 * @returns Saved draft, or undefined when absent; invalid storage throws to the UI.
 */
export function readListeningDraft(key) {
    const value = localStorage.getItem(key);
    return value ? schema.parse(JSON.parse(value)) : undefined;
}
/** Persist only text and request metadata.
 * @param key - Session and source-scoped browser key.
 * @param value - Bounded draft; recordings must stay in native attachments.
 */
export function saveListeningDraft(key, value) { localStorage.setItem(key, JSON.stringify(schema.parse(value))); }
//# sourceMappingURL=listening-draft.js.map