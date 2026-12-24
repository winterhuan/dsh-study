/** Host tool for validated spatial, measurement and bilingual scene learning activities. */
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
/** Public client metadata and submission schema for integrations and practice resolution. */
export { LAB3D_TOOL_NAME, balanceScaleSpecSchema, volumeContainerSpecSchema, sceneDioramaSpecSchema, cubeNetSpecSchema, lab3dSubmissionSchema, study3dLabMetaFrom, study3dLabMetaSchema, study3dLabSpecSchema, voxelViewsSpecSchema, type Study3dLabMeta } from './lab3d-meta.ts';
/**
 * Create the Host definition for `study_3d_lab`.
 * @returns The tool definition to register on `ctx.tools`.
 */
export declare function study3dLabTool(): ToolDefinition;
//# sourceMappingURL=lab3d.d.ts.map