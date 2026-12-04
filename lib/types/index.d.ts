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
/** Register classroom generation and the upstream teaching tools in the study preset. */
export declare function apply(ctx: Context): void;
export {};
//# sourceMappingURL=index.d.ts.map