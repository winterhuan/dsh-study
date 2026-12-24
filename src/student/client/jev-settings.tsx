/** Jev review connection settings within the Study plugin page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { SettingsForm, SettingsSecretField, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useState } from 'react'
import type { NS } from './openmaic-settings-copy.ts'
import { isValidHttpUrl, readString, useConfigSettingsForm, type ConfigMutationOp } from './use-config-settings.ts'
import css from './openmaic-settings.module.css'

/** Render Jev's endpoint and write-only API key with atomic field edits. */
export function JevSettings({ form, t, notify }: PropsLocale<typeof NS> & { form: ConfigPageForm | undefined; notify: (saved: boolean) => void }) {
  const textbooks = form?.state.value?.textbooks
  const storedUrl = readString(textbooks, 'jevBaseUrl', 'https://api.typesafe.ai')
  const [urlDraft, setUrlDraft] = useState<string | undefined>(undefined), [key, setKey] = useState(''), [savedKey, setSavedKey] = useState(false)
  const keyConfigured = readString(textbooks, 'jevApiKey').trim().length > 0 || savedKey
  const url = urlDraft ?? storedUrl, invalid = !isValidHttpUrl(url), urlChanged = url.trim() !== storedUrl
  const { disabled, setFailed, valueFieldBase, formProps } = useConfigSettingsForm({
    form, dirty: urlChanged || !!key.trim(), invalid, notify, t, saveKey: 'jevSave', saveFailedKey: 'jevSaveFailed',
    buildOps() {
      const ops: ConfigMutationOp[] = []
      if (urlChanged) ops.push({ op: 'set', path: ['textbooks', 'jevBaseUrl'], value: url.trim() })
      if (key.trim()) ops.push({ op: 'set', path: ['textbooks', 'jevApiKey'], value: key.trim() })
      return ops
    },
    onSaved: () => { const hadKey = !!key.trim(); setUrlDraft(undefined); setKey(''); if (hadKey) setSavedKey(true) },
    onDiscard: () => { setUrlDraft(undefined); setKey('') },
  })
  return <section className={css.section} aria-label={t('jevTitle')}>
    <h3 className={css.title}>{t('jevTitle')}</h3>
    <SettingsForm {...formProps}>
      <SettingsValueField {...valueFieldBase} id="student-jev-base-url" label={t('jevBaseUrl')} hint={t('jevBaseUrlHint')} text={url} overridden={false} invalid={invalid} invalidLabel={t('jevUrlInvalid')} onEdit={value => { setUrlDraft(value); setFailed(false) }} onReset={() => setUrlDraft('https://api.typesafe.ai')} />
      <SettingsSecretField id="student-jev-api-key" label={t('jevApiKey')} hint={t('jevApiKeyHint')} text={key} configured={keyConfigured} stateLabel={t(keyConfigured ? 'configured' : 'writeOnly')} disabled={disabled} onEdit={value => { setKey(value); setFailed(false) }} />
    </SettingsForm>
  </section>
}
