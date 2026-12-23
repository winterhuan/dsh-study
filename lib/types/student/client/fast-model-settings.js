import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Button, SettingsForm, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useEffect, useRef, useState } from 'react';
import css from './openmaic-settings.module.css';
const CATEGORIES = ['vision', 'exam', 'knowledge', 'fast'];
const CATEGORY_COPY = {
    vision: { title: 'modelCatVision', desc: 'modelCatVisionDesc' },
    exam: { title: 'modelCatExam', desc: 'modelCatExamDesc' },
    knowledge: { title: 'modelCatKnowledge', desc: 'modelCatKnowledgeDesc' },
    fast: { title: 'modelCatFast', desc: 'modelCatFastDesc' },
};
function readRecord(source, key) {
    if (typeof source !== 'object' || source === null)
        return undefined;
    const entry = Object.entries(source).find(([name]) => name === key);
    return typeof entry?.[1] === 'object' && entry[1] !== null ? entry[1] : undefined;
}
function readString(source, key) {
    if (typeof source !== 'object' || source === null)
        return '';
    const entry = Object.entries(source).find(([name]) => name === key);
    return typeof entry?.[1] === 'string' ? entry[1].trim() : '';
}
function encodeRoute(provider, model) {
    return provider && model ? JSON.stringify([provider, model]) : '';
}
function decodeRoute(encoded) {
    if (!encoded)
        return { provider: '', model: '' };
    try {
        const parsed = JSON.parse(encoded);
        if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
            return { provider: parsed[0], model: parsed[1] };
        }
    }
    catch { /* ignore invalid option value */ }
    return { provider: '', model: '' };
}
/** Configure explicit DSH provider/model assignments per Study operation category; blank follows the session main model.
 * @param props - Host-owned settings form, optional live model lister, localized copy and save notification.
 * @returns The per-operation model routing settings section.
 */
export function FastModelSettings({ form, listModels, t, notify, }) {
    const modelsRoot = form?.state.value?.models;
    const legacyFast = form?.state.value?.fastModel;
    const stored = {
        vision: { provider: readString(readRecord(modelsRoot, 'vision'), 'provider'), model: readString(readRecord(modelsRoot, 'vision'), 'model') },
        exam: { provider: readString(readRecord(modelsRoot, 'exam'), 'provider'), model: readString(readRecord(modelsRoot, 'exam'), 'model') },
        knowledge: { provider: readString(readRecord(modelsRoot, 'knowledge'), 'provider'), model: readString(readRecord(modelsRoot, 'knowledge'), 'model') },
        fast: (() => {
            const directProvider = readString(readRecord(modelsRoot, 'fast'), 'provider');
            const directModel = readString(readRecord(modelsRoot, 'fast'), 'model');
            if (directProvider || directModel)
                return { provider: directProvider, model: directModel };
            return { provider: readString(legacyFast, 'provider'), model: readString(legacyFast, 'model') };
        })(),
    };
    const [drafts, setDrafts] = useState({});
    const [catalog, setCatalog] = useState([]);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const inFlight = useRef(false);
    useEffect(() => {
        if (!listModels)
            return;
        const controller = new AbortController();
        void listModels(controller.signal).then(items => {
            if (!controller.signal.aborted)
                setCatalog(items);
        }).catch(() => { });
        return () => controller.abort();
    }, [listModels]);
    const currentOf = (category) => drafts[category] ?? stored[category];
    const updateSlot = (category, next) => {
        setDrafts(prev => ({ ...prev, [category]: next }));
        setFailed(false);
    };
    const invalidByCat = {
        vision: (currentOf('vision').provider.trim().length > 0) !== (currentOf('vision').model.trim().length > 0),
        exam: (currentOf('exam').provider.trim().length > 0) !== (currentOf('exam').model.trim().length > 0),
        knowledge: (currentOf('knowledge').provider.trim().length > 0) !== (currentOf('knowledge').model.trim().length > 0),
        fast: (currentOf('fast').provider.trim().length > 0) !== (currentOf('fast').model.trim().length > 0),
    };
    const hasInvalid = CATEGORIES.some(cat => invalidByCat[cat]);
    const dirty = CATEGORIES.some(cat => {
        const cur = currentOf(cat);
        return cur.provider.trim() !== stored[cat].provider || cur.model.trim() !== stored[cat].model;
    });
    const available = form?.state.status === 'ready';
    const writable = available && form.state.writable;
    async function commit() {
        if (!form || !writable || !dirty || hasInvalid || inFlight.current)
            return;
        inFlight.current = true;
        setSaving(true);
        setFailed(false);
        let saved = false;
        try {
            const ops = [];
            for (const category of CATEGORIES) {
                const cur = currentOf(category);
                const nextProvider = cur.provider.trim();
                const nextModel = cur.model.trim();
                if (nextProvider !== stored[category].provider || nextModel !== stored[category].model) {
                    ops.push({ op: 'set', path: ['models', category, 'provider'], value: nextProvider });
                    ops.push({ op: 'set', path: ['models', category, 'model'], value: nextModel });
                    if (category === 'fast' && (readString(legacyFast, 'provider') || readString(legacyFast, 'model'))) {
                        ops.push({ op: 'set', path: ['fastModel', 'provider'], value: '' });
                        ops.push({ op: 'set', path: ['fastModel', 'model'], value: '' });
                    }
                }
            }
            saved = await form.mutate(ops, form.state.revision);
            if (saved)
                setDrafts({});
        }
        catch {
            saved = false;
        }
        finally {
            inFlight.current = false;
            setSaving(false);
            setFailed(!saved);
            notify(saved);
        }
    }
    return _jsxs("section", { className: css.section, "aria-label": t('fastModelTitle'), children: [_jsx("h3", { className: css.title, children: t('fastModelTitle') }), _jsx("p", { className: css.description, children: t('fastModelHint') }), _jsx(SettingsForm, { labels: { unavailable: t('loadFailed'), readOnly: t('readOnly'), saveFailed: t('fastModelSaveFailed'), save: t('fastModelSave'), saving: t('saving') }, state: { available, writable, dirty, invalid: hasInvalid || !writable, saving, failed }, onSave: () => void commit(), onDiscard: () => { setDrafts({}); setFailed(false); }, children: _jsx("div", { className: css.routingList, children: CATEGORIES.map(category => {
                        const slot = currentOf(category);
                        const p = slot.provider.trim();
                        const m = slot.model.trim();
                        const invalid = invalidByCat[category];
                        const encoded = encodeRoute(p, m);
                        const options = category === 'vision'
                            ? [...catalog].sort((a, b) => Number(b.supportsImage) - Number(a.supportsImage))
                            : catalog;
                        const hasCustom = Boolean(encoded && !options.some(item => item.provider === p && item.model === m));
                        const copy = CATEGORY_COPY[category];
                        return _jsxs("div", { className: css.routingCard, children: [_jsxs("div", { className: css.routingHead, children: [_jsx("label", { className: css.routingTitle, htmlFor: `student-model-select-${category}`, children: t(copy.title) }), (p || m) && _jsx(Button, { size: "sm", variant: "ghost", disabled: !writable || saving, onClick: () => updateSlot(category, { provider: '', model: '' }), children: t('reset') })] }), _jsx("p", { className: css.routingDesc, children: t(copy.desc) }), _jsx("div", { className: css.routingPickerRow, children: _jsxs("select", { id: `student-model-select-${category}`, className: css.routingSelect, "aria-label": t(copy.title), value: encoded, disabled: !writable || saving, onChange: event => updateSlot(category, decodeRoute(event.target.value)), children: [_jsx("option", { value: "", children: t('modelFollowMain') }), hasCustom && _jsxs("option", { value: encoded, children: [p, " / ", m] }), options.map(item => {
                                                const optValue = encodeRoute(item.provider, item.model);
                                                const label = `${item.providerName === item.provider ? item.provider : `${item.providerName} (${item.provider})`} / ${item.modelName === item.model ? item.model : `${item.modelName} (${item.model})`}${item.supportsImage ? ` · ${t('modelSupportsImage')}` : ''}`;
                                                return _jsx("option", { value: optValue, children: label }, optValue);
                                            })] }) }), invalid && _jsx("p", { className: css.error, role: "alert", children: t('fastModelPairRequired') }), _jsxs("details", { className: css.routingManual, open: invalid || (!catalog.length && (!!p || !!m)), children: [_jsx("summary", { children: t('modelManualToggle') }), _jsxs("div", { className: css.routingManualFields, children: [_jsx(SettingsValueField, { id: `student-model-${category}-provider`, label: t('fastModelProvider'), hint: t('fastModelProviderHint'), text: slot.provider, overridden: !!p, invalid: invalid && !p, overriddenLabel: t('configured'), resetLabel: t('reset'), invalidLabel: t('fastModelPairRequired'), disabled: !writable || saving, onEdit: value => updateSlot(category, { ...slot, provider: value }), onReset: () => updateSlot(category, { ...slot, provider: '' }) }), _jsx(SettingsValueField, { id: `student-model-${category}-name`, label: t('fastModelName'), hint: t('fastModelNameHint'), text: slot.model, overridden: !!m, invalid: invalid && !m, overriddenLabel: t('configured'), resetLabel: t('reset'), invalidLabel: t('fastModelPairRequired'), disabled: !writable || saving, onEdit: value => updateSlot(category, { ...slot, model: value }), onReset: () => updateSlot(category, { ...slot, model: '' }) })] })] })] }, category);
                    }) }) })] });
}
//# sourceMappingURL=fast-model-settings.js.map