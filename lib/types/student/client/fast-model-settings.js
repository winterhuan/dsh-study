import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Button, SettingsForm, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useEffect, useState } from 'react';
import { readRecord, readString, useConfigSettingsForm } from "./use-config-settings.js";
import css from './openmaic-settings.module.css';
const CATEGORIES = [
    ['vision', 'modelCatVision', 'modelCatVisionDesc'],
    ['exam', 'modelCatExam', 'modelCatExamDesc'],
    ['knowledge', 'modelCatKnowledge', 'modelCatKnowledgeDesc'],
    ['fast', 'modelCatFast', 'modelCatFastDesc'],
];
const SLOT_FIELDS = [
    { key: 'provider', idSuffix: 'provider', label: 'fastModelProvider', hint: 'fastModelProviderHint' },
    { key: 'model', idSuffix: 'name', label: 'fastModelName', hint: 'fastModelNameHint' },
];
const readSlot = (source) => ({ provider: readString(source, 'provider').trim(), model: readString(source, 'model').trim() });
const encodeRoute = (provider, model) => provider && model ? JSON.stringify([provider, model]) : '';
const isSlotInvalid = (slot) => (slot.provider.trim().length > 0) !== (slot.model.trim().length > 0);
function decodeRoute(encoded) {
    try {
        const parsed = encoded ? JSON.parse(encoded) : null;
        if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string')
            return { provider: parsed[0], model: parsed[1] };
    }
    catch { /* ignore invalid option value */ }
    return { provider: '', model: '' };
}
/** Configure explicit DSH provider/model assignments per Study operation category; blank follows the session main model. */
export function FastModelSettings({ form, listModels, t, notify }) {
    const modelsRoot = form?.state.value?.models, legacyFast = form?.state.value?.fastModel;
    const storedOf = (category) => {
        const direct = readSlot(readRecord(modelsRoot, category));
        return category === 'fast' && !direct.provider && !direct.model ? readSlot(legacyFast) : direct;
    };
    const [drafts, setDrafts] = useState({});
    const [catalog, setCatalog] = useState([]);
    useEffect(() => {
        if (!listModels)
            return;
        const ctl = new AbortController();
        void listModels(ctl.signal).then(items => { if (!ctl.signal.aborted)
            setCatalog(items); }).catch(() => { });
        return () => ctl.abort();
    }, [listModels]);
    const currentOf = (cat) => drafts[cat] ?? storedOf(cat);
    const hasInvalid = CATEGORIES.some(([cat]) => isSlotInvalid(currentOf(cat)));
    const dirty = CATEGORIES.some(([cat]) => { const cur = currentOf(cat), prev = storedOf(cat); return cur.provider.trim() !== prev.provider || cur.model.trim() !== prev.model; });
    const { disabled, setFailed, valueFieldBase, formProps } = useConfigSettingsForm({
        form, dirty, invalid: hasInvalid, notify, t, saveKey: 'fastModelSave', saveFailedKey: 'fastModelSaveFailed',
        buildOps() {
            const ops = [], legacy = readSlot(legacyFast);
            for (const [category] of CATEGORIES) {
                const cur = currentOf(category), prev = storedOf(category), p = cur.provider.trim(), m = cur.model.trim();
                if (p !== prev.provider || m !== prev.model) {
                    ops.push({ op: 'set', path: ['models', category, 'provider'], value: p }, { op: 'set', path: ['models', category, 'model'], value: m });
                    if (category === 'fast' && (legacy.provider || legacy.model))
                        ops.push({ op: 'set', path: ['fastModel', 'provider'], value: '' }, { op: 'set', path: ['fastModel', 'model'], value: '' });
                }
            }
            return ops;
        },
        onSaved: () => setDrafts({}), onDiscard: () => setDrafts({}),
    });
    const updateSlot = (category, next) => { setDrafts(prev => ({ ...prev, [category]: next })); setFailed(false); };
    return _jsxs("section", { className: css.section, "aria-label": t('fastModelTitle'), children: [_jsx("h3", { className: css.title, children: t('fastModelTitle') }), _jsx("p", { className: css.description, children: t('fastModelHint') }), _jsx(SettingsForm, { ...formProps, children: _jsx("div", { className: css.routingList, children: CATEGORIES.map(([category, titleKey, descKey]) => {
                        const slot = currentOf(category), p = slot.provider.trim(), m = slot.model.trim(), invalid = isSlotInvalid(slot), encoded = encodeRoute(p, m);
                        const options = category === 'vision' ? [...catalog].sort((a, b) => Number(b.supportsImage) - Number(a.supportsImage)) : catalog;
                        const hasCustom = Boolean(encoded && !options.some(item => item.provider === p && item.model === m));
                        return _jsxs("div", { className: css.routingCard, children: [_jsxs("div", { className: css.routingHead, children: [_jsx("label", { className: css.routingTitle, htmlFor: `student-model-select-${category}`, children: t(titleKey) }), (p || m) && _jsx(Button, { size: "sm", variant: "ghost", disabled: disabled, onClick: () => updateSlot(category, { provider: '', model: '' }), children: t('reset') })] }), _jsx("p", { className: css.routingDesc, children: t(descKey) }), _jsx("div", { className: css.routingPickerRow, children: _jsxs("select", { id: `student-model-select-${category}`, className: css.routingSelect, "aria-label": t(titleKey), value: encoded, disabled: disabled, onChange: e => updateSlot(category, decodeRoute(e.target.value)), children: [_jsx("option", { value: "", children: t('modelFollowMain') }), hasCustom && _jsxs("option", { value: encoded, children: [p, " / ", m] }), options.map(item => {
                                                const optValue = encodeRoute(item.provider, item.model);
                                                const label = `${item.providerName === item.provider ? item.provider : `${item.providerName} (${item.provider})`} / ${item.modelName === item.model ? item.model : `${item.modelName} (${item.model})`}${item.supportsImage ? ` · ${t('modelSupportsImage')}` : ''}`;
                                                return _jsx("option", { value: optValue, children: label }, optValue);
                                            })] }) }), invalid && _jsx("p", { className: css.error, role: "alert", children: t('fastModelPairRequired') }), _jsxs("details", { className: css.routingManual, open: invalid || (!catalog.length && (!!p || !!m)), children: [_jsx("summary", { children: t('modelManualToggle') }), _jsx("div", { className: css.routingManualFields, children: SLOT_FIELDS.map(field => {
                                                const trimmed = slot[field.key].trim();
                                                return _jsx(SettingsValueField, { ...valueFieldBase, id: `student-model-${category}-${field.idSuffix}`, label: t(field.label), hint: t(field.hint), text: slot[field.key], overridden: !!trimmed, invalid: invalid && !trimmed, invalidLabel: t('fastModelPairRequired'), onEdit: value => updateSlot(category, { ...slot, [field.key]: value }), onReset: () => updateSlot(category, { ...slot, [field.key]: '' }) }, field.key);
                                            }) })] })] }, category);
                    }) }) })] });
}
//# sourceMappingURL=fast-model-settings.js.map