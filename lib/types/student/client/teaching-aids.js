import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createElement as _createElement } from "react";
import { useEffect } from 'react';
import { z } from 'zod';
import { TutoringAnswerForm } from "./tutoring-answer.js";
import { reportAssistantReply, reportCompanionSignal } from "./companion/companion-bus.js";
import { NS } from "./locales.js";
import { TeachingAid } from "../../client/TeachingAid.js";
import { openmaicMetaFrom } from "../../fragment.js";
const aidNames = new Set(['openmaic_widget', 'openmaic_slide', 'openmaic_render']);
const boundSource = z.object({ material: z.object({ selection: z.object({ kind: z.string() }) }).optional() });
const learningSource = z.object({ studentLearning: boundSource.optional(), studentAttempt: boundSource.optional() });
function results(block) {
    const own = 'kind' in block && !block.isError && aidNames.has(block.call?.name ?? block.name) ? [block] : [];
    return [...own, ...block.subCalls.flatMap(results)];
}
function hasBuiltInInteraction(toolName, block) {
    if (toolName === 'openmaic_slide' || toolName === 'openmaic_widget')
        return true;
    if (toolName !== 'openmaic_render')
        return false;
    const meta = openmaicMetaFrom(block.meta);
    return !!meta && /openmaicSubmitAnswer|<form\b|<textarea\b|<input\b/iu.test(meta.fragment);
}
function hasBuiltInSubmitForm(toolName, block) {
    if (toolName !== 'openmaic_render')
        return false;
    const meta = openmaicMetaFrom(block.meta);
    return !!meta && /<form\b/iu.test(meta.fragment);
}
/**
 * Find a Turn's official teaching results and render their retained content.
 * @param props - native Session hooks, Turn identity and locale.
 * @returns no contribution for other presets or Turns without teaching aids.
 */
export function TeachingAids({ turn, useSessions, sessionId, useChat, t, submit, draftHint }) {
    const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset);
    const snapshot = useChat(value => value);
    const turnKeys = snapshot.locations.getTurn(turn.turn);
    const settledText = preset === 'student' ? turnKeys.flatMap(key => {
        const node = snapshot.nodes.get(key);
        if (node?.kind !== 'assistant-step')
            return [];
        const data = node.data;
        if (data.status !== 'settled')
            return [];
        return data.blocks.flatMap(block => block.kind === 'text' ? [block.text] : []);
    }).join('\n').trim() : '';
    useEffect(() => {
        if (preset === 'student' && settledText && turn.end)
            reportAssistantReply(sessionId, turn.turn, settledText, turn.end.time);
    }, [preset, sessionId, turn.turn, turn.end, settledText]);
    const hintProps = { sessionId, draftHint: draftHint ? (prompt) => draftHint(sessionId, prompt) : undefined };
    const aids = turnKeys.flatMap(key => {
        const node = snapshot.nodes.get(key);
        return node?.kind === 'tool-call' ? results(node.data.root) : [];
    });
    if (preset !== 'student')
        return null;
    if (!aids.length) {
        if (!settledText || !submit)
            return null;
        const last = turnKeys.findLast(key => snapshot.nodes.get(key)?.kind === 'assistant-step');
        let bound = false;
        for (let index = last ? snapshot.order.lastIndexOf(last) - 1 : -1; index >= 0; index--) {
            const node = snapshot.nodes.get(snapshot.order[index]);
            if (node?.kind !== 'user' && node?.kind !== 'steering')
                continue;
            const source = learningSource.safeParse(node.data.source).data;
            if (!source?.studentLearning && !source?.studentAttempt?.material)
                continue;
            bound = !!(source.studentLearning?.material ?? source.studentAttempt?.material);
            break;
        }
        if (!bound)
            return null;
        return _createElement(TutoringAnswerForm, { ...hintProps, key: `turn-${turn.turn}`, callId: `turn-${turn.turn}`, sourceKind: "turn", initialQuestion: settledText.slice(-300), t: t, defaultCollapsed: true, submit: async (answer, requestId) => { await submit(sessionId, answer, requestId); reportCompanionSignal(sessionId, 'encouraging'); } });
    }
    return _jsxs("section", { className: "student-teaching-aids", "aria-label": t('teachingAids'), children: [_jsx("h3", { children: t('teachingAids') }), _jsx("p", { children: t('teachingAidsHelp') }), aids.map(block => {
                const toolName = block.call?.name ?? block.name;
                return _createElement(TutoringAnswerForm, { ...hintProps, key: block.callId, callId: block.callId, t: t, defaultCollapsed: hasBuiltInInteraction(toolName, block), autoSubmitFromFrame: hasBuiltInSubmitForm(toolName, block), ...(submit ? { submit: async (answer, requestId) => { await submit(sessionId, answer, requestId); reportCompanionSignal(sessionId, 'encouraging'); } } : {}) },
                    _jsx(TeachingAid, { callId: block.callId, block: block, toolName: toolName, t: t }));
            })] });
}
/**
 * Register discovery in the existing completed-reply surface.
 * @param context - native conversation and slot services.
 * @param draftHint - append a question without sending it.
 */
export function registerTeachingAids(context, draftHint) {
    context.slots.inject('conversation.chat.turnTail', () => context.slots.register({
        name: 'conversation.chat.turnTail', id: 'student-teaching-aids', order: 24, locale: NS,
        inject: () => ({ draftHint, submit: async (sessionId, answer, requestId) => {
                const result = await context.remote.student.answerTutoring(sessionId, answer, requestId, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
            } }),
    }, TeachingAids));
}
//# sourceMappingURL=teaching-aids.js.map