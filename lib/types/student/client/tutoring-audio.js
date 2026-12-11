import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { z } from 'zod';
import { NS } from "./locales.js";
import { knowledgeAddress } from "./resource.js";
import { ListeningPractice } from "./listening-practice.js";
import css from './learning.module.css';
const audioSource = z.object({ rpcId: z.string(), studentAudio: z.object({ bookId: z.string(), audioId: z.string(), sha256: z.string() }) });
/** Load original audio and reviewed timing only when the learner opens practice. */
function TutoringAudio({ source, sessionId, useResource, t, readTranscript, submit, confirmReceipt, checkReading }) {
    const [load, setLoad] = useState(0), [ready, setReady] = useState(false);
    const [transcript, setTranscript] = useState(null), [error, setError] = useState('');
    const selection = audioSource.safeParse(source).data;
    const address = selection && load ? knowledgeAddress(sessionId, { kind: 'audio', ...selection.studentAudio }, load) : '';
    const audio = useResource(address);
    if (!selection)
        return null;
    if (audio.value?.kind === 'audio' && ready)
        return _jsx(ListeningPractice, { checkReading: (answer, signal) => checkReading(sessionId, answer, signal), storageKey: 'study-listening:' + sessionId + ':' + selection.rpcId + ':' + selection.studentAudio.sha256, confirmReceipt: id => confirmReceipt(sessionId, id), src: `data:${audio.value.mediaType};base64,${audio.value.data}`, transcript: transcript, requestId: selection.rpcId, submit: (answer, requestId) => submit(sessionId, answer, requestId), t: t }, sessionId + selection.rpcId + (transcript?.revision ?? 0));
    return _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: !!load && !audio.failure && !error, onClick: () => {
                    setLoad(value => value + 1);
                    setError('');
                    setReady(false);
                    void readTranscript(sessionId, selection.studentAudio).then(value => { setTranscript(value); setReady(true); }).catch(reason => setError(reason instanceof Error ? reason.message : t('tutoringFailed')));
                }, children: t(load && !audio.failure && !error ? 'learningLoadingRecording' : 'learningLoadRecording') }), (audio.failure || error) && _jsx("span", { role: "alert", children: error || audio.failure?.message })] });
}
/** Mount listening practice on messages carrying verified listening material. */
export function registerTutoringAudio(context) {
    context.slots.inject('conversation.chat.user.before', () => context.slots.register({
        name: 'conversation.chat.user.before', registrant: 'student-tutoring-audio', priority: -10, locale: NS,
        select: ({ source }) => audioSource.safeParse(source).success ? {} : null,
        inject: () => ({
            checkReading: async (sessionId, answer, signal) => {
                const result = await context.remote.student.checkReading(sessionId, answer, signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                return result.value;
            },
            confirmReceipt: async (sessionId, id) => {
                const result = await context.remote.student.tutoringReceipt(sessionId, id, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                return result.value;
            },
            readTranscript: async (sessionId, selection) => {
                const result = await context.remote.student.learningTranscript(sessionId, { action: 'read', ...selection }, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                return result.value;
            },
            submit: async (sessionId, answer, requestId) => {
                const result = await context.remote.student.answerTutoring(sessionId, answer, requestId, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
            },
        }),
    }, TutoringAudio));
}
//# sourceMappingURL=tutoring-audio.js.map