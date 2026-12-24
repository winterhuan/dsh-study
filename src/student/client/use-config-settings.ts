/** Shared helpers and form submission hook for Study plugin configuration sections. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useRef, useState } from 'react'
import type { NS } from './openmaic-settings-copy.ts'

/** Mutation operation accepted by DSH's plugin ConfigPageForm. */
export type ConfigMutationOp = Parameters<ConfigPageForm['mutate']>[0][number]

/** Safely read a nested object property from untrusted configuration state. */
export function readRecord(source: unknown, key: string): Record<string, unknown> | undefined {
  if (typeof source !== 'object' || source === null) return undefined
  const entry = Object.entries(source).find(([name]) => name === key)
  return typeof entry?.[1] === 'object' && entry[1] !== null ? entry[1] as Record<string, unknown> : undefined
}

/** Safely read a string property from untrusted configuration state. */
export function readString(source: unknown, key: string, fallback = ''): string {
  if (typeof source !== 'object' || source === null) return fallback
  const entry = Object.entries(source).find(([name]) => name === key)
  return typeof entry?.[1] === 'string' ? entry[1] : fallback
}

/** Validate an HTTP(S) base URL without query, fragment, or embedded credentials. */
export function isValidHttpUrl(value: string): boolean { return /^https?:\/\/[^/?#@\s]+(?:\/[^?#\s]*)?$/u.test(value.trim()) }

/** Guard an async settings commit against concurrent submits and report outcome toasts. */
export function useSettingsSubmit(notify: (saved: boolean) => void) {
  const [saving, setSaving] = useState(false), [failed, setFailed] = useState(false), inFlight = useRef(false)
  async function run(work: () => Promise<boolean>): Promise<void> {
    if (inFlight.current) return
    inFlight.current = true; setSaving(true); setFailed(false)
    let saved = false
    try { saved = await work() } catch { saved = false }
    finally { inFlight.current = false; setSaving(false); setFailed(!saved); notify(saved) }
  }
  return { saving, failed, setFailed, run }
}

/** Unify readiness, dirty/invalid gating, CAS mutation, and localized labels for ConfigPageForm sections. */
export function useConfigSettingsForm(options: {
  form: ConfigPageForm | undefined; dirty: boolean; invalid: boolean; notify: (saved: boolean) => void
  t: PropsLocale<typeof NS>['t']; saveKey: 'jevSave' | 'ttsSave' | 'fastModelSave'; saveFailedKey: 'jevSaveFailed' | 'ttsSaveFailed' | 'fastModelSaveFailed'
  buildOps: () => ConfigMutationOp[]; onSaved: () => void; onDiscard: () => void
}) {
  const { form, dirty, invalid, notify, t, saveKey, saveFailedKey, buildOps, onSaved, onDiscard } = options
  const { saving, failed, setFailed, run } = useSettingsSubmit(notify)
  const available = form?.state.status === 'ready', writable = available && form.state.writable, disabled = !writable || saving
  return {
    available, writable, saving, failed, setFailed, disabled,
    valueFieldBase: { overriddenLabel: t('configured'), resetLabel: t('reset'), disabled },
    formProps: {
      labels: { unavailable: t('loadFailed'), readOnly: t('readOnly'), saveFailed: t(saveFailedKey), save: t(saveKey), saving: t('saving') },
      state: { available, writable, dirty, invalid: invalid || !writable, saving, failed },
      onSave: () => { if (form && writable && dirty && !invalid) void run(async () => { const saved = await form.mutate(buildOps(), form.state.revision); if (saved) onSaved(); return saved }) },
      onDiscard: () => { onDiscard(); setFailed(false) },
    },
  }
}
