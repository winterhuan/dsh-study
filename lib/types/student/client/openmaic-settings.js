import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { Button, IconLoadingOutlineRegular, SettingsForm, SettingsSecretField, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import { lazy, Suspense, useRef, useState } from 'react';
import { JevSettings } from "./jev-settings.js";
import { NS, en, zh } from "./openmaic-settings-copy.js";
import css from './openmaic-settings.module.css';
const LazyTtsSettings = lazy(() => import("./tts-settings.js").then(mod => ({ default: mod.TtsSettings })));
const LazyFastModelSettings = lazy(() => import("./fast-model-settings.js").then(mod => ({ default: mod.FastModelSettings })));
const LazyVideoSettings = lazy(() => import("./video-settings.js").then(mod => ({ default: mod.VideoSettings })));
const fields = ['accessCode', 'account', 'password'];
const emptyDraft = { accessCode: '', account: '', password: '' };
/** Render write-only credentials with local drafts that disappear when the page closes.
 * @param props - Plugin page, localized copy, resource reader and credential actions.
 * @returns The authorization form or its loading and retry state.
 */
export function OpenmaicSettingsCard(props) {
    const [revision, refresh] = useState(0);
    const state = props.useResource(props.view === 'summary' ? '' : `dsh-resource://student-openmaic-settings/current?revision=${revision}`);
    if (props.view === 'summary')
        return props.t('description');
    return _jsxs("div", { className: css.section, children: [_jsx(JevSettings, { form: props.form, t: props.t, notify: props.notify }), _jsxs(Suspense, { fallback: null, children: [_jsx(LazyTtsSettings, { form: props.form, t: props.t, notify: props.notify }), _jsx(LazyFastModelSettings, { form: props.form, listModels: props.listModels, t: props.t, notify: props.notify }), _jsx(LazyVideoSettings, { doctor: props.videoDoctor, t: props.t })] }), _jsxs("section", { className: css.section, "aria-label": props.t('title'), children: [_jsx("h3", { className: css.title, children: props.t('title') }), state.status === 'failed' && _jsxs("div", { className: css.error, role: "alert", children: [props.t('loadFailed'), " ", _jsx(Button, { size: "sm", onClick: () => refresh(value => value + 1), children: props.t('retry') })] }), !state.value && state.status !== 'failed' && _jsx("div", { className: css.loading, role: "status", "aria-label": props.t('loading'), children: _jsx(IconLoadingOutlineRegular, { size: 24 }) }), state.value && _jsx(CredentialForm, { ...props, settings: state.value, unavailable: state.status !== 'live' }, JSON.stringify(fields.map(field => state.value[field].ref)))] })] });
}
function CredentialForm({ settings, unavailable, save, notify, t }) {
    const [draft, setDraft] = useState(emptyDraft);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const inFlight = useRef(false);
    async function commit() {
        if (inFlight.current || unavailable)
            return;
        inFlight.current = true;
        setSaving(true);
        setFailed(false);
        let complete = true;
        try {
            for (const field of fields) {
                const value = draft[field];
                if (!value)
                    continue;
                if (!settings[field].writable || !await save(field, settings[field].ref, value)) {
                    complete = false;
                    continue;
                }
                setDraft(current => ({ ...current, [field]: '' }));
            }
        }
        catch {
            complete = false;
        }
        finally {
            inFlight.current = false;
            setSaving(false);
            setFailed(!complete);
            notify(complete);
        }
    }
    return _jsxs(SettingsForm, { labels: { unavailable: t('loadFailed'), readOnly: t('readOnly'), saveFailed: t('saveFailed'), save: t('save'), saving: t('saving') }, state: { available: true, writable: fields.some(field => settings[field].writable), dirty: fields.some(field => !!draft[field]), invalid: unavailable, saving, failed }, onSave: () => void commit(), onDiscard: () => setDraft(emptyDraft), children: [fields.map(field => _jsx(SettingsSecretField, { id: `student-openmaic-${field}`, label: t(field), hint: t(`${field}Hint`), text: draft[field], configured: settings[field].configured, stateLabel: t(settings[field].configured ? 'configured' : 'unconfigured'), disabled: unavailable || saving || !settings[field].writable, onEdit: value => { setDraft(current => ({ ...current, [field]: value })); setFailed(false); } }, field)), _jsx("p", { className: css.description, children: t('storageHint') })] });
}
function SettingsToast({ useNotice, dismiss, t }) {
    const notice = useNotice(value => value);
    return notice && _jsx(Toast, { text: t(notice.saved ? 'saved' : 'saveFailed'), ...notice.saved ? { tone: 'success' } : {}, onDone: dismiss }, notice.id);
}
/** Mount Student's configuration and refresh presence after credential changes.
 * @param ctx - Student client context owning registrations and subscriptions.
 */
export function registerOpenmaicSettings(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'student: OpenMAIC settings copy');
    ctx.inject(['remote.studentOpenmaicSettings'], scope => {
        const remote = scope.remote.studentOpenmaicSettings;
        const notice = createSnapshotStore(undefined);
        let id = 0;
        const actions = {
            save: async (field, ref, value) => (await remote.set(field, ref, value)).ok,
            notify: saved => notice.set({ id: ++id, saved }),
            videoDoctor: async (signal) => {
                const result = await remote.videoDoctor(signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                return result.value;
            },
            listModels: async (signal) => {
                const result = await remote.listModels(signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                return result.value;
            },
        };
        scope.effect(() => scope.resources.register({
            protocol: 'student-openmaic-settings',
            async *open(_address, { signal }) {
                let wake = Promise.withResolvers();
                const changed = () => wake.resolve();
                const off = scope.remote.$on('credentials/reference-updated', changed);
                const reset = scope.on('connection/reset', changed);
                signal.addEventListener('abort', changed, { once: true });
                try {
                    while (!signal.aborted) {
                        const pending = wake.promise;
                        try {
                            const result = await remote.describe(signal);
                            if (!signal.aborted)
                                yield result;
                        }
                        catch {
                            if (!signal.aborted)
                                yield { ok: false, error: new RemoteError('student/unavailable', 'Could not load OpenMAIC settings.', {}) };
                        }
                        await pending;
                        wake = Promise.withResolvers();
                    }
                }
                finally {
                    off();
                    reset();
                    signal.removeEventListener('abort', changed);
                }
            },
        }), 'student: OpenMAIC credential presence');
        scope.slots.inject('plugins.item', () => scope.slots.register({ name: 'plugins.item', id: 'student', order: 50, label: () => scope.locale.bind(NS)('nav'), locale: NS, inject: () => actions }, OpenmaicSettingsCard));
        scope.slots.inject('shell.overlay', () => scope.slots.register({ name: 'shell.overlay', id: 'student-openmaic-settings-toast', locale: NS, inject: () => ({ hooks: { notice }, dismiss: () => notice.set(undefined) }) }, SettingsToast));
    });
}
//# sourceMappingURL=openmaic-settings.js.map