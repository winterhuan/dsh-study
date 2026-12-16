/** Optional fast-model routing settings within the Study built-in plugin configuration page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { SettingsForm, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useRef, useState } from 'react'
import type { NS } from './openmaic-settings-copy.ts'
import css from './openmaic-settings.module.css'

function readString(source: unknown, key: string): string {
  if (typeof source !== 'object' || source === null) return ''
  const entry = Object.entries(source).find(([name]) => name === key)
  return typeof entry?.[1] === 'string' ? entry[1] : ''
}

/** Configure an optional low-latency DSH model for lightweight learning tasks; blank falls back to the main model.
 * @param props - Host-owned settings form, localized copy and save notification.
 * @returns The fast-model routing settings section.
 */
export function FastModelSettings({ form, t, notify }: PropsLocale<typeof NS> & { form: ConfigPageForm | undefined; notify: (saved: boolean) => void }) {
  const fastModel = form?.state.value?.fastModel
  const storedProvider = readString(fastModel, 'provider')
  const storedModel = readString(fastModel, 'model')

  const [providerDraft, setProviderDraft] = useState<string | undefined>(undefined)
  const [modelDraft, setModelDraft] = useState<string | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const inFlight = useRef(false)

  const provider = providerDraft ?? storedProvider
  const model = modelDraft ?? storedModel

  const trimmedProvider = provider.trim()
  const trimmedModel = model.trim()
  const partialInvalid = (trimmedProvider.length > 0) !== (trimmedModel.length > 0)
  const available = form?.state.status === 'ready'
  const writable = available && form.state.writable
  const dirty = trimmedProvider !== storedProvider || trimmedModel !== storedModel

  async function commit() {
    if (!form || !writable || !dirty || partialInvalid || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setFailed(false)
    let saved = false
    try {
      const ops: Parameters<ConfigPageForm['mutate']>[0][number][] = []
      if (trimmedProvider !== storedProvider) ops.push({ op: 'set', path: ['fastModel', 'provider'], value: trimmedProvider })
      if (trimmedModel !== storedModel) ops.push({ op: 'set', path: ['fastModel', 'model'], value: trimmedModel })
      saved = await form.mutate(ops, form.state.revision)
      if (saved) { setProviderDraft(undefined); setModelDraft(undefined) }
    } catch { saved = false }
    finally { inFlight.current = false; setSaving(false); setFailed(!saved); notify(saved) }
  }

  return <section className={css.section} aria-label={t('fastModelTitle')}>
    <h3 className={css.title}>{t('fastModelTitle')}</h3>
    <p className={css.description}>{t('fastModelHint')}</p>
    <SettingsForm
      labels={{ unavailable: t('loadFailed'), readOnly: t('readOnly'), saveFailed: t('fastModelSaveFailed'), save: t('fastModelSave'), saving: t('saving') }}
      state={{ available, writable, dirty, invalid: partialInvalid || !writable, saving, failed }}
      onSave={() => void commit()}
      onDiscard={() => { setProviderDraft(undefined); setModelDraft(undefined); setFailed(false) }}
    >
      <SettingsValueField
        id="student-fast-model-provider"
        label={t('fastModelProvider')}
        hint={t('fastModelProviderHint')}
        text={provider}
        overridden={!!trimmedProvider}
        invalid={partialInvalid && !trimmedProvider}
        overriddenLabel={t('configured')}
        resetLabel={t('reset')}
        invalidLabel={t('fastModelPairRequired')}
        disabled={!writable || saving}
        onEdit={value => { setProviderDraft(value); setFailed(false) }}
        onReset={() => setProviderDraft('')}
      />
      <SettingsValueField
        id="student-fast-model-name"
        label={t('fastModelName')}
        hint={t('fastModelNameHint')}
        text={model}
        overridden={!!trimmedModel}
        invalid={partialInvalid && !trimmedModel}
        overriddenLabel={t('configured')}
        resetLabel={t('reset')}
        invalidLabel={t('fastModelPairRequired')}
        disabled={!writable || saving}
        onEdit={value => { setModelDraft(value); setFailed(false) }}
        onReset={() => setModelDraft('')}
      />
    </SettingsForm>
  </section>
}
