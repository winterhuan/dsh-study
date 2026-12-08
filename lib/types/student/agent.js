import { createStudySkillProvider } from "./skill-provider.js";
import { registerActivityTool } from "./learning/activity-tool.js";
import { registerCourseTool } from "./records/tool.js";
import * as OpenmaicAgent from "../index.js";
export const name = 'student-agent';
export const inject = ['skills', 'tools', 'systemPrompt'];
/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context) {
    context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills');
    context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'For admitted short learning, use study_activity to read the retained material, publish one question and save feedback for the exact attempt. Wait for a card answer; free chat is not an assessed attempt. For other tutoring, load openmaic-teach. Generate a selected textbook classroom only when requested: load study and pass its course ID and complete teaching requirement to openmaic_generate. The course list opens classrooms and reads official results.' });
    registerCourseTool(context);
    registerActivityTool(context);
    context.plugin(OpenmaicAgent);
}
//# sourceMappingURL=agent.js.map