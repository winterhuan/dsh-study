import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './learning.module.css';
/** Keep the draft on failure and reuse the request identity for unchanged retries.
 * @param props - Teaching source, localized labels and native admission callback.
 * @returns An answer form beside its teaching aid.
 */
export function TutoringAnswerForm({ callId, children, submit, t, defaultCollapsed = false, autoSubmitFromFrame = false }) {
    const container = useRef(null);
    const submitButton = useRef(null);
    const [answer, setAnswer] = useState(''), [question, setQuestion] = useState('');
    const [open, setOpen] = useState(!defaultCollapsed);
    const [captured, setCaptured] = useState(false);
    const [pending, setPending] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false);
    const request = useRef(undefined), busy = useRef(false);
    const submitRef = useRef(submit);
    submitRef.current = submit;
    function sendAnswer(nextQuestion, nextAnswer, expandOnError = false) {
        const fn = submitRef.current;
        if (!fn || busy.current || !nextAnswer.trim())
            return;
        const input = { source: { kind: 'aid', callId, question: nextQuestion }, answer: nextAnswer.trim() };
        const payload = JSON.stringify(input);
        if (request.current?.payload !== payload)
            request.current = { payload, id: crypto.randomUUID() };
        busy.current = true;
        setPending(true);
        setError('');
        void fn(input, request.current.id)
            .then(() => { setSent(true); if (autoSubmitFromFrame && defaultCollapsed)
            setOpen(false); })
            .catch(reason => {
            setError(reason instanceof Error ? reason.message : t('tutoringFailed'));
            if (expandOnError)
                setOpen(true);
        })
            .finally(() => { busy.current = false; setPending(false); });
    }
    useEffect(() => {
        const receive = (event) => {
            if (busy.current || !Array.from(document.querySelectorAll('iframe')).some(frame => frame.dataset.openmaicCall === callId && frame.contentWindow === event.source))
                return;
            const data = event.data;
            if (!data || typeof data !== 'object' || !('type' in data) || data.type !== 'dsh-openmaic:answer' || !('token' in data) || data.token !== callId || !('answer' in data) || typeof data.answer !== 'string' || !data.answer.trim() || data.answer.length > 8000 || !('question' in data) || typeof data.question !== 'string' || data.question.length > 2000)
                return;
            setAnswer(data.answer);
            setQuestion(data.question);
            setCaptured(true);
            setSent(false);
            setError('');
            if (autoSubmitFromFrame && submitRef.current) {
                sendAnswer(data.question, data.answer, true);
                return;
            }
            setOpen(true);
            requestAnimationFrame(() => submitButton.current?.focus());
        };
        addEventListener('message', receive);
        return () => removeEventListener('message', receive);
    }, [callId, autoSubmitFromFrame]);
    return _jsxs("div", { ref: container, children: [children, submit && (open ? _jsxs("form", { className: css.editor + (captured && !sent ? ' ' + css.editorReady : ''), onSubmit: event => {
                    event.preventDefault();
                    sendAnswer(question, answer);
                }, children: [question && _jsx("p", { className: css.listeningMeta, children: question }), _jsxs("label", { children: [t('tutoringAnswer'), _jsx("textarea", { maxLength: 8000, value: answer, disabled: pending, onChange: event => { setAnswer(event.target.value); setSent(false); } })] }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { ref: submitButton, type: "submit", size: "sm", variant: sent ? 'outline' : 'primary', disabled: pending || sent || !answer.trim(), children: t(pending ? 'tutoringSending' : sent ? 'tutoringSent' : 'tutoringSend') }), defaultCollapsed && !answer.trim() && _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: pending, onClick: () => setOpen(false), children: t('tutoringHideAnswer') })] }), sent && _jsx("p", { role: "status", children: t('tutoringSaved') }), error && _jsx("p", { role: "alert", children: error })] }) : _jsxs("div", { className: css.actions, style: { marginTop: 8 }, children: [pending && _jsx("span", { className: css.listeningMeta, role: "status", children: t('tutoringSending') }), sent && _jsx("span", { className: css.listeningMeta, role: "status", children: t('tutoringSaved') }), error && _jsx("span", { role: "alert", children: error }), _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: pending, onClick: () => setOpen(true), children: t('tutoringOpenAnswer') })] }))] });
}
//# sourceMappingURL=tutoring-answer.js.map