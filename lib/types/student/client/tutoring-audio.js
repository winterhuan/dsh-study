import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import { z } from 'zod';
import { NS } from "./locales.js";
import { knowledgeAddress } from "./resource.js";
import css from './learning.module.css';
/** Play the selected library recording from its tutoring turn. */
function TutoringAudio({ source, sessionId, useResource, t }) {
    const [load, setLoad] = useState(0);
    const selection = audioSource.safeParse(source).data?.studentAudio;
    const address = selection && load ? knowledgeAddress(sessionId, { kind: 'audio', bookId: selection.bookId, audioId: selection.audioId, sha256: selection.sha256 }, load) : '';
    const audio = useResource(address);
    if (!selection)
        return null;
    if (audio.value?.kind === 'audio')
        return _jsx("audio", { className: css.tutoringAudio, controls: true, preload: "metadata", "aria-label": t('learningRecording'), src: `data:${audio.value.mediaType};base64,${audio.value.data}` });
    return _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: !!load && !audio.failure, onClick: () => setLoad(value => value + 1), children: t(load && !audio.failure ? 'learningLoadingRecording' : 'learningLoadRecording') }), audio.failure && _jsx("span", { role: "alert", children: audio.failure.message })] });
}
const audioSource = z.object({ studentAudio: z.object({ bookId: z.string(), audioId: z.string(), sha256: z.string() }) });
/** Mount the recording player on user messages that carry verified listening material. */
export function registerTutoringAudio(context) {
    context.slots.inject('conversation.chat.user.before', () => context.slots.register({
        name: 'conversation.chat.user.before', registrant: 'student-tutoring-audio', priority: -10, locale: NS,
        select: ({ source }) => audioSource.safeParse(source).success ? {} : null,
    }, TutoringAudio));
}
//# sourceMappingURL=tutoring-audio.js.map