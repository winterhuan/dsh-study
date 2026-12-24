/** Companion voice (TTS) settings within the Study built-in plugin configuration page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { SegmentedControl, SettingsForm, SettingsSecretField, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useState } from 'react'
import type { ResolvedTtsConfig } from '../tts/config.ts'
import type { NS } from './openmaic-settings-copy.ts'
import { isValidHttpUrl, readString, useConfigSettingsForm, type ConfigMutationOp } from './use-config-settings.ts'
import css from './openmaic-settings.module.css'

const TTS_MODES = [['auto', 'ttsModeAuto'], ['browser', 'ttsModeBrowser'], ['local', 'ttsModeLocal'], ['external', 'ttsModeExternal']] as const
function readMode(source: unknown): ResolvedTtsConfig['mode'] {
  const value = readString(source, 'mode', 'auto')
  return value === 'browser' || value === 'local' || value === 'external' ? value : 'auto'
}

/** Configure local/browser/external companion TTS preferences without exposing secrets. */
export function TtsSettings({ form, t, notify }: PropsLocale<typeof NS> & { form: ConfigPageForm | undefined; notify: (saved: boolean) => void }) {
  const tts = form?.state.value?.tts
  const storedMode = readMode(tts), storedUrl = readString(tts, 'baseUrl'), storedModel = readString(tts, 'model', 'tts-1'), storedVoice = readString(tts, 'voice')
  const [draft, setDraft] = useState<{ mode?: ResolvedTtsConfig['mode']; baseUrl?: string; model?: string; voice?: string }>({})
  const [apiKey, setApiKey] = useState(''), [savedKey, setSavedKey] = useState(false)
  const keyConfigured = readString(tts, 'apiKey').trim().length > 0 || savedKey
  const mode = draft.mode ?? storedMode, baseUrl = draft.baseUrl ?? storedUrl, model = draft.model ?? storedModel, voice = draft.voice ?? storedVoice
  const urlInvalid = mode === 'external' && !isValidHttpUrl(baseUrl)
  const dirty = mode !== storedMode || baseUrl.trim() !== storedUrl || model.trim() !== storedModel || voice.trim() !== storedVoice || !!apiKey.trim()
  const reset = () => { setDraft({}); setApiKey('') }
  const { disabled, setFailed, valueFieldBase, formProps } = useConfigSettingsForm({
    form, dirty, invalid: urlInvalid, notify, t, saveKey: 'ttsSave', saveFailedKey: 'ttsSaveFailed',
    buildOps() {
      const ops: ConfigMutationOp[] = []
      if (mode !== storedMode) ops.push({ op: 'set', path: ['tts', 'mode'], value: mode })
      if (baseUrl.trim() !== storedUrl) ops.push({ op: 'set', path: ['tts', 'baseUrl'], value: baseUrl.trim() })
      if (model.trim() !== storedModel) ops.push({ op: 'set', path: ['tts', 'model'], value: model.trim() || 'tts-1' })
      if (voice.trim() !== storedVoice) ops.push({ op: 'set', path: ['tts', 'voice'], value: voice.trim() })
      if (apiKey.trim()) ops.push({ op: 'set', path: ['tts', 'apiKey'], value: apiKey.trim() })
      return ops
    },
    onSaved: () => { const hadKey = !!apiKey.trim(); reset(); if (hadKey) setSavedKey(true) }, onDiscard: reset,
  })
  const patch = (next: typeof draft) => { setDraft(prev => ({ ...prev, ...next })); setFailed(false) }

  return <section className={css.section} aria-label={t('ttsTitle')}>
    <h3 className={css.title}>{t('ttsTitle')}</h3>
    <SettingsForm {...formProps}>
      <div>
        <SegmentedControl id="student-tts-mode" label={t('ttsMode')} value={mode} onChange={next => { if (!disabled) patch({ mode: next }) }} options={TTS_MODES.map(([value, label]) => ({ value, label: t(label) }))} />
        <p className={css.description}>{t('ttsModeHint')}</p>
      </div>
      <SettingsValueField {...valueFieldBase} id="student-tts-voice" label={t('ttsVoice')} hint={t('ttsVoiceHint')} text={voice} overridden={!!voice} invalid={false} invalidLabel="" onEdit={value => patch({ voice: value })} onReset={() => patch({ voice: '' })} />
      {mode === 'external' && <>
        <SettingsValueField {...valueFieldBase} id="student-tts-base-url" label={t('ttsBaseUrl')} hint={t('ttsBaseUrlHint')} text={baseUrl} overridden={!!baseUrl} invalid={urlInvalid} invalidLabel={t('jevUrlInvalid')} onEdit={value => patch({ baseUrl: value })} onReset={() => patch({ baseUrl: '' })} />
        <SettingsValueField {...valueFieldBase} id="student-tts-model" label={t('ttsModel')} hint={t('ttsModelHint')} text={model} overridden={model !== 'tts-1'} invalid={false} invalidLabel="" onEdit={value => patch({ model: value })} onReset={() => patch({ model: 'tts-1' })} />
        <SettingsSecretField id="student-tts-api-key" label={t('ttsApiKey')} hint={t('ttsApiKeyHint')} text={apiKey} configured={keyConfigured} stateLabel={t(keyConfigured ? 'configured' : 'writeOnly')} disabled={disabled} onEdit={value => { setApiKey(value); setFailed(false) }} />
      </>}
    </SettingsForm>
  </section>
}
