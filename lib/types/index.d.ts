/** OpenMAIC tools and prompts with persistent textbook generation. */
import type { Context as CordisContext } from '@deepseek-ai/cordis';
import type SystemPrompt from '@deepseek-ai/dsh-system-prompt';
import type SkillService from '@deepseek-ai/dsh-skill';
import type ToolRegistry from '@deepseek-ai/dsh-tools';
type Context = CordisContext & {
    tools: ToolRegistry;
    systemPrompt: SystemPrompt;
    skills: SkillService;
};
export declare const name = "dsh-openmaic";
export declare const inject: string[];
/** Concise prompt for spatial, measurement and bilingual scene activities. */
export declare const LAB3D_PROMPT_TEXT = "## Interactive 3D math lab (study_3d_lab)\nUse `study_3d_lab` for cube-net folding and opposite faces, completing cube nets, voxel structures from front/left/top views, balance scales and equations, box volume and cone/cylinder pouring, or scene-diorama English read-aloud treasure hunts and Chinese poem/text imagery lighting in sequence. Use challenge mode for learner work and keep hints visual and non-spoiling.";
/** Register classroom generation and the upstream teaching tools in the study preset. */
export declare function apply(ctx: Context): void;
export {};
//# sourceMappingURL=index.d.ts.map