import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { z } from 'zod';
import { NS } from "./locales.js";
import { profileAddress } from "./profile-resource.js";
import { requestKnowledgeLesson } from "./knowledge-intent.js";
import { reportCompanionListening, reportCompanionSignal } from "./companion/companion-bus.js";
import { RecitationPractice } from "./recitation-practice.js";
import css from './learning.module.css';
const recitationSourceSchema = z.object({
    rpcId: z.string(),
    studentRecitation: z.object({
        bookId: z.string(),
        lessonId: z.string(),
        indexSha256: z.string(),
        contentSha256: z.string(),
        title: z.string(),
        subject: z.enum(['chinese', 'english']).optional(),
        segments: z.array(z.object({ id: z.string(), text: z.string() })).min(1),
    }),
});
function TutoringRecitation({ source, sessionId, useResource, t, synthesizeSpeech, checkReading, submit, openKnowledgeLesson }) {
    const parsed = recitationSourceSchema.safeParse(source).data;
    const profile = useResource(parsed ? profileAddress(sessionId, {}, 0) : '');
    if (!parsed)
        return null;
    const { studentRecitation } = parsed;
    return _jsxs(_Fragment, { children: [openKnowledgeLesson && _jsx("div", { className: css.actions, children: _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openKnowledgeLesson(sessionId, studentRecitation.bookId, studentRecitation.lessonId), children: t('listeningBackLesson') }) }), _jsx(RecitationPractice, { title: studentRecitation.title, subject: studentRecitation.subject, segments: studentRecitation.segments, requestId: parsed.rpcId, contentSha256: studentRecitation.contentSha256, learnerGrade: profile.value?.profile?.fields?.grade, synthesize: (request, signal) => synthesizeSpeech(sessionId, request, signal), checkReading: (answer, signal) => checkReading(sessionId, answer, signal), submit: (answer, requestId) => submit(sessionId, answer, requestId), onRecordingChange: active => reportCompanionListening(sessionId, active), onSubmitted: () => reportCompanionSignal(sessionId, 'encouraging'), t: t }, sessionId + ':' + parsed.rpcId + ':' + studentRecitation.contentSha256)] });
}
/** Register the Chinese text-backed recitation card on user messages with verified segments. */
export function registerTutoringRecitation(context, synthesizeSpeech) {
    context.slots.inject('conversation.chat.user.before', () => context.slots.register({
        name: 'conversation.chat.user.before',
        registrant: 'student-tutoring-recitation',
        priority: -11,
        locale: NS,
        select: ({ source }) => recitationSourceSchema.safeParse(source).success ? {} : null,
        inject: () => ({
            synthesizeSpeech,
            checkReading: async (sessionId, answer, signal) => {
                const result = await context.remote.student.checkReading(sessionId, answer, signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                return result.value;
            },
            submit: async (sessionId, answer, requestId) => {
                const result = await context.remote.student.answerTutoring(sessionId, answer, requestId, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
            },
            openKnowledgeLesson: (sessionId, bookId, lessonId) => {
                requestKnowledgeLesson(sessionId, bookId, lessonId);
                context.layout.selectPanel('student-knowledge');
            },
        }),
    }, TutoringRecitation));
}
//# sourceMappingURL=tutoring-recitation.js.map