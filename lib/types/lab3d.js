/** Host tool for validated spatial, measurement and bilingual scene learning activities. */
import { defineTool } from '@deepseek-ai/dsh-tools';
import { z } from 'zod';
import { computeVoxelViews, hasValidSupport, normalizeVoxels, validateBalanceScale, validateCubeNet, validateVolumeContainer } from "./lab3d-math.js";
import { LAB3D_TOOL_NAME, publicLab3dSpec, study3dLabMetaFrom, study3dLabSpecSchema } from "./lab3d-meta.js";
/** Public client metadata and submission schema for integrations and practice resolution. */
export { LAB3D_TOOL_NAME, balanceScaleSpecSchema, volumeContainerSpecSchema, sceneDioramaSpecSchema, cubeNetSpecSchema, lab3dSubmissionSchema, study3dLabMetaFrom, study3dLabMetaSchema, study3dLabSpecSchema, voxelViewsSpecSchema } from "./lab3d-meta.js";
const DESCRIPTION = 'Create an interactive 3D activity: cube nets, voxel views, balance scales, volume, English treasure hunts or Chinese poem imagery scenes. Use challenge mode for learner work and demo mode for guided exploration.';
/** Create the Host definition for `study_3d_lab`. */
export function study3dLabTool() {
    return defineTool({
        name: LAB3D_TOOL_NAME,
        description: DESCRIPTION,
        parameters: {
            title: { type: 'string', required: true, description: 'Short learner-facing activity title.' },
            mode: { type: 'string', required: true, enum: ['demo', 'challenge'], description: 'Guided demonstration or learner challenge.' },
            specJson: {
                type: 'string',
                required: true,
                description: 'JSON spec for one engine. ' +
                    'cube-net: {"engine":"cube-net","cells":[{"id":"a","row":1,"col":1,"label":"底"},... (5 or 6 four-connected faces)],"baseCellId":"a","challenge":{"kind":"opposite-face","targetCellId":"a"}|{"kind":"complete-net"}}. ' +
                    'voxel-views: {"engine":"voxel-views","gridSize":2..5,"voxels":[[x,y,z],...],"requireGravity":true|false,"challenge":{"kind":"build-from-views","exactCount?":3,"maxCount?":6,"requireGravity?":true}|{"kind":"draw-projection","view":"front"|"left"|"top"}}. ' +
                    'balance-scale example: {"engine":"balance-scale","leftWeights":[10],"rightWeights":[3],"availableWeights":[2,5,7],"challenge":{"kind":"balance-weights","targetSide":"right","exactCount":2}}. Each pool entry is usable once; duplicate entries allow repeated masses. Optional maxCount. Masses >0 and <=1000; each fixed pan <=10 entries, pool 1..12. Unknown example: {"engine":"balance-scale","leftWeights":[2],"rightWeights":[12],"unknown":{"side":"left","count":2,"value":5,"symbol":"x"},"challenge":{"kind":"solve-unknown"}}. Unknown count 1..6; reference value must balance the equation and is hidden from learners. ' +
                    'volume-container examples: {"engine":"volume-container","variant":"fill-box","dimensions":[3,2,2],"prefilledCount":4,"unitLabel":"cm³","challenge":{"kind":"box-remaining-blocks"}} (or box-total-volume). Dimensions are integers 1..5, product <=60; prefilledCount defaults to 0 and must be below product. {"engine":"volume-container","variant":"cone-cylinder","radius":2,"height":6,"initialPours":0,"challenge":{"kind":"cone-pours-to-fill"}}. Radius 1..10, height 1..20, initialPours integer 0..3. For cone-volume, provide positive cylinderVolume; answer is cylinderVolume/3. Pour-count question asks total full cones (not remaining pours). ' +
                    'scene-diorama: {"engine":"scene-diorama","scene":"room","props":[{"id":"a","shape":"apple","label":"apple","slot":0},{"id":"c","shape":"chair","label":"chair","slot":1}],"challenge":{"kind":"find-item","prompt":"Find the apple","speakText":"Find the apple","speakLanguage":"en","targetPropId":"a"}}. Scenes: room, park, shop, poem-landscape; 2..8 props with unique ids and slots 0..7. Shapes: book, lamp, chair, table, apple, cup, clock, backpack, tree, bench, bird, flower, cat, ball, moon, boat, mountain, lantern, pavilion, bridge. Each prop may have speakText/speakLanguage for demo reading. Chinese imagery example: {"engine":"scene-diorama","scene":"poem-landscape","props":[{"id":"m","shape":"moon","label":"明月","slot":0},{"id":"b","shape":"boat","label":"小船","slot":1}],"challenge":{"kind":"light-imagery","clues":["举头望明月","孤帆远影碧空尽"],"targetOrder":["m","b"]}}. Match 2..6 clues to distinct prop ids in order. Target ids and order stay Host-only; hints must not expose them. ' +
                    'Optional targetId/conceptId; challenge is required when mode is "challenge" and omitted in "demo".',
            },
        },
        output: {
            schema: { type: 'object', additionalProperties: false, properties: { title: { type: 'string', required: true }, mode: { type: 'string', required: true }, spec: { type: 'json', required: true } } },
            render: (_args, value) => [{ type: 'text', text: `Opened 3D lab: ${value.title} (${value.mode}).` }],
            presentationMeta: (_args, value) => ({ kind: 'study-3d-lab', title: value.title, mode: value.mode, spec: value.spec }),
        },
        isConcurrencySafe: () => true,
        async execute(args) {
            let raw;
            try {
                raw = JSON.parse(args.specJson);
            }
            catch {
                throw new Error('specJson 必须是合法的 JSON');
            }
            const spec = study3dLabSpecSchema.parse(raw);
            if (args.mode === 'challenge' && !spec.challenge)
                throw new Error('挑战模式必须提供 challenge');
            if (spec.engine === 'cube-net') {
                validateCubeNet(spec.cells, spec.baseCellId);
                const challenge = spec.challenge;
                if (args.mode === 'challenge' && challenge?.kind === 'opposite-face') {
                    if (!spec.cells.some(cell => cell.id === challenge.targetCellId))
                        throw new Error('目标面不在展开图中');
                    if (spec.cells.length !== 6)
                        throw new Error('相对面挑战需要完整的六面展开图');
                }
                if (args.mode === 'challenge' && challenge?.kind === 'complete-net' && spec.cells.length !== 5)
                    throw new Error('补全展开图挑战必须从五个面开始');
            }
            else if (spec.engine === 'balance-scale') {
                validateBalanceScale(spec);
            }
            else if (spec.engine === 'volume-container') {
                validateVolumeContainer(spec);
            }
            else if (spec.engine === 'voxel-views') {
                const voxels = normalizeVoxels(spec.voxels, spec.gridSize);
                if (!voxels.length)
                    throw new Error('参考积木不能为空');
                const requireGravity = spec.requireGravity || (spec.challenge?.kind === 'build-from-views' && Boolean(spec.challenge.requireGravity));
                if (requireGravity && !hasValidSupport(voxels))
                    throw new Error('开启 requireGravity 时参考积木不能悬空');
                if (args.mode === 'challenge' && spec.challenge?.kind === 'build-from-views') {
                    if (spec.challenge.exactCount !== undefined && spec.challenge.maxCount !== undefined && spec.challenge.exactCount > spec.challenge.maxCount)
                        throw new Error('exactCount 不能大于 maxCount');
                    if (spec.challenge.exactCount !== undefined && voxels.length !== spec.challenge.exactCount)
                        throw new Error('参考积木数量必须符合 exactCount');
                    if (spec.challenge.maxCount !== undefined && voxels.length > spec.challenge.maxCount)
                        throw new Error('参考积木数量不能超过 maxCount');
                    computeVoxelViews(voxels, spec.gridSize);
                }
            }
            const title = args.title.trim().slice(0, 160);
            if (!title)
                throw new Error('标题不能为空');
            const meta = study3dLabMetaFrom({ kind: 'study-3d-lab', title, mode: args.mode, spec: publicLab3dSpec(spec, args.mode) });
            if (!meta)
                throw new Error('3D 实验规格无法生成客户端展示数据');
            return { title: meta.title, mode: meta.mode, spec: z.json().parse(JSON.parse(JSON.stringify(meta.spec))) };
        },
        presentCall: () => ({ card: 'generic', title: '3D 空间实验', kind: 'other' }),
        presentResult(_args, result) {
            if (result.isError)
                return undefined;
            const meta = study3dLabMetaFrom(result.meta);
            return meta ? { card: 'generic', title: `3D 空间实验 · ${meta.title}` } : undefined;
        },
    });
}
//# sourceMappingURL=lab3d.js.map