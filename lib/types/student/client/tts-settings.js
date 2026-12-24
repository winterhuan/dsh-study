import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { SegmentedControl, SettingsForm, SettingsSecretField, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useState } from 'react';
import { isValidHttpUrl, readString, useConfigSettingsForm } from "./use-config-settings.js";
import css from './openmaic-settings.module.css';
const TTS_MODES = [['auto', 'ttsModeAuto'], ['browser', 'ttsModeBrowser'], ['local', 'ttsModeLocal'], ['external', 'ttsModeExternal']];
function readMode(source) {
    const value = readString(source, 'mode', 'auto');
    return value === 'browser' || value === 'local' || value === 'external' ? value : 'auto';
}
/** Configure local/browser/external companion TTS preferences without exposing secrets. */
export function TtsSettings({ form, t, notify }) {
    const tts = form?.state.value?.tts;
    const storedMode = readMode(tts), storedUrl = readString(tts, 'baseUrl'), storedModel = readString(tts, 'model', 'tts-1'), storedVoice = readString(tts, 'voice');
    const [draft, setDraft] = useState({});
    const [apiKey, setApiKey] = useState(''), [savedKey, setSavedKey] = useState(false);
    const keyConfigured = readString(tts, 'apiKey').trim().length > 0 || savedKey;
    const mode = draft.mode ?? storedMode, baseUrl = draft.baseUrl ?? storedUrl, model = draft.model ?? storedModel, voice = draft.voice ?? storedVoice;
    const urlInvalid = mode === 'external' && !isValidHttpUrl(baseUrl);
    const dirty = mode !== storedMode || baseUrl.trim() !== storedUrl || model.trim() !== storedModel || voice.trim() !== storedVoice || !!apiKey.trim();
    const reset = () => { setDraft({}); setApiKey(''); };
    const { disabled, setFailed, valueFieldBase, formProps } = useConfigSettingsForm({
        form, dirty, invalid: urlInvalid, notify, t, saveKey: 'ttsSave', saveFailedKey: 'ttsSaveFailed',
        buildOps() {
            const ops = [];
            if (mode !== storedMode)
                ops.push({ op: 'set', path: ['tts', 'mode'], value: mode });
            if (baseUrl.trim() !== storedUrl)
                ops.push({ op: 'set', path: ['tts', 'baseUrl'], value: baseUrl.trim() });
            if (model.trim() !== storedModel)
                ops.push({ op: 'set', path: ['tts', 'model'], value: model.trim() || 'tts-1' });
            if (voice.trim() !== storedVoice)
                ops.push({ op: 'set', path: ['tts', 'voice'], value: voice.trim() });
            if (apiKey.trim())
                ops.push({ op: 'set', path: ['tts', 'apiKey'], value: apiKey.trim() });
            return ops;
        },
        onSaved: () => { const hadKey = !!apiKey.trim(); reset(); if (hadKey)
            setSavedKey(true); }, onDiscard: reset,
    });
    const patch = (next) => { setDraft(prev => ({ ...prev, ...next })); setFailed(false); };
    return _jsxs("section", { className: css.section, "aria-label": t('ttsTitle'), children: [_jsx("h3", { className: css.title, children: t('ttsTitle') }), _jsxs(SettingsForm, { ...formProps, children: [_jsxs("div", { children: [_jsx(SegmentedControl, { id: "student-tts-mode", label: t('ttsMode'), value: mode, onChange: next => { if (!disabled)
                                    patch({ mode: next }); }, options: TTS_MODES.map(([value, label]) => ({ value, label: t(label) })) }), _jsx("p", { className: css.description, children: t('ttsModeHint') })] }), _jsx(SettingsValueField, { ...valueFieldBase, id: "student-tts-voice", label: t('ttsVoice'), hint: t('ttsVoiceHint'), text: voice, overridden: !!voice, invalid: false, invalidLabel: "", onEdit: value => patch({ voice: value }), onReset: () => patch({ voice: '' }) }), mode === 'external' && _jsxs(_Fragment, { children: [_jsx(SettingsValueField, { ...valueFieldBase, id: "student-tts-base-url", label: t('ttsBaseUrl'), hint: t('ttsBaseUrlHint'), text: baseUrl, overridden: !!baseUrl, invalid: urlInvalid, invalidLabel: t('jevUrlInvalid'), onEdit: value => patch({ baseUrl: value }), onReset: () => patch({ baseUrl: '' }) }), _jsx(SettingsValueField, { ...valueFieldBase, id: "student-tts-model", label: t('ttsModel'), hint: t('ttsModelHint'), text: model, overridden: model !== 'tts-1', invalid: false, invalidLabel: "", onEdit: value => patch({ model: value }), onReset: () => patch({ model: 'tts-1' }) }), _jsx(SettingsSecretField, { id: "student-tts-api-key", label: t('ttsApiKey'), hint: t('ttsApiKeyHint'), text: apiKey, configured: keyConfigured, stateLabel: t(keyConfigured ? 'configured' : 'writeOnly'), disabled: disabled, onEdit: value => { setApiKey(value); setFailed(false); } })] })] })] });
}
//# sourceMappingURL=tts-settings.js.map