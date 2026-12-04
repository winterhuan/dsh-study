/** Capability contracts shared by the browser and Host. Packaged content is loaded by the Host. */
import { z } from 'zod';
/** Stable capability, family and source IDs admit dots; entity filenames retain their existing alphabet. */
export const knowledgeIdSchema = z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/u);
const text = z.string().trim().min(1).max(4000);
/** The tested range is explicit; a broader range never inherits merely by goal name. */
export const capabilityScopeSchema = z.object({
    id: knowledgeIdSchema, description: text,
    modality: z.enum(['written', 'oral', 'listening', 'audiovisual', 'performed']),
    numberMax: z.number().int().positive().max(10000).optional(), vocabulary: z.array(text.max(240)).max(2000).optional(),
}).strict();
//# sourceMappingURL=capability-schema.js.map