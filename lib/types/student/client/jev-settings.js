import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { SettingsForm, SettingsSecretField, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useState } from 'react';
import { isValidHttpUrl, readString, useConfigSettingsForm } from "./use-config-settings.js";
import css from './openmaic-settings.module.css';
/** Render Jev's endpoint and write-only API key with atomic field edits. */
export function JevSettings({ form, t, notify }) {
    const textbooks = form?.state.value?.textbooks;
    const storedUrl = readString(textbooks, 'jevBaseUrl', 'https://api.typesafe.ai');
    const [urlDraft, setUrlDraft] = useState(undefined), [key, setKey] = useState(''), [savedKey, setSavedKey] = useState(false);
    const keyConfigured = readString(textbooks, 'jevApiKey').trim().length > 0 || savedKey;
    const url = urlDraft ?? storedUrl, invalid = !isValidHttpUrl(url), urlChanged = url.trim() !== storedUrl;
    const { disabled, setFailed, valueFieldBase, formProps } = useConfigSettingsForm({
        form, dirty: urlChanged || !!key.trim(), invalid, notify, t, saveKey: 'jevSave', saveFailedKey: 'jevSaveFailed',
        buildOps() {
            const ops = [];
            if (urlChanged)
                ops.push({ op: 'set', path: ['textbooks', 'jevBaseUrl'], value: url.trim() });
            if (key.trim())
                ops.push({ op: 'set', path: ['textbooks', 'jevApiKey'], value: key.trim() });
            return ops;
        },
        onSaved: () => { const hadKey = !!key.trim(); setUrlDraft(undefined); setKey(''); if (hadKey)
            setSavedKey(true); },
        onDiscard: () => { setUrlDraft(undefined); setKey(''); },
    });
    return _jsxs("section", { className: css.section, "aria-label": t('jevTitle'), children: [_jsx("h3", { className: css.title, children: t('jevTitle') }), _jsxs(SettingsForm, { ...formProps, children: [_jsx(SettingsValueField, { ...valueFieldBase, id: "student-jev-base-url", label: t('jevBaseUrl'), hint: t('jevBaseUrlHint'), text: url, overridden: false, invalid: invalid, invalidLabel: t('jevUrlInvalid'), onEdit: value => { setUrlDraft(value); setFailed(false); }, onReset: () => setUrlDraft('https://api.typesafe.ai') }), _jsx(SettingsSecretField, { id: "student-jev-api-key", label: t('jevApiKey'), hint: t('jevApiKeyHint'), text: key, configured: keyConfigured, stateLabel: t(keyConfigured ? 'configured' : 'writeOnly'), disabled: disabled, onEdit: value => { setKey(value); setFailed(false); } })] })] });
}
//# sourceMappingURL=jev-settings.js.map