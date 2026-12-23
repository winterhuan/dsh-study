import z from '@deepseek-ai/schemastery';
/** Functional operation categories that can each bind an explicit DSH provider/model route. */
export const STUDY_MODEL_CATEGORIES = ['vision', 'exam', 'knowledge', 'fast'];
/** Single hot-reloaded provider/model pair; blank falls back to the active session main model. */
export const modelRouteSlotConfig = z.object({
    provider: z.string().default('').description('模型 Provider（留空沿用当前主会话模型）').volatile(),
    model: z.string().default('').description('模型 ID（留空沿用当前主会话模型）').volatile(),
});
/** Per-category model overrides for Study background and assistance tasks. */
export const studyModelsConfig = z.object({
    vision: modelRouteSlotConfig.default({}).description('拍照识图与转写（错题整卷、课本扫描、练习册、纸卷识图）'),
    exam: modelRouteSlotConfig.default({}).description('试卷出题与错题变式巩固卷生成'),
    knowledge: modelRouteSlotConfig.default({}).description('课本知识目录生成与错题知识点归因'),
    fast: modelRouteSlotConfig.default({}).description('快速互动与轻量预取（如同类变式题预取）'),
});
/** Legacy optional hot-reloaded fast model preferences (kept for backwards compatibility with models.fast). */
export const fastModelConfig = z.object({
    provider: z.string().default('').description('快速互动模型 Provider（留空沿用当前主会话模型）').volatile(),
    model: z.string().default('').description('快速互动模型名称（留空沿用当前主会话模型）').volatile(),
});
function readStringField(value) {
    if (typeof value === 'string')
        return value.trim();
    if (value && typeof value === 'object' && 'get' in value && typeof value.get === 'function') {
        const current = value.get();
        return typeof current === 'string' ? current.trim() : '';
    }
    return '';
}
/** Resolve an active route from live Volatile or plain config; returns undefined when unset or incomplete.
 * @param raw - Live plugin config or plain test override.
 * @returns Complete `{ provider, model }` route or undefined to fall back to the session's main model.
 */
export function resolveFastModelConfig(raw) {
    const provider = readStringField(raw?.provider);
    const model = readStringField(raw?.model);
    if (!provider || !model)
        return undefined;
    return { provider, model };
}
/** Resolve the configured route for a specific operation category, falling back to legacy `fastModel` for `fast`.
 * @param models - Per-category Study models config.
 * @param category - Target operation category.
 * @param legacyFast - Legacy `fastModel` config for backwards compatibility.
 * @returns Complete `{ provider, model }` route or undefined to fall back to the active session model.
 */
export function resolveCategoryModelConfig(models, category, legacyFast) {
    const direct = resolveFastModelConfig(models?.[category]);
    if (direct)
        return direct;
    if (category === 'fast')
        return resolveFastModelConfig(legacyFast);
    return undefined;
}
//# sourceMappingURL=config.js.map