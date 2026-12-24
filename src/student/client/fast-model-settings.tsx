/** Per-operation model routing settings within the Study built-in plugin configuration page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { Button, SettingsForm, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useState } from 'react'
import type { AvailableStudyModel, StudyModelCategory } from '../fast-model/config.ts'
import type { NS } from './openmaic-settings-copy.ts'
import { readRecord, readString, useConfigSettingsForm, type ConfigMutationOp } from './use-config-settings.ts'
import css from './openmaic-settings.module.css'

type SlotDraft = { provider: string; model: string }
const CATEGORIES = [
  ['vision', 'modelCatVision', 'modelCatVisionDesc'],
  ['exam', 'modelCatExam', 'modelCatExamDesc'],
  ['knowledge', 'modelCatKnowledge', 'modelCatKnowledgeDesc'],
  ['fast', 'modelCatFast', 'modelCatFastDesc'],
] as const
const SLOT_FIELDS = [
  { key: 'provider', idSuffix: 'provider', label: 'fastModelProvider', hint: 'fastModelProviderHint' },
  { key: 'model', idSuffix: 'name', label: 'fastModelName', hint: 'fastModelNameHint' },
] as const

const readSlot = (source: unknown): SlotDraft => ({ provider: readString(source, 'provider').trim(), model: readString(source, 'model').trim() })
const encodeRoute = (provider: string, model: string): string => provider && model ? JSON.stringify([provider, model]) : ''
const isSlotInvalid = (slot: SlotDraft): boolean => (slot.provider.trim().length > 0) !== (slot.model.trim().length > 0)
function decodeRoute(encoded: string): SlotDraft {
  try {
    const parsed = encoded ? JSON.parse(encoded) : null
    if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') return { provider: parsed[0], model: parsed[1] }
  } catch { /* ignore invalid option value */ }
  return { provider: '', model: '' }
}

/** Configure explicit DSH provider/model assignments per Study operation category; blank follows the session main model. */
export function FastModelSettings({ form, listModels, t, notify }: PropsLocale<typeof NS> & {
  form: ConfigPageForm | undefined; listModels?: ((signal: AbortSignal) => Promise<AvailableStudyModel[]>) | undefined; notify: (saved: boolean) => void
}) {
  const modelsRoot = form?.state.value?.models, legacyFast = form?.state.value?.fastModel
  const storedOf = (category: StudyModelCategory): SlotDraft => {
    const direct = readSlot(readRecord(modelsRoot, category))
    return category === 'fast' && !direct.provider && !direct.model ? readSlot(legacyFast) : direct
  }
  const [drafts, setDrafts] = useState<Partial<Record<StudyModelCategory, SlotDraft>>>({})
  const [catalog, setCatalog] = useState<AvailableStudyModel[]>([])
  useEffect(() => {
    if (!listModels) return
    const ctl = new AbortController()
    void listModels(ctl.signal).then(items => { if (!ctl.signal.aborted) setCatalog(items) }).catch(() => {})
    return () => ctl.abort()
  }, [listModels])

  const currentOf = (cat: StudyModelCategory): SlotDraft => drafts[cat] ?? storedOf(cat)
  const hasInvalid = CATEGORIES.some(([cat]) => isSlotInvalid(currentOf(cat)))
  const dirty = CATEGORIES.some(([cat]) => { const cur = currentOf(cat), prev = storedOf(cat); return cur.provider.trim() !== prev.provider || cur.model.trim() !== prev.model })
  const { disabled, setFailed, valueFieldBase, formProps } = useConfigSettingsForm({
    form, dirty, invalid: hasInvalid, notify, t, saveKey: 'fastModelSave', saveFailedKey: 'fastModelSaveFailed',
    buildOps() {
      const ops: ConfigMutationOp[] = [], legacy = readSlot(legacyFast)
      for (const [category] of CATEGORIES) {
        const cur = currentOf(category), prev = storedOf(category), p = cur.provider.trim(), m = cur.model.trim()
        if (p !== prev.provider || m !== prev.model) {
          ops.push({ op: 'set', path: ['models', category, 'provider'], value: p }, { op: 'set', path: ['models', category, 'model'], value: m })
          if (category === 'fast' && (legacy.provider || legacy.model)) ops.push({ op: 'set', path: ['fastModel', 'provider'], value: '' }, { op: 'set', path: ['fastModel', 'model'], value: '' })
        }
      }
      return ops
    },
    onSaved: () => setDrafts({}), onDiscard: () => setDrafts({}),
  })
  const updateSlot = (category: StudyModelCategory, next: SlotDraft) => { setDrafts(prev => ({ ...prev, [category]: next })); setFailed(false) }

  return <section className={css.section} aria-label={t('fastModelTitle')}>
    <h3 className={css.title}>{t('fastModelTitle')}</h3>
    <p className={css.description}>{t('fastModelHint')}</p>
    <SettingsForm {...formProps}>
      <div className={css.routingList}>
        {CATEGORIES.map(([category, titleKey, descKey]) => {
          const slot = currentOf(category), p = slot.provider.trim(), m = slot.model.trim(), invalid = isSlotInvalid(slot), encoded = encodeRoute(p, m)
          const options = category === 'vision' ? [...catalog].sort((a, b) => Number(b.supportsImage) - Number(a.supportsImage)) : catalog
          const hasCustom = Boolean(encoded && !options.some(item => item.provider === p && item.model === m))
          return <div className={css.routingCard} key={category}>
            <div className={css.routingHead}>
              <label className={css.routingTitle} htmlFor={`student-model-select-${category}`}>{t(titleKey)}</label>
              {(p || m) && <Button size="sm" variant="ghost" disabled={disabled} onClick={() => updateSlot(category, { provider: '', model: '' })}>{t('reset')}</Button>}
            </div>
            <p className={css.routingDesc}>{t(descKey)}</p>
            <div className={css.routingPickerRow}>
              <select id={`student-model-select-${category}`} className={css.routingSelect} aria-label={t(titleKey)} value={encoded} disabled={disabled} onChange={e => updateSlot(category, decodeRoute(e.target.value))}>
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
                {SLOT_FIELDS.map(field => {
                  const trimmed = slot[field.key].trim()
                  return <SettingsValueField key={field.key} {...valueFieldBase} id={`student-model-${category}-${field.idSuffix}`} label={t(field.label)} hint={t(field.hint)} text={slot[field.key]} overridden={!!trimmed} invalid={invalid && !trimmed} invalidLabel={t('fastModelPairRequired')} onEdit={value => updateSlot(category, { ...slot, [field.key]: value })} onReset={() => updateSlot(category, { ...slot, [field.key]: '' })} />
                })}
              </div>
            </details>
          </div>
        })}
      </div>
    </SettingsForm>
  </section>
}
