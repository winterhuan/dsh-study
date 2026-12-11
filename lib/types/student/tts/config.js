import z from '@deepseek-ai/schemastery';
import { z as zod } from 'zod';
/** TTS synthesis preferences; local/browser stays the default and external uploads require explicit mode. */
export const ttsConfig = z.object({
    mode: z.union([z.const('auto'), z.const('browser'), z.const('local'), z.const('external')]).default('auto'),
    voice: z.string().default(''),
    baseUrl: z.string().default(''),
    apiKeyRef: z.string().default('STUDY_TTS_API_KEY'),
    apiKey: z.string().default(''),
    model: z.string().default('tts-1'),
    rate: z.number().min(0.5).max(2).default(1),
});
/** Validated wire request for synthesizing one short companion prompt. */
export const ttsRequestSchema = zod.object({
    text: zod.string().trim().min(1).max(1200),
    language: zod.enum(['auto', 'zh', 'en']).optional(),
    rate: zod.number().min(0.5).max(2).optional(),
    voice: zod.string().trim().max(120).optional(),
}).strict();
//# sourceMappingURL=config.js.map