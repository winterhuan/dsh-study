/** A tutor may describe an actual answer, but cannot create response evidence. */
import { z } from 'zod';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { assessmentSchema } from "./schema.js";
import { isStudentTaskSession } from "../task-session.js";
import { selectedKnowledgeLesson } from "../knowledge/read.js";
import { mistakeSchema } from "../mistakes/schema.js";
export function registerLearningFeedback(ctx) {
    ctx.effect(() => ctx.tools.register(defineTool({
        name: 'study_learning_feedback',
        description: 'Record a formative judgment for an actual submitted answer in this conversation. This is tutor feedback, not an official grade or a mastery claim. Call with only attemptId first to inspect its material, allowed concepts and allowed per-item targetIds. For audio-only attempts (no text answer), outcome must be unknown; do not assess unheard audio.',
        parameters: {
            attemptId: { type: 'string', required: true, description: 'The answer identity supplied with the learner submission.' },
            outcome: { type: 'string', enum: ['correct', 'incorrect', 'unknown'], description: 'Omit to inspect. Use unknown if the question or response cannot be assessed (required for audio-only attempts).' },
            hint: { type: 'string', enum: ['independent', 'assisted', 'unknown'], description: 'Independent only when the observed conversation shows no help or answer exposure before this attempt. Unknown when not established.' },
            reason: { type: 'string', description: 'Brief explanation tied to the original question and actual answer, up to 2000 characters.' },
            conceptId: { type: 'string', description: 'Optional exact concept ID returned by inspection. Omit when evidence supports only the lesson.' },
            targetId: { type: 'string', description: 'Optional exact target ID (mistakeId or notebook entryId) returned by inspection for grouped mistakes or batch notebook reviews.' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        isConcurrencySafe: () => false,
        async execute(args, exec) {
            const agent = exec.agent;
            if (!agent || agent.session.header.parentSession || agent.session.header.origin === 'subagent' || isStudentTaskSession(agent.session.id) || !agent.session.header.cwd)
                throw new Error('Use the original main learning conversation.');
            const records = agent.ctx.get('studentRecords');
            return records.run(agent.session.header.cwd, async () => {
                const store = records.ensure(exec), owner = store.courseOwner(), ownerKey = JSON.stringify(owner);
                const attempt = agent.ctx.get('studentRecent').attempts(agent.session).find(row => row.id === args.attemptId);
                if (!attempt?.material || JSON.stringify(attempt.material.owner) !== ownerKey)
                    throw new Error('No source-bound actual attempt for this learner and term.');
                const selection = attempt.material.selection;
                const catalog = await agent.ctx.get('student').knowledge(agent.session.id, { kind: 'catalog' }, exec.signal);
                let concepts = [];
                if ('bookId' in selection && catalog.kind === 'catalog') {
                    try {
                        const { lesson } = selectedKnowledgeLesson(catalog.books, { bookId: selection.bookId, lessonId: selection.lessonId, indexSha256: selection.indexSha256 }, { allowSupplemental: true });
                        concepts = catalog.books.find(book => book.book.id === selection.bookId).index.concepts.filter(item => item.sources.some(source => source.lessonId === lesson.id)).map(item => ({ id: item.id, name: item.name }));
                    }
                    catch {
                        // Retain assessment capability even when the textbook index changed after the attempt was submitted.
                        concepts = [];
                    }
                }
                const targets = selection.kind === 'mistakes'
                    ? selection.questions.map(item => {
                        const row = store.mistakes.row('question/' + item.mistakeId);
                        const parsed = row?.value ? mistakeSchema.safeParse(row.value).data : undefined;
                        return { id: item.mistakeId, label: parsed ? `${parsed.number || item.mistakeId}: ${parsed.stem.slice(0, 80)}` : item.mistakeId };
                    })
                    : selection.kind === 'vocabulary'
                        ? store.vocabulary.byIds(ownerKey, selection.entryIds).map(entry => ({ id: entry.id, label: entry.term }))
                        : selection.kind === 'chinese-wordbook'
                            ? store.chineseWordbook.byIds(ownerKey, selection.entryIds).map(entry => ({ id: entry.id, label: entry.term }))
                            : selection.kind === 'math-notebook'
                                ? store.mathNotebook.byIds(ownerKey, selection.entryIds).map(entry => ({ id: entry.id, label: entry.title }))
                                : [];
                if ('entryIds' in selection)
                    for (const id of selection.entryIds) {
                        if (!targets.some(item => item.id === id))
                            targets.push({ id, label: id });
                    }
                const submittedTargetId = targets.find(item => item.id === attempt.targetId)?.id ?? null;
                if (!args.outcome)
                    return z.json().parse({ question: attempt.question, answer: attempt.answer, recording: attempt.recording, audioOnly: Boolean(attempt.recording && !attempt.answer), concepts, targets, submittedTargetId, existing: store.learningProfile.assessment(ownerKey, agent.session.id, attempt.id) ?? null });
                const assessment = assessmentSchema.parse(args);
                if (assessment.conceptId && !concepts.some(item => item.id === assessment.conceptId))
                    throw new Error('Choose a concept from the inspected lesson.');
                if (assessment.targetId && !targets.some(item => item.id === assessment.targetId))
                    throw new Error('Choose a targetId from the inspected selection.');
                if (submittedTargetId && assessment.targetId && assessment.targetId !== submittedTargetId)
                    throw new Error('Use the submittedTargetId for this answer.');
                if (attempt.recording && !attempt.answer && assessment.outcome !== 'unknown')
                    throw new Error('Audio-only attempts retain an unknown outcome; do not infer pronunciation scores.');
                exec.signal.throwIfAborted();
                store.learningProfile.assess(ownerKey, agent.session.id, assessment);
                return { recorded: true, attemptId: attempt.id, source: 'tutor' };
            });
        },
    })), 'student: formative feedback');
}
//# sourceMappingURL=tool.js.map