/** Companion voice (TTS) settings within the Study built-in plugin configuration page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { SegmentedControl, SettingsForm, SettingsSecretField, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useRef, useState } from 'react'
import type { ResolvedTtsConfig } from '../tts/config.ts'
import type { NS } from './openmaic-settings-copy.ts'
import css from './openmaic-settings.module.css'

function readString(source: unknown, key: string, fallback: string): string {
  if (typeof source !== 'object' || source === null) return fallback
  const entry = Object.entries(source).find(([name]) => name === key)
  return typeof entry?.[1] === 'string' ? entry[1] : fallback
}

function readMode(source: unknown): ResolvedTtsConfig['mode'] {
  const value = readString(source, 'mode', 'auto')
  return value === 'browser' || value === 'local' || value === 'external' ? value : 'auto'
}

/** Configure local/browser/external companion TTS preferences without exposing secrets.
 * @param props - Host-owned settings form, localized copy and save notification.
 * @returns The companion TTS settings section.
 */
export function TtsSettings({ form, t, notify }: PropsLocale<typeof NS> & { form: ConfigPageForm | undefined; notify: (saved: boolean) => void }) {
  const tts = form?.state.value?.tts
  const storedMode = readMode(tts)
  const storedUrl = readString(tts, 'baseUrl', '')
  const storedModel = readString(tts, 'model', 'tts-1')
  const storedVoice = readString(tts, 'voice', '')
  const storedKeyPresent = readString(tts, 'apiKey', '').trim().length > 0

  const [modeDraft, setModeDraft] = useState<ResolvedTtsConfig['mode'] | undefined>(undefined)
  const [urlDraft, setUrlDraft] = useState<string | undefined>(undefined)
  const [modelDraft, setModelDraft] = useState<string | undefined>(undefined)
  const [voiceDraft, setVoiceDraft] = useState<string | undefined>(undefined)
  const [apiKey, setApiKey] = useState('')
  const [savedKey, setSavedKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const inFlight = useRef(false)
  const keyConfigured = storedKeyPresent || savedKey

  const mode = modeDraft ?? storedMode
  const baseUrl = urlDraft ?? storedUrl
  const model = modelDraft ?? storedModel
  const voice = voiceDraft ?? storedVoice

  const urlInvalid = mode === 'external' && !/^https?:\/\/[^/?#@\s]+(?:\/[^?#\s]*)?$/u.test(baseUrl.trim())
  const available = form?.state.status === 'ready'
  const writable = available && form.state.writable
  const dirty = mode !== storedMode || baseUrl.trim() !== storedUrl || model.trim() !== storedModel || voice.trim() !== storedVoice || !!apiKey.trim()

  async function commit() {
    if (!form || !writable || !dirty || urlInvalid || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setFailed(false)
    let saved = false
    try {
      const ops: Parameters<ConfigPageForm['mutate']>[0][number][] = []
      if (mode !== storedMode) ops.push({ op: 'set', path: ['tts', 'mode'], value: mode })
      if (baseUrl.trim() !== storedUrl) ops.push({ op: 'set', path: ['tts', 'baseUrl'], value: baseUrl.trim() })
      if (model.trim() !== storedModel) ops.push({ op: 'set', path: ['tts', 'model'], value: model.trim() || 'tts-1' })
      if (voice.trim() !== storedVoice) ops.push({ op: 'set', path: ['tts', 'voice'], value: voice.trim() })
      const hadKey = !!apiKey.trim()
      if (hadKey) ops.push({ op: 'set', path: ['tts', 'apiKey'], value: apiKey.trim() })
      saved = await form.mutate(ops, form.state.revision)
      if (saved) { setModeDraft(undefined); setUrlDraft(undefined); setModelDraft(undefined); setVoiceDraft(undefined); setApiKey(''); if (hadKey) setSavedKey(true) }
    } catch { saved = false }
    finally { inFlight.current = false; setSaving(false); setFailed(!saved); notify(saved) }
  }

  return <section className={css.section} aria-label={t('ttsTitle')}>
    <h3 className={css.title}>{t('ttsTitle')}</h3>
    <SettingsForm
      labels={{ unavailable: t('loadFailed'), readOnly: t('readOnly'), saveFailed: t('ttsSaveFailed'), save: t('ttsSave'), saving: t('saving') }}
      state={{ available, writable, dirty, invalid: urlInvalid || !writable, saving, failed }}
      onSave={() => void commit()}
      onDiscard={() => { setModeDraft(undefined); setUrlDraft(undefined); setModelDraft(undefined); setVoiceDraft(undefined); setApiKey(''); setFailed(false) }}
    >
      <div>
        <SegmentedControl
          id="student-tts-mode"
          label={t('ttsMode')}
          value={mode}
          onChange={next => { if (!writable || saving) return; setModeDraft(next); setFailed(false) }}
          options={[
            { value: 'auto', label: t('ttsModeAuto') },
            { value: 'browser', label: t('ttsModeBrowser') },
            { value: 'local', label: t('ttsModeLocal') },
            { value: 'external', label: t('ttsModeExternal') },
          ]}
        />
        <p className={css.description}>{t('ttsModeHint')}</p>
      </div>
      <SettingsValueField id="student-tts-voice" label={t('ttsVoice')} hint={t('ttsVoiceHint')}
        text={voice} overridden={!!voice} invalid={false} overriddenLabel={t('configured')} resetLabel={t('reset')} invalidLabel=""
        disabled={!writable || saving} onEdit={value => { setVoiceDraft(value); setFailed(false) }} onReset={() => setVoiceDraft('')} />
      {mode === 'external' && <>
        <SettingsValueField id="student-tts-base-url" label={t('ttsBaseUrl')} hint={t('ttsBaseUrlHint')}
          text={baseUrl} overridden={!!baseUrl} invalid={urlInvalid} overriddenLabel={t('configured')} resetLabel={t('reset')} invalidLabel={t('jevUrlInvalid')}
          disabled={!writable || saving} onEdit={value => { setUrlDraft(value); setFailed(false) }} onReset={() => setUrlDraft('')} />
        <SettingsValueField id="student-tts-model" label={t('ttsModel')} hint={t('ttsModelHint')}
          text={model} overridden={model !== 'tts-1'} invalid={false} overriddenLabel={t('configured')} resetLabel={t('reset')} invalidLabel=""
          disabled={!writable || saving} onEdit={value => { setModelDraft(value); setFailed(false) }} onReset={() => setModelDraft('tts-1')} />
        <SettingsSecretField id="student-tts-api-key" label={t('ttsApiKey')} hint={t('ttsApiKeyHint')}
          text={apiKey} configured={keyConfigured} stateLabel={t(keyConfigured ? 'configured' : 'writeOnly')} disabled={!writable || saving}
          onEdit={value => { setApiKey(value); setFailed(false) }} />
      </>}
    </SettingsForm>
  </section>
}
