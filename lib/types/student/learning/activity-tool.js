import { defineTool } from '@deepseek-ai/dsh-tools';
import { z } from 'zod';
import { questionInputSchema } from "./activity-schema.js";
import { learningHash } from "./activity-store.js";
export function registerActivityTool(ctx) {
    ctx.effect(() => ctx.tools.register(defineTool({
        name: 'study_activity',
        description: 'Read selected short-learning material, publish one answer card, or retain tutoring feedback for a saved attempt. Answers and human confirmation come from the learner’s card. Classroom grades remain separate.',
        parameters: {
            action: { type: 'string', required: true, enum: ['list', 'read', 'question', 'feedback'] },
            id: { type: 'string', description: 'Activity ID from the conversation or list.' },
            offset: { type: 'integer', description: 'read: source character offset; returns at most 8000 characters and nextOffset.' },
            question: { type: 'object', description: 'question: one source-grounded question. A variation sets relatedQuestionId.', properties: {
                    prompt: { type: 'string', required: true }, type: { type: 'string', enum: ['text', 'single', 'multiple'], required: true },
                    options: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', required: true }, text: { type: 'string', required: true } }, additionalProperties: false } },
                    hints: { type: 'array', items: { type: 'string' } }, presentation: { type: 'string', enum: ['native', 'card'] }, relatedQuestionId: { type: 'string' },
                }, additionalProperties: false },
            attemptId: { type: 'string', description: 'feedback: saved attempt ID from the answer message.' },
            feedback: { type: 'string', description: 'feedback: concise explanation; identify uncertainty and give a useful next step.' },
            judgment: { type: 'string', enum: ['unknown', 'resolved', 'needs-help'], description: 'Tutoring opinion only; never an official result or human confirmation.' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        isConcurrencySafe: () => false,
        async execute(args, exec) {
            const agent = exec.agent;
            if (!agent?.session.header.cwd || agent.session.header.parentSession || agent.session.header.origin === 'subagent')
                throw new Error('Use the original main learning conversation.');
            const records = agent.ctx.get('studentRecords');
            return records.run(agent.session.header.cwd, async () => {
                exec.signal.throwIfAborted();
                const store = records.ensure(exec), owner = store.courseOwner(), requestId = learningHash([exec.callId, args.action]);
                if (args.action === 'list')
                    return z.json().parse(store.learning.list(owner).filter(a => a.sessionId === agent.session.id).map(a => ({ id: a.id, title: a.source.title, state: a.state })));
                const id = z.string().min(1).parse(args.id);
                if (args.action === 'question') {
                    const activity = store.learning.question(owner, agent.session.id, id, requestId, questionInputSchema.parse(args.question));
                    return { activityId: id, questionId: activity.checkpoint.questionId, saved: true };
                }
                if (args.action === 'feedback') {
                    const attemptId = z.string().min(1).parse(args.attemptId);
                    store.learning.feedback(owner, agent.session.id, id, attemptId, requestId, z.string().trim().min(1).max(6000).parse(args.feedback), z.enum(['unknown', 'resolved', 'needs-help']).parse(args.judgment ?? 'unknown'));
                    return { activityId: id, attemptId, saved: true, source: 'tutor' };
                }
                const activity = store.learning.get(owner, id, agent.session.id), offset = z.number().int().nonnegative().max(activity.source.text.length).parse(args.offset ?? 0);
                const end = Math.min(activity.source.text.length, offset + 8000);
                return z.json().parse({ id, state: activity.state, source: { title: activity.source.title, hash: activity.source.hash, selection: activity.source.selection, text: activity.source.text.slice(offset, end), nextOffset: end < activity.source.text.length ? end : null, audio: activity.source.audio ? { title: activity.source.audio.title, duration: activity.source.audio.duration, transcriptState: activity.source.transcript?.state ?? 'missing' } : null }, question: activity.questions.find(q => q.id === activity.checkpoint.questionId), attempts: activity.attempts.slice(-3), original: activity.source.original });
            });
        },
    })), 'student: short learning');
}
//# sourceMappingURL=activity-tool.js.map