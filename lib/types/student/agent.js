import { createStudySkillProvider } from "./skill-provider.js";
import { registerCourseTool } from "./records/tool.js";
import * as OpenmaicAgent from "../index.js";
export const name = 'student-agent';
export const inject = ['skills', 'tools', 'systemPrompt'];
/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context) {
    context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills');
    context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'Load study for a course selected in the textbook library. Generate it with openmaic_generate and its course id. The Host attaches the selected material and saves the classroom. The course list opens classrooms and reads official results.' });
    registerCourseTool(context);
    context.plugin(OpenmaicAgent);
}
//# sourceMappingURL=agent.js.map