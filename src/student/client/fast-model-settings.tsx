/** Per-operation model routing settings within the Study built-in plugin configuration page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { Button, SettingsForm, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useRef, useState } from 'react'
import type { AvailableStudyModel, StudyModelCategory } from '../fast-model/config.ts'
import type { NS } from './openmaic-settings-copy.ts'
import css from './openmaic-settings.module.css'

const CATEGORIES: readonly StudyModelCategory[] = ['vision', 'exam', 'knowledge', 'fast']

type SlotDraft = { provider: string; model: string }

const CATEGORY_COPY: Record<StudyModelCategory, { title: 'modelCatVision' | 'modelCatExam' | 'modelCatKnowledge' | 'modelCatFast'; desc: 'modelCatVisionDesc' | 'modelCatExamDesc' | 'modelCatKnowledgeDesc' | 'modelCatFastDesc' }> = {
  vision: { title: 'modelCatVision', desc: 'modelCatVisionDesc' },
  exam: { title: 'modelCatExam', desc: 'modelCatExamDesc' },
  knowledge: { title: 'modelCatKnowledge', desc: 'modelCatKnowledgeDesc' },
  fast: { title: 'modelCatFast', desc: 'modelCatFastDesc' },
}

function readRecord(source: unknown, key: string): Record<string, unknown> | undefined {
  if (typeof source !== 'object' || source === null) return undefined
  const entry = Object.entries(source).find(([name]) => name === key)
  return typeof entry?.[1] === 'object' && entry[1] !== null ? entry[1] as Record<string, unknown> : undefined
}

function readString(source: unknown, key: string): string {
  if (typeof source !== 'object' || source === null) return ''
  const entry = Object.entries(source).find(([name]) => name === key)
  return typeof entry?.[1] === 'string' ? entry[1].trim() : ''
}

function encodeRoute(provider: string, model: string): string {
  return provider && model ? JSON.stringify([provider, model]) : ''
}

function decodeRoute(encoded: string): SlotDraft {
  if (!encoded) return { provider: '', model: '' }
  try {
    const parsed = JSON.parse(encoded)
    if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
      return { provider: parsed[0], model: parsed[1] }
    }
  } catch { /* ignore invalid option value */ }
  return { provider: '', model: '' }
}

/** Configure explicit DSH provider/model assignments per Study operation category; blank follows the session main model.
 * @param props - Host-owned settings form, optional live model lister, localized copy and save notification.
 * @returns The per-operation model routing settings section.
 */
export function FastModelSettings({
  form,
  listModels,
  t,
  notify,
}: PropsLocale<typeof NS> & {
  form: ConfigPageForm | undefined
  listModels?: ((signal: AbortSignal) => Promise<AvailableStudyModel[]>) | undefined
  notify: (saved: boolean) => void
}) {
  const modelsRoot = form?.state.value?.models
  const legacyFast = form?.state.value?.fastModel

  const stored: Record<StudyModelCategory, SlotDraft> = {
    vision: { provider: readString(readRecord(modelsRoot, 'vision'), 'provider'), model: readString(readRecord(modelsRoot, 'vision'), 'model') },
    exam: { provider: readString(readRecord(modelsRoot, 'exam'), 'provider'), model: readString(readRecord(modelsRoot, 'exam'), 'model') },
    knowledge: { provider: readString(readRecord(modelsRoot, 'knowledge'), 'provider'), model: readString(readRecord(modelsRoot, 'knowledge'), 'model') },
    fast: (() => {
      const directProvider = readString(readRecord(modelsRoot, 'fast'), 'provider')
      const directModel = readString(readRecord(modelsRoot, 'fast'), 'model')
      if (directProvider || directModel) return { provider: directProvider, model: directModel }
      return { provider: readString(legacyFast, 'provider'), model: readString(legacyFast, 'model') }
    })(),
  }

  const [drafts, setDrafts] = useState<Partial<Record<StudyModelCategory, SlotDraft>>>({})
  const [catalog, setCatalog] = useState<AvailableStudyModel[]>([])
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    if (!listModels) return
    const controller = new AbortController()
    void listModels(controller.signal).then(items => {
      if (!controller.signal.aborted) setCatalog(items)
    }).catch(() => { /* fallback to manual fields when listing is unavailable */ })
    return () => controller.abort()
  }, [listModels])

  const currentOf = (category: StudyModelCategory): SlotDraft => drafts[category] ?? stored[category]
  const updateSlot = (category: StudyModelCategory, next: SlotDraft) => {
    setDrafts(prev => ({ ...prev, [category]: next }))
    setFailed(false)
  }

  const invalidByCat: Record<StudyModelCategory, boolean> = {
    vision: (currentOf('vision').provider.trim().length > 0) !== (currentOf('vision').model.trim().length > 0),
    exam: (currentOf('exam').provider.trim().length > 0) !== (currentOf('exam').model.trim().length > 0),
    knowledge: (currentOf('knowledge').provider.trim().length > 0) !== (currentOf('knowledge').model.trim().length > 0),
    fast: (currentOf('fast').provider.trim().length > 0) !== (currentOf('fast').model.trim().length > 0),
  }
  const hasInvalid = CATEGORIES.some(cat => invalidByCat[cat])
  const dirty = CATEGORIES.some(cat => {
    const cur = currentOf(cat)
    return cur.provider.trim() !== stored[cat].provider || cur.model.trim() !== stored[cat].model
  })
  const available = form?.state.status === 'ready'
  const writable = available && form.state.writable

  async function commit() {
    if (!form || !writable || !dirty || hasInvalid || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setFailed(false)
    let saved = false
    try {
      const ops: Parameters<ConfigPageForm['mutate']>[0][number][] = []
      for (const category of CATEGORIES) {
        const cur = currentOf(category)
        const nextProvider = cur.provider.trim()
        const nextModel = cur.model.trim()
        if (nextProvider !== stored[category].provider || nextModel !== stored[category].model) {
          ops.push({ op: 'set', path: ['models', category, 'provider'], value: nextProvider })
          ops.push({ op: 'set', path: ['models', category, 'model'], value: nextModel })
          if (category === 'fast' && (readString(legacyFast, 'provider') || readString(legacyFast, 'model'))) {
            ops.push({ op: 'set', path: ['fastModel', 'provider'], value: '' })
            ops.push({ op: 'set', path: ['fastModel', 'model'], value: '' })
          }
        }
      }
      saved = await form.mutate(ops, form.state.revision)
      if (saved) setDrafts({})
    } catch { saved = false }
    finally { inFlight.current = false; setSaving(false); setFailed(!saved); notify(saved) }
  }

  return <section className={css.section} aria-label={t('fastModelTitle')}>
    <h3 className={css.title}>{t('fastModelTitle')}</h3>
    <p className={css.description}>{t('fastModelHint')}</p>
    <SettingsForm
      labels={{ unavailable: t('loadFailed'), readOnly: t('readOnly'), saveFailed: t('fastModelSaveFailed'), save: t('fastModelSave'), saving: t('saving') }}
      state={{ available, writable, dirty, invalid: hasInvalid || !writable, saving, failed }}
      onSave={() => void commit()}
      onDiscard={() => { setDrafts({}); setFailed(false) }}
    >
      <div className={css.routingList}>
        {CATEGORIES.map(category => {
          const slot = currentOf(category)
          const p = slot.provider.trim()
          const m = slot.model.trim()
          const invalid = invalidByCat[category]
          const encoded = encodeRoute(p, m)
          const options = category === 'vision'
            ? [...catalog].sort((a, b) => Number(b.supportsImage) - Number(a.supportsImage))
            : catalog
          const hasCustom = Boolean(encoded && !options.some(item => item.provider === p && item.model === m))
          const copy = CATEGORY_COPY[category]
          return <div className={css.routingCard} key={category}>
            <div className={css.routingHead}>
              <label className={css.routingTitle} htmlFor={`student-model-select-${category}`}>{t(copy.title)}</label>
              {(p || m) && <Button size="sm" variant="ghost" disabled={!writable || saving} onClick={() => updateSlot(category, { provider: '', model: '' })}>{t('reset')}</Button>}
            </div>
            <p className={css.routingDesc}>{t(copy.desc)}</p>
            <div className={css.routingPickerRow}>
              <select
                id={`student-model-select-${category}`}
                className={css.routingSelect}
                aria-label={t(copy.title)}
                value={encoded}
                disabled={!writable || saving}
                onChange={event => updateSlot(category, decodeRoute(event.target.value))}
              >
                <option value="">{t('modelFollowMain')}</option>
                {hasCustom && <option value={encoded}>{p} / {m}</option>}
                {options.map(item => {
                  const optValue = encodeRoute(item.provider, item.model)
                  const label = `${item.providerName === item.provider ? item.provider : `${item.providerName} (${item.provider})`} / ${item.modelName === item.model ? item.model : `${item.modelName} (${item.model})`}${item.supportsImage ? ` · ${t('modelSupportsImage')}` : ''}`
                  return <option key={optValue} value={optValue}>{label}</option>
                })}
              </select>
            </div>
            {invalid && <p className={css.error} role="alert">{t('fastModelPairRequired')}</p>}
            <details className={css.routingManual} open={invalid || (!catalog.length && (!!p || !!m))}>
              <summary>{t('modelManualToggle')}</summary>
              <div className={css.routingManualFields}>
                <SettingsValueField
                  id={`student-model-${category}-provider`}
                  label={t('fastModelProvider')}
                  hint={t('fastModelProviderHint')}
                  text={slot.provider}
                  overridden={!!p}
                  invalid={invalid && !p}
                  overriddenLabel={t('configured')}
                  resetLabel={t('reset')}
                  invalidLabel={t('fastModelPairRequired')}
                  disabled={!writable || saving}
                  onEdit={value => updateSlot(category, { ...slot, provider: value })}
                  onReset={() => updateSlot(category, { ...slot, provider: '' })}
                />
                <SettingsValueField
                  id={`student-model-${category}-name`}
                  label={t('fastModelName')}
                  hint={t('fastModelNameHint')}
                  text={slot.model}
                  overridden={!!m}
                  invalid={invalid && !m}
                  overriddenLabel={t('configured')}
                  resetLabel={t('reset')}
                  invalidLabel={t('fastModelPairRequired')}
                  disabled={!writable || saving}
                  onEdit={value => updateSlot(category, { ...slot, model: value })}
                  onReset={() => updateSlot(category, { ...slot, model: '' })}
                />
              </div>
            </details>
          </div>
        })}
      </div>
    </SettingsForm>
  </section>
}
