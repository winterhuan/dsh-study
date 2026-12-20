/** Validated client-facing metadata for the Study 3D lab. */
import { z } from 'zod';
import { computeVoxelViews, validateSceneDiorama, validateVolumeContainer } from "./lab3d-math.js";
/** Engine selector and public tool identity for the 3D lab. */
export const LAB3D_TOOL_NAME = 'study_3d_lab';
/** A square face in a cube-net exercise. */
export const cubeNetCellSchema = z.object({
    id: z.string().trim().min(1).max(80),
    row: z.number().int().min(-20).max(20),
    col: z.number().int().min(-20).max(20),
    label: z.string().trim().max(100).optional(),
    color: z.string().trim().max(40).optional(),
}).strict();
/** Cube-net reference shape and optional challenge definition. */
export const cubeNetSpecSchema = z.object({
    engine: z.literal('cube-net'),
    targetId: z.string().trim().min(1).max(160).optional(),
    conceptId: z.string().trim().min(1).max(160).optional(),
    cells: z.array(cubeNetCellSchema).min(5).max(6),
    baseCellId: z.string().min(1).max(80),
    challenge: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('opposite-face'), targetCellId: z.string().min(1).max(80) }).strict(),
        z.object({ kind: z.literal('complete-net') }).strict(),
    ]).optional(),
}).strict();
/** Voxel challenge constraints and generated target projections. */
export const voxelViewsChallengeSchema = z.discriminatedUnion('kind', [
    z.object({
        kind: z.literal('build-from-views'),
        exactCount: z.number().int().positive().max(125).optional(),
        maxCount: z.number().int().positive().max(125).optional(),
        requireGravity: z.boolean().optional(),
    }).strict(),
    z.object({ kind: z.literal('draw-projection'), view: z.enum(['front', 'left', 'top']) }).strict(),
]);
/** Voxel reference shape and optional challenge definition. */
export const voxelViewsSpecSchema = z.object({
    engine: z.literal('voxel-views'),
    targetId: z.string().trim().min(1).max(160).optional(),
    conceptId: z.string().trim().min(1).max(160).optional(),
    gridSize: z.number().int().min(2).max(5),
    voxels: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])).min(1).max(125),
    requireGravity: z.boolean().default(false),
    challenge: voxelViewsChallengeSchema.optional(),
}).strict();
const massSchema = z.number().finite().positive().max(1000);
const linkageFields = {
    targetId: z.string().trim().min(1).max(160).optional(),
    conceptId: z.string().trim().min(1).max(160).optional(),
};
const unknownFields = { side: z.enum(['left', 'right']), count: z.number().int().min(1).max(6), symbol: z.string().trim().min(1).max(12).default('x') };
const balanceFields = {
    engine: z.literal('balance-scale'),
    ...linkageFields,
    leftWeights: z.array(massSchema).max(10),
    rightWeights: z.array(massSchema).max(10),
    availableWeights: z.array(massSchema).min(1).max(12).optional(),
    challenge: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('balance-weights'), targetSide: z.enum(['left', 'right']), exactCount: z.number().int().min(0).max(12).optional(), maxCount: z.number().int().min(0).max(12).optional() }).strict(),
        z.object({ kind: z.literal('solve-unknown') }).strict(),
    ]).optional(),
};
/** Authored balance exercise; the Host validates its reference equation before publication. */
export const balanceScaleSpecSchema = z.object({ ...balanceFields, unknown: z.object({ ...unknownFields, value: massSchema }).strict().optional() }).strict();
const publicBalanceSchema = z.object({ ...balanceFields, unknown: z.object({ ...unknownFields, value: massSchema.optional() }).strict().optional() }).strict();
const volumeFields = z.object({
    engine: z.literal('volume-container'),
    ...linkageFields,
    variant: z.enum(['fill-box', 'cone-cylinder']),
    dimensions: z.tuple([z.number().int().min(1).max(5), z.number().int().min(1).max(5), z.number().int().min(1).max(5)]).optional(),
    prefilledCount: z.number().int().min(0).max(59).optional(),
    unitLabel: z.string().trim().min(1).max(30).optional(),
    radius: z.number().finite().min(1).max(10).optional(),
    height: z.number().finite().min(1).max(20).optional(),
    cylinderVolume: z.number().finite().positive().optional(),
    initialPours: z.number().int().min(0).max(3).optional(),
    challenge: z.object({ kind: z.enum(['box-total-volume', 'box-remaining-blocks', 'cone-pours-to-fill', 'cone-volume']) }).strict().optional(),
}).strict();
function checkVolume(spec, ctx) {
    try {
        validateVolumeContainer(spec);
    }
    catch (error) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: error instanceof Error ? error.message : 'Invalid volume exercise' });
    }
}
/** Volume measurements with variant-specific dimensions, bounds and challenge pairing. */
export const volumeContainerSpecSchema = volumeFields.superRefine(checkVolume);
const sceneId = z.string().trim().min(1).max(40);
const sceneSpeech = { speakText: z.string().trim().min(1).max(200).optional(), speakLanguage: z.enum(['en', 'zh']).optional() };
const sceneProps = z.array(z.object({
    id: sceneId,
    shape: z.enum(['book', 'lamp', 'chair', 'table', 'apple', 'cup', 'clock', 'backpack', 'tree', 'bench', 'bird', 'flower', 'cat', 'ball', 'moon', 'boat', 'mountain', 'lantern', 'pavilion', 'bridge']),
    label: z.string().trim().min(1).max(40),
    ...sceneSpeech,
    slot: z.number().int().min(0).max(7),
}).strict()).min(2).max(8);
const sceneClues = z.array(z.string().trim().min(1).max(200)).min(2).max(6);
const findItemFields = { kind: z.literal('find-item'), prompt: z.string().trim().min(1).max(200), ...sceneSpeech };
const sceneFields = z.object({
    engine: z.literal('scene-diorama'), ...linkageFields,
    scene: z.enum(['room', 'park', 'shop', 'poem-landscape']), props: sceneProps,
    challenge: z.discriminatedUnion('kind', [
        z.object({ ...findItemFields, targetPropId: sceneId }).strict(),
        z.object({ kind: z.literal('light-imagery'), clues: sceneClues, targetOrder: z.array(sceneId).min(2).max(6) }).strict(),
    ]).optional(),
}).strict();
function checkScene(spec, ctx) {
    try {
        validateSceneDiorama(spec);
    }
    catch (error) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: error instanceof Error ? error.message : 'Invalid scene exercise' });
    }
}
/** Authored scene with unique slots and Host-only treasure or ordered imagery references. */
export const sceneDioramaSpecSchema = sceneFields.superRefine(checkScene);
const publicSceneSchema = sceneFields.omit({ challenge: true }).extend({
    challenge: z.discriminatedUnion('kind', [
        z.object(findItemFields).strict(),
        z.object({ kind: z.literal('light-imagery'), clues: sceneClues }).strict(),
    ]).optional(),
});
/** Complete model-authored 3D lab specification. */
export const study3dLabSpecSchema = z.discriminatedUnion('engine', [cubeNetSpecSchema, voxelViewsSpecSchema, balanceScaleSpecSchema, volumeFields, sceneFields]).superRefine((spec, ctx) => {
    if (spec.engine === 'volume-container')
        checkVolume(spec, ctx);
    if (spec.engine === 'scene-diorama')
        checkScene(spec, ctx);
});
/** Host-validated learner submission to one supported 3D challenge. */
export const lab3dSubmissionSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('opposite-face'), selectedCellId: z.string().min(1).max(80) }).strict(),
    z.object({ kind: z.literal('complete-net'), row: z.number().int().min(-20).max(20), col: z.number().int().min(-20).max(20) }).strict(),
    z.object({ kind: z.literal('build-from-views'), voxels: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])).max(125) }).strict(),
    z.object({ kind: z.literal('draw-projection'), grid: z.array(z.array(z.boolean())).max(5).max(5) }).strict(),
    z.object({ kind: z.literal('balance-weights'), addedWeights: z.array(massSchema).max(12) }).strict(),
    z.object({ kind: z.literal('solve-unknown'), value: z.number().finite() }).strict(),
    z.object({ kind: z.literal('volume-answer'), value: z.number().finite() }).strict(),
    z.object({ kind: z.literal('scene-pick'), propId: sceneId }).strict(),
    z.object({ kind: z.literal('scene-sequence'), propIds: z.array(sceneId).min(1).max(8) }).strict(),
]);
/** Validated persisted metadata exposed to the 3D client. */
export const study3dLabMetaSchema = z.object({
    kind: z.literal('study-3d-lab'),
    title: z.string().trim().min(1).max(160),
    mode: z.enum(['demo', 'challenge']),
    spec: z.discriminatedUnion('engine', [
        z.object({ engine: z.literal('cube-net'), targetId: z.string().min(1).max(160).optional(), conceptId: z.string().min(1).max(160).optional(), cells: z.array(cubeNetCellSchema).min(5).max(6), baseCellId: z.string().min(1).max(80), challenge: cubeNetSpecSchema.shape.challenge }).strict(),
        z.object({
            engine: z.literal('voxel-views'), targetId: z.string().min(1).max(160).optional(), conceptId: z.string().min(1).max(160).optional(), gridSize: z.number().int().min(2).max(5),
            voxels: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])).min(1).max(125).optional(),
            requireGravity: z.boolean(),
            challenge: z.discriminatedUnion('kind', [
                z.object({ kind: z.literal('build-from-views'), targetViews: z.object({ front: z.array(z.array(z.boolean())), left: z.array(z.array(z.boolean())), top: z.array(z.array(z.boolean())) }).strict(), exactCount: z.number().int().positive().optional(), maxCount: z.number().int().positive().optional(), requireGravity: z.boolean() }).strict(),
                z.object({ kind: z.literal('draw-projection'), view: z.enum(['front', 'left', 'top']), target: z.array(z.array(z.boolean())) }).strict(),
            ]).optional(),
        }).strict(),
        publicBalanceSchema,
        volumeFields,
        publicSceneSchema,
    ]).superRefine((spec, ctx) => {
        if (spec.engine === 'scene-diorama') {
            try {
                validateSceneDiorama({ props: spec.props });
            }
            catch (error) {
                ctx.addIssue({ code: z.ZodIssueCode.custom, message: error instanceof Error ? error.message : 'Invalid scene placement' });
            }
        }
        if (spec.engine === 'volume-container')
            checkVolume(spec, ctx);
        if (spec.engine === 'balance-scale' && spec.challenge?.kind === 'solve-unknown' && (!spec.unknown || spec.unknown.value !== undefined))
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Public equations require an unknown without a reference value' });
    }),
}).strict().superRefine((meta, ctx) => {
    if (meta.spec.engine === 'scene-diorama' && meta.mode === 'challenge' && !meta.spec.challenge)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Scene challenges require a challenge definition' });
});
/** Extract validated 3D lab metadata from a persisted tool result. */
export function study3dLabMetaFrom(meta) {
    const parsed = study3dLabMetaSchema.safeParse(meta);
    return parsed.success ? parsed.data : undefined;
}
/**
 * Build public challenge data without hidden scene solutions, reference voxels or equation values.
 * @param input - Validated model-authored exercise.
 * @param mode - Demonstration or challenge presentation.
 * @returns Public metadata suitable for persistence and client rendering.
 */
export function publicLab3dSpec(input, mode) {
    const spec = study3dLabSpecSchema.parse(input);
    if (mode === 'challenge' && !spec.challenge)
        throw new Error('挑战模式必须提供 challenge');
    if (spec.engine === 'scene-diorama') {
        const challenge = spec.challenge;
        return study3dLabMetaSchema.shape.spec.parse({ ...spec, challenge: challenge?.kind === 'find-item'
                ? { kind: challenge.kind, prompt: challenge.prompt, ...('speakText' in challenge ? { speakText: challenge.speakText } : {}), ...('speakLanguage' in challenge ? { speakLanguage: challenge.speakLanguage } : {}) }
                : challenge ? { kind: challenge.kind, clues: challenge.clues } : undefined });
    }
    if (spec.engine === 'balance-scale' && spec.challenge?.kind === 'solve-unknown' && spec.unknown) {
        const { side, count, symbol = 'x' } = spec.unknown;
        return study3dLabMetaSchema.shape.spec.parse({ ...spec, unknown: { side, count, symbol } });
    }
    if (spec.engine !== 'voxel-views' || mode !== 'challenge')
        return study3dLabMetaSchema.shape.spec.parse(spec);
    const parsedChallenge = voxelViewsChallengeSchema.safeParse(spec.challenge);
    if (!parsedChallenge.success)
        return study3dLabMetaSchema.shape.spec.parse(spec);
    const challenge = parsedChallenge.data;
    if (challenge.kind === 'draw-projection')
        return study3dLabMetaSchema.shape.spec.parse({
            ...spec,
            challenge: { ...challenge, target: computeVoxelViews(spec.voxels, spec.gridSize)[challenge.view] },
        });
    const targetViews = computeVoxelViews(spec.voxels, spec.gridSize);
    const gravity = spec.requireGravity || Boolean(challenge.requireGravity);
    const publicChallenge = { ...challenge, requireGravity: gravity, targetViews };
    return study3dLabMetaSchema.shape.spec.parse({
        engine: 'voxel-views',
        ...(spec.targetId ? { targetId: spec.targetId } : {}),
        ...(spec.conceptId ? { conceptId: spec.conceptId } : {}),
        gridSize: spec.gridSize,
        requireGravity: gravity,
        challenge: publicChallenge,
    });
}
//# sourceMappingURL=lab3d-meta.js.map