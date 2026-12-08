import { jsx as _jsx } from "react/jsx-runtime";
import { z } from 'zod';
import { LearningCard } from "./learning-card.js";
import { NS } from "./locales.js";
const sourceSchema = z.object({ studentActivity: z.object({ id: z.string(), action: z.enum(['start', 'answer', 'end']), attemptId: z.string().optional() }) });
const questionResult = z.object({ activityId: z.string(), questionId: z.string(), saved: z.literal(true) });
/** Compact generated activity messages while retaining their original copyable text. */
export const learningMessageRule = {
    id: 'student-learning-message', order: -100,
    match(text, from) {
        if (from !== 0)
            return;
        const header = /^学习活动 [a-f0-9]{40}：([^\n]+)\n材料版本 [a-f0-9]{64}。study_activity read /u.exec(text);
        if (!header)
            return;
        return { id: 'text', start: 0, end: text.length, data: { text, display: header[1] } };
    },
};
function UserLearning({ source, sessionId, useResource, api, t }) {
    const parsed = sourceSchema.safeParse(source);
    if (!parsed.success)
        return null;
    const value = parsed.data.studentActivity;
    return _jsx(LearningCard, { sessionId, useResource, api, t, id: value.id, material: value.action === 'start', summary: value.action === 'end', attemptId: value.attemptId });
}
function cardResults(block) {
    const values = [];
    if ('kind' in block && !block.isError && (block.call?.name ?? block.name) === 'study_activity')
        for (const part of block.content) {
            if (part.type !== 'text')
                continue;
            try {
                const parsed = questionResult.safeParse(JSON.parse(part.text));
                if (parsed.success)
                    values.push(parsed.data);
            }
            catch { }
        }
    return [...values, ...block.subCalls.flatMap(cardResults)];
}
function LearningQuestions({ turn, useChat, useSessions, sessionId, useResource, api, t }) {
    const preset = useSessions(s => s.byId[sessionId]?.projectionValues?.agentPreset), snapshot = useChat(s => s);
    if (preset !== 'student')
        return null;
    const questions = snapshot.locations.getTurn(turn.turn).flatMap(key => {
        const node = snapshot.nodes.get(key);
        return node?.kind === 'tool-call' ? cardResults(node.data.root) : [];
    });
    return questions.map(q => _jsx(LearningCard, { sessionId, useResource, api, t, id: q.activityId, questionId: q.questionId }, q.questionId));
}
export function registerLearningConversation(ctx, api) {
    ctx.uiConversation.userText.register(learningMessageRule);
    ctx.slots.inject('conversation.chat.user.before', () => ctx.slots.register({ name: 'conversation.chat.user.before', registrant: 'student-learning-source', priority: -10, locale: NS, select: props => sourceSchema.safeParse(props.source).success ? {} : null, inject: () => ({ api }) }, UserLearning));
    ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({ name: 'conversation.chat.turnTail', id: 'student-learning-questions', order: 25, locale: NS, inject: () => ({ api }) }, LearningQuestions));
}
//# sourceMappingURL=learning-conversation.js.map