import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { TutoringAnswerForm } from "./tutoring-answer.js";
import { NS } from "./locales.js";
import { TeachingAid } from "../../client/TeachingAid.js";
const aidNames = new Set(['openmaic_widget', 'openmaic_slide', 'openmaic_render']);
function results(block) {
    const own = 'kind' in block && !block.isError && aidNames.has(block.call?.name ?? block.name) ? [block] : [];
    return [...own, ...block.subCalls.flatMap(results)];
}
/**
 * Find a Turn's official teaching results and render their retained content.
 * @param props - native Session hooks, Turn identity and locale.
 * @returns no contribution for other presets or Turns without teaching aids.
 */
export function TeachingAids({ turn, useSessions, sessionId, useChat, t, submit }) {
    const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset);
    const snapshot = useChat(value => value);
    const aids = snapshot.locations.getTurn(turn.turn).flatMap(key => {
        const node = snapshot.nodes.get(key);
        return node?.kind === 'tool-call' ? results(node.data.root) : [];
    });
    if (preset !== 'student' || !aids.length)
        return null;
    return _jsxs("section", { className: "student-teaching-aids", "aria-label": t('teachingAids'), children: [_jsx("h3", { children: t('teachingAids') }), _jsx("p", { children: t('teachingAidsHelp') }), aids.map(block => {
                const toolName = block.call?.name ?? block.name;
                return _jsx(TutoringAnswerForm, { callId: block.callId, t: t, defaultCollapsed: toolName === 'openmaic_slide', ...(submit ? { submit: (answer, requestId) => submit(sessionId, answer, requestId) } : {}), children: _jsx(TeachingAid, { callId: block.callId, block: block, toolName: toolName, t: t }) }, block.callId);
            })] });
}
/**
 * Register discovery in the existing completed-reply surface.
 * @param context - native conversation and slot services.
 */
export function registerTeachingAids(context) {
    context.slots.inject('conversation.chat.turnTail', () => context.slots.register({
        name: 'conversation.chat.turnTail', id: 'student-teaching-aids', order: 24, locale: NS,
        inject: () => ({ submit: async (sessionId, answer, requestId) => {
                const result = await context.remote.student.answerTutoring(sessionId, answer, requestId, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
            } }),
    }, TeachingAids));
}
//# sourceMappingURL=teaching-aids.js.map