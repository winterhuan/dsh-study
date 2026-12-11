import z from '@deepseek-ai/schemastery';
/** Local speech is the default; external uploads require an explicit mode. */
export const speechConfig = z.object({
    mode: z.union([z.const('local'), z.const('external')]).default('local'),
    providerId: z.string().default('sensevoice-local'),
    language: z.string().default('auto'),
    ffmpegPath: z.string().default('ffmpeg'),
    baseUrl: z.string().default(''),
    apiKeyRef: z.string().default('STUDY_SPEECH_API_KEY'),
    model: z.string().default('whisper-1'),
});
/** Use an explicit language first, then the textbook subject, then provider detection. */
export function speechLanguage(config, subject) {
    if (config.language !== 'auto')
        return config.language;
    if (subject === 'english')
        return 'en';
    if (subject === 'chinese')
        return 'zh';
    return 'auto';
}
//# sourceMappingURL=speech-config.js.map