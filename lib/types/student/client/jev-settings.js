import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { SettingsForm, SettingsSecretField, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useRef, useState } from 'react';
import css from './openmaic-settings.module.css';
/** Render Jev's endpoint and write-only API key with atomic field edits.
 * @param props - Host-owned settings form, localized copy and save notification.
 * @returns The Jev connection form.
 */
export function JevSettings({ form, t, notify }) {
    const textbooks = form?.state.value?.textbooks;
    const storedUrl = typeof textbooks === 'object' && textbooks !== null && 'jevBaseUrl' in textbooks && typeof textbooks.jevBaseUrl === 'string' ? textbooks.jevBaseUrl : 'https://api.typesafe.ai';
    const storedKeyPresent = typeof textbooks === 'object' && textbooks !== null && 'jevApiKey' in textbooks && typeof textbooks.jevApiKey === 'string' && textbooks.jevApiKey.trim().length > 0;
    const [urlDraft, setUrlDraft] = useState(undefined);
    const [key, setKey] = useState('');
    const [savedKey, setSavedKey] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const inFlight = useRef(false);
    const keyConfigured = storedKeyPresent || savedKey;
    const url = urlDraft ?? storedUrl;
    const invalid = !/^https?:\/\/[^/?#@\s]+(?:\/[^?#\s]*)?$/u.test(url.trim());
    const available = form?.state.status === 'ready';
    const writable = available && form.state.writable;
    const urlChanged = url.trim() !== storedUrl;
    const dirty = urlChanged || !!key.trim();
    async function commit() {
        if (!form || !writable || !dirty || invalid || inFlight.current)
            return;
        inFlight.current = true;
        setSaving(true);
        setFailed(false);
        let saved = false;
        try {
            const ops = [];
            if (urlChanged)
                ops.push({ op: 'set', path: ['textbooks', 'jevBaseUrl'], value: url.trim() });
            const hadKey = !!key.trim();
            if (hadKey)
                ops.push({ op: 'set', path: ['textbooks', 'jevApiKey'], value: key.trim() });
            saved = await form.mutate(ops, form.state.revision);
            if (saved) {
                setUrlDraft(undefined);
                setKey('');
                if (hadKey)
                    setSavedKey(true);
            }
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
    return _jsxs("section", { className: css.section, "aria-label": t('jevTitle'), children: [_jsx("h3", { className: css.title, children: t('jevTitle') }), _jsxs(SettingsForm, { labels: { unavailable: t('loadFailed'), readOnly: t('readOnly'), saveFailed: t('jevSaveFailed'), save: t('jevSave'), saving: t('saving') }, state: { available, writable, dirty, invalid: invalid || !writable, saving, failed }, onSave: () => void commit(), onDiscard: () => { setUrlDraft(undefined); setKey(''); }, children: [_jsx(SettingsValueField, { id: "student-jev-base-url", label: t('jevBaseUrl'), hint: t('jevBaseUrlHint'), text: url, overridden: false, invalid: invalid, overriddenLabel: t('configured'), resetLabel: t('reset'), invalidLabel: t('jevUrlInvalid'), disabled: !writable || saving, onEdit: value => { setUrlDraft(value); setFailed(false); }, onReset: () => setUrlDraft('https://api.typesafe.ai') }), _jsx(SettingsSecretField, { id: "student-jev-api-key", label: t('jevApiKey'), hint: t('jevApiKeyHint'), text: key, configured: keyConfigured, stateLabel: t(keyConfigured ? 'configured' : 'writeOnly'), disabled: !writable || saving, onEdit: value => { setKey(value); setFailed(false); } })] })] });
}
//# sourceMappingURL=jev-settings.js.map