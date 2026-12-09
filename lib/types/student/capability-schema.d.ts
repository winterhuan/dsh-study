/** Capability contracts shared by the browser and Host. Packaged content is loaded by the Host. */
import { z } from 'zod';
/** Stable capability, family and source IDs admit dots; entity filenames retain their existing alphabet. */
export declare const knowledgeIdSchema: z.ZodString;
/** The tested range is explicit; a broader range never inherits merely by goal name. */
export declare const capabilityScopeSchema: z.ZodObject<{
    id: z.ZodString;
    description: z.ZodString;
    modality: z.ZodEnum<{
        written: "written";
        oral: "oral";
        listening: "listening";
        audiovisual: "audiovisual";
        performed: "performed";
    }>;
    numberMax: z.ZodOptional<z.ZodNumber>;
    vocabulary: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
//# sourceMappingURL=capability-schema.d.ts.map