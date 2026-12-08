import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Source, question and attempt cards extend the existing conversation without replacing its composer. */
import { useCallback, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { Button, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives';
import { activitySchema } from "../learning/activity-schema.js";
import { studentResourceAddress } from "./resource.js";
import { learningAssetAddress } from "./learning-asset.js";
import { LearningAudio } from "./learning-audio.js";
import { answerDocument, frameAnswer } from "./learning-frame.js";
import css from './learning.module.css';
const viewSchema = z.object({ activity: activitySchema, sourceState: z.enum(['current', 'changed', 'missing']), delivery: z.array(z.object({ id: z.string(), state: z.enum(['pending', 'delivered']) })) });
export function LearningCard(props) {
    const [refresh, setRefresh] = useState(0);
    const resource = props.useResource(studentResourceAddress(props.sessionId, { kind: 'learning-activity', id: props.id }) + `&refresh=${refresh}`);
    const parsed = viewSchema.safeParse(resource.value?.data);
    if (!parsed.success)
        return _jsx("div", { className: css.card, children: resource.failure ? _jsxs("p", { role: "alert", children: [resource.failure.message, _jsx(Button, { onClick: () => setRefresh(v => v + 1), children: props.t('learningRefresh') })] }) : _jsx("div", { className: css.loading, "aria-busy": "true", children: _jsx("span", {}) }) });
    return _jsx(CardEditor, { ...props, incoming: parsed.data, failure: resource.failure?.message, reload: () => setRefresh(v => v + 1) }, JSON.stringify([props.sessionId, parsed.data.activity.owner, props.id, props.questionId, props.attemptId]));
}
function Picture({ sessionId, id, hash, label, useResource, t }) {
    const [open, setOpen] = useState(false);
    const value = useResource(open ? learningAssetAddress(sessionId, id, hash) : '');
    return _jsxs("details", { onToggle: e => setOpen(e.currentTarget.open), children: [_jsx("summary", { children: label }), open && (value.value ? _jsx("img", { src: `data:${value.value.mediaType};base64,${value.value.data}`, alt: label }) : _jsx("p", { children: value.failure?.message ?? t('menuLoading') }))] });
}
function QuestionFrame({ question, checkpoint, submit, change, t }) {
    const callbacks = useRef({ submit, change, question });
    callbacks.current = { submit, change, question };
    // The document identity is the Host-issued card instance, never its saving status.
    const initial = useRef(checkpoint);
    const document = useMemo(() => answerDocument(question, initial.current, t), [question.instance, t]);
    const release = useRef(undefined);
    const bind = useCallback((frame) => {
        release.current?.();
        release.current = undefined;
        if (!frame)
            return;
        const receive = (event) => {
            const message = frameAnswer(event, frame, callbacks.current.question);
            if (!message)
                return;
            if (message.action === 'draft') {
                callbacks.current.change(message.answer);
                return;
            }
            void callbacks.current.submit(message.answer, message.requestId).then(() => frame.contentWindow?.postMessage({ type: 'student-answer-result', instance: message.instance, nonce: message.nonce, saved: true }, '*'), () => frame.contentWindow?.postMessage({ type: 'student-answer-result', instance: message.instance, nonce: message.nonce, saved: false }, '*'));
        };
        window.addEventListener('message', receive);
        release.current = () => window.removeEventListener('message', receive);
    }, []);
    return _jsx("iframe", { ref: bind, className: css.frame, title: question.prompt, srcDoc: document, sandbox: "allow-scripts", referrerPolicy: "no-referrer" }, question.instance);
}
function CardEditor({ incoming, failure, reload, ...props }) {
    const { sessionId, api, t, useResource } = props;
    const [override, setOverride] = useState();
    const view = override && override.activity.revision >= incoming.activity.revision ? override : incoming;
    const activity = view.activity, cp = activity.checkpoint;
    const [draft, setDraft] = useState(() => props.attemptId || props.summary ? undefined : api.recover(activity));
    const draftRef = useRef(draft);
    draftRef.current = draft;
    const checkpoint = draft ?? cp, [busy, setBusy] = useState(false), [error, setError] = useState(''), [saving, setSaving] = useState(false);
    const locked = useRef(false), last = useRef(undefined);
    const question = activity.questions.find(q => q.id === (props.questionId ?? (props.material && activity.source.original ? activity.questions[0]?.id : undefined)));
    const attempt = activity.attempts.find(a => a.id === props.attemptId);
    const active = activity.state === 'active', editable = active && !!question && question.id === cp.questionId && question.accepting;
    const saved = (value) => {
        setOverride(value);
        setSaving(false);
        if (JSON.stringify(draftRef.current) === JSON.stringify(value.activity.checkpoint)) {
            draftRef.current = undefined;
            setDraft(undefined);
        }
    };
    function change(value) {
        if (!active)
            return;
        draftRef.current = value;
        setDraft(value);
        setSaving(true);
        setError('');
        api.schedule(activity, value, saved, reason => { setSaving(false); setError(reason.message); });
    }
    async function run(command, retry = false) {
        if (locked.current)
            throw new Error(t('learningSaving'));
        locked.current = true;
        setBusy(true);
        setError('');
        const request = retry && last.current ? last.current : command;
        last.current = request;
        try {
            const result = await api.command(sessionId, request);
            if ('activity' in result)
                saved(result);
            if (request.action === 'answer' || request.action === 'retry' || request.action === 'checkpoint') {
                setDraft(undefined);
                draftRef.current = undefined;
            }
            last.current = undefined;
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('menuUnavailable'));
            throw reason;
        }
        finally {
            locked.current = false;
            setBusy(false);
        }
    }
    const act = (command) => { void run(command).catch(() => { }); };
    const common = () => ({ id: activity.id, requestId: crypto.randomUUID(), revision: activity.revision });
    async function submit(answer, requestId, skipped = false) {
        if (!question)
            return;
        await run({ ...common(), requestId: requestId ?? (last.current?.action === 'answer' ? last.current.requestId : crypto.randomUUID()), action: 'answer', questionId: question.id, questionRevision: question.revision, instance: question.instance, nonce: question.nonce, answer, skipped });
    }
    function answerChange(answer) { change({ ...checkpoint, ...(typeof answer === 'string' ? { draft: answer } : { choices: answer }) }); }
    const text = (value) => _jsx(MarkdownText, { text: value, omitHtml: true, labels: { code: { copyLabel: t('learningCopy'), copiedLabel: t('learningCopied') }, footnotes: t('learningSource') }, pathImages: { resolve: () => undefined } });
    return _jsxs("section", { className: css.card, id: `learning-${props.attemptId ?? props.questionId ?? props.id}`, tabIndex: -1, "aria-label": activity.source.title, children: [_jsxs("header", { className: css.actions, children: [_jsx("h3", { children: activity.source.title }), _jsx("span", { className: css.muted, children: t(activity.state === 'paused' ? 'learningPaused' : activity.state === 'ended' ? 'learningEnded' : 'learningActive') })] }), failure && _jsx("p", { role: "alert", children: failure }), props.material && _jsxs(_Fragment, { children: [view.sourceState !== 'current' && _jsxs("p", { role: "status", children: [t(view.sourceState === 'changed' ? 'learningSourceChanged' : 'learningSourceMissing'), " ", _jsx(Button, { size: "sm", onClick: api.openKnowledge, children: t('learningNewVersion') })] }), _jsxs("details", { open: !activity.source.original, children: [_jsx("summary", { children: t('learningMaterial') }), text(activity.source.text), activity.source.images.map(image => _jsx(Picture, { sessionId, useResource, t, id: activity.id, ...image }, image.hash))] }), activity.source.original && _jsxs("details", { children: [_jsx("summary", { children: t('learningOriginal') }), text([activity.source.original.answer, activity.source.original.reference, activity.source.original.note].filter(Boolean).join('\n\n'))] }), activity.source.audio && _jsx(LearningAudio, { activity, checkpoint, sessionId, useResource, change, t, event: (kind, segmentId) => act({ ...common(), action: 'event', kind, ...(segmentId ? { segmentId } : {}) }) }), !question && !activity.questions.length && _jsx("p", { children: t('learningQuestionWait') })] }), question && !props.summary && _jsxs(_Fragment, { children: [text(question.prompt), editable ? question.presentation === 'card' ? _jsx(QuestionFrame, { question, checkpoint, t, submit, change: answerChange }) : _jsxs("div", { className: css.field, children: [question.type === 'text' ? _jsxs("label", { children: [t('learningAnswer'), _jsx("textarea", { value: checkpoint.draft, maxLength: 12000, disabled: busy, onChange: e => answerChange(e.target.value) })] }) : _jsxs("fieldset", { className: css.choices, disabled: busy, children: [_jsx("legend", { children: t('learningAnswer') }), question.options.map(option => _jsxs("label", { children: [_jsx("input", { type: question.type === 'single' ? 'radio' : 'checkbox', name: question.instance, checked: checkpoint.choices.includes(option.id), onChange: e => answerChange(question.type === 'single' ? [option.id] : e.target.checked ? [...checkpoint.choices, option.id] : checkpoint.choices.filter(id => id !== option.id)) }), option.text] }, option.id))] }), _jsx(Button, { disabled: busy || (question.type === 'text' ? !checkpoint.draft.trim() : !checkpoint.choices.length), onClick: () => { void submit(question.type === 'text' ? checkpoint.draft : checkpoint.choices).catch(() => { }); }, children: t('learningSubmit') })] }) : _jsx("p", { className: css.muted, children: t(activity.state === 'paused' ? 'learningPaused' : question.accepting ? 'learningEnded' : 'learningSaved') }), editable && _jsxs("div", { className: css.actions, children: [question.hints.map((hint, i) => checkpoint.hints.includes(i) ? _jsx("p", { children: hint }, hint) : _jsxs(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => act({ ...common(), action: 'hint', questionId: question.id, hint: i }), children: [t('learningHint'), " ", i + 1] }, hint)), _jsx(Button, { variant: "ghost", size: "sm", disabled: busy, onClick: () => { void submit('', undefined, true).catch(() => { }); }, children: t('learningSkip') })] }), !question.accepting && active && question.id === cp.questionId && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => act({ ...common(), action: 'retry', questionId: question.id }), children: t('learningRetry') })] }), attempt && _jsxs(_Fragment, { children: [text(activity.questions.find(q => q.id === attempt.questionId)?.prompt ?? ''), _jsx("p", { children: attempt.skipped ? t('learningSkipped') : `${t('learningAnswer')}：${Array.isArray(attempt.answer) ? attempt.answer.map(id => activity.questions.find(q => q.id === attempt.questionId)?.options.find(o => o.id === id)?.text ?? id).join('、') : attempt.answer}` }), _jsx("p", { className: css.muted, children: t(attempt.hints.length ? 'learningHintUsed' : 'learningIndependent') }), attempt.feedback.map(f => _jsxs("section", { children: [_jsx("h3", { children: t(f.source === 'parent' ? 'learningParent' : 'learningFeedback') }), text(f.text), f.judgment === 'unknown' && _jsx("p", { children: t('learningUnknown') })] }, f.id)), !attempt.feedback.length && !attempt.skipped && _jsx("p", { role: "status", children: t('learningPending') }), !attempt.skipped && _jsxs("details", { children: [_jsx("summary", { children: t('learningParent') }), _jsx("p", { className: css.muted, children: t('learningConfirmHelp') }), _jsx("div", { className: css.actions, children: ['resolved', 'needs-help'].map(judgment => _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => act({ ...common(), action: 'confirm', attemptId: attempt.id, judgment, text: t(judgment === 'resolved' ? 'learningConfirmed' : 'learningNeedsHelp') }), children: t(judgment === 'resolved' ? 'learningConfirmed' : 'learningNeedsHelp') }, judgment)) })] })] }), props.summary && _jsxs(_Fragment, { children: [_jsx("p", { children: t('learningSummary') }), _jsxs("p", { children: [t('learningAttempts'), "\uFF1A", activity.attempts.filter(a => !a.skipped).length, " \u00B7 ", t('learningSkipped'), "\uFF1A", activity.attempts.filter(a => a.skipped).length] }), activity.attempts.map(a => _jsxs(Button, { size: "sm", variant: "ghost", onClick: () => { void api.open(activity.sessionId, activity.id, a.id).catch(reason => setError(reason instanceof Error ? reason.message : t('menuUnavailable'))); }, children: [t(a.hints.length ? 'learningHintUsed' : 'learningIndependent'), " \u00B7 ", typeof a.answer === 'string' ? a.answer : a.answer.join(', ')] }, a.id))] }), (props.material || props.questionId) && !props.summary && activity.state !== 'ended' && _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => act({ ...common(), action: 'checkpoint', checkpoint, state: active ? 'paused' : 'active' }), children: t(active ? 'learningPause' : 'learningResume') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => act({ ...common(), action: 'checkpoint', checkpoint, state: 'ended' }), children: t('learningEnd') })] }), _jsx("p", { className: css.muted, role: "status", children: t(saving ? 'learningSaving' : draft || error ? 'learningUnsaved' : 'learningSaved') }), view.delivery.some(d => d.state === 'pending') && _jsxs("p", { role: "status", children: [t('learningDeliveryPending'), " ", _jsx(Button, { size: "sm", onClick: () => act({ action: 'deliver', id: activity.id }), children: t('learningDeliver') })] }), error && _jsxs("div", { role: "alert", className: css.error, children: [_jsx("p", { children: error }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", disabled: busy, onClick: () => { if (last.current)
                                    void run(last.current, true).catch(() => { });
                                else
                                    void api.flush(activity.id).catch(() => { }); }, children: t('learningRetrySave') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: reload, children: t('learningRefresh') })] })] }), draft && !saving && !error && _jsxs("p", { children: [t('learningDraftRecovered'), _jsx(Button, { size: "sm", onClick: () => change(draft), children: t('learningRetrySave') })] })] });
}
//# sourceMappingURL=learning-card.js.map