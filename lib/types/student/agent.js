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
    context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'For tutoring, practice or revision in this chat, load openmaic-teach. Generate a selected textbook classroom only when requested: load study and pass its course ID and complete teaching requirement to openmaic_generate. The course list opens classrooms and reads official results.' });
    registerCourseTool(context);
    context.plugin(OpenmaicAgent);
}
//# sourceMappingURL=agent.js.map