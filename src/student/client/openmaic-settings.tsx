/** OpenMAIC credentials in Student's built-in plugin configuration entry. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-api-remotes/types'
import type {} from '@deepseek-ai/dsh-credentials/types'
import type {} from '@winterhuan/dsh-study/remote'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { Button, IconLoadingOutlineRegular, SettingsForm, SettingsSecretField, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { lazy, Suspense, useRef, useState } from 'react'
import type { OpenmaicCredentialField, OpenmaicCredentialSettings } from '../openmaic/settings.ts'
import { JevSettings } from './jev-settings.tsx'
import type { VideoDoctorReport } from '../video/schema.ts'
import type { AvailableStudyModel } from '../fast-model/config.ts'
import { NS, en, zh } from './openmaic-settings-copy.ts'
import css from './openmaic-settings.module.css'

const LazyTtsSettings = lazy(() => import('./tts-settings.tsx').then(mod => ({ default: mod.TtsSettings })))
const LazyFastModelSettings = lazy(() => import('./fast-model-settings.tsx').then(mod => ({ default: mod.FastModelSettings })))
const LazyVideoSettings = lazy(() => import('./video-settings.tsx').then(mod => ({ default: mod.VideoSettings })))

const fields = ['accessCode', 'account', 'password'] as const
const emptyDraft = { accessCode: '', account: '', password: '' }
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface ResourceProtocolMap { 'student-openmaic-settings': OpenmaicCredentialSettings }
}
type Actions = {
  save: (field: OpenmaicCredentialField, ref: string, value: string) => Promise<boolean>
  notify: (saved: boolean) => void
  videoDoctor?: ((signal: AbortSignal) => Promise<VideoDoctorReport>) | undefined
  listModels?: ((signal: AbortSignal) => Promise<AvailableStudyModel[]>) | undefined
}
type CardProps = PropsRuntime<'plugins.item'> & PropsLocale<typeof NS> & Actions

/** Render write-only credentials with local drafts that disappear when the page closes.
 * @param props - Plugin page, localized copy, resource reader and credential actions.
 * @returns The authorization form or its loading and retry state.
 */
export function OpenmaicSettingsCard(props: CardProps) {
  const [revision, refresh] = useState(0)
  const state = props.useResource<'student-openmaic-settings'>(props.view === 'summary' ? '' : `dsh-resource://student-openmaic-settings/current?revision=${revision}`)
  if (props.view === 'summary') return props.t('description')
  return <div className={css.section}>
    <JevSettings form={props.form} t={props.t} notify={props.notify} />
    <Suspense fallback={null}>
      <LazyTtsSettings form={props.form} t={props.t} notify={props.notify} />
      <LazyFastModelSettings form={props.form} listModels={props.listModels} t={props.t} notify={props.notify} />
      <LazyVideoSettings doctor={props.videoDoctor} t={props.t} />
    </Suspense>
    <section className={css.section} aria-label={props.t('title')}>
    <h3 className={css.title}>{props.t('title')}</h3>
    {state.status === 'failed' && <div className={css.error} role="alert">{props.t('loadFailed')} <Button size="sm" onClick={() => refresh(value => value + 1)}>{props.t('retry')}</Button></div>}
    {!state.value && state.status !== 'failed' && <div className={css.loading} role="status" aria-label={props.t('loading')}><IconLoadingOutlineRegular size={24} /></div>}
    {state.value && <CredentialForm key={JSON.stringify(fields.map(field => state.value![field].ref))} {...props} settings={state.value} unavailable={state.status !== 'live'} />}
    </section>
  </div>
}

function CredentialForm({ settings, unavailable, save, notify, t }: Actions & Pick<CardProps, 't'> & { settings: OpenmaicCredentialSettings; unavailable: boolean }) {
  const [draft, setDraft] = useState(emptyDraft)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const inFlight = useRef(false)
  async function commit() {
    if (inFlight.current || unavailable) return
    inFlight.current = true
    setSaving(true)
    setFailed(false)
    let complete = true
    try {
      for (const field of fields) {
        const value = draft[field]
        if (!value) continue
        if (!settings[field].writable || !await save(field, settings[field].ref, value)) { complete = false; continue }
        setDraft(current => ({ ...current, [field]: '' }))
      }
    } catch { complete = false }
    finally { inFlight.current = false; setSaving(false); setFailed(!complete); notify(complete) }
  }
  return <SettingsForm labels={{ unavailable: t('loadFailed'), readOnly: t('readOnly'), saveFailed: t('saveFailed'), save: t('save'), saving: t('saving') }}
    state={{ available: true, writable: fields.some(field => settings[field].writable), dirty: fields.some(field => !!draft[field]), invalid: unavailable, saving, failed }}
    onSave={() => void commit()} onDiscard={() => setDraft(emptyDraft)}>
    {fields.map(field => <SettingsSecretField key={field} id={`student-openmaic-${field}`} label={t(field)}
      hint={t(`${field}Hint`)} text={draft[field]} configured={settings[field].configured}
      stateLabel={t(settings[field].configured ? 'configured' : 'unconfigured')}
      disabled={unavailable || saving || !settings[field].writable}
      onEdit={value => { setDraft(current => ({ ...current, [field]: value })); setFailed(false) }} />)}
    <p className={css.description}>{t('storageHint')}</p>
  </SettingsForm>
}

type Notice = { id: number; saved: boolean } | undefined
type ToastFace = { hooks: { notice: ReturnType<typeof createSnapshotStore<Notice>> }; dismiss: () => void }
function SettingsToast({ useNotice, dismiss, t }: PropsRuntime<'shell.overlay'> & PropsLocale<typeof NS> & InjectFace<ToastFace>) {
  const notice = useNotice(value => value)
  return notice && <Toast key={notice.id} text={t(notice.saved ? 'saved' : 'saveFailed')} {...notice.saved ? { tone: 'success' as const } : {}} onDone={dismiss} />
}

/** Mount Student's configuration and refresh presence after credential changes.
 * @param ctx - Student client context owning registrations and subscriptions.
 */
export function registerOpenmaicSettings(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'student: OpenMAIC settings copy')
  ctx.inject(['remote.studentOpenmaicSettings'], scope => {
    const remote = scope.remote.studentOpenmaicSettings
    const notice = createSnapshotStore<Notice>(undefined)
    let id = 0
    const actions: Actions = {
      save: async (field, ref, value) => (await remote.set(field, ref, value)).ok,
      notify: saved => notice.set({ id: ++id, saved }),
      videoDoctor: async signal => {
        const result = await remote.videoDoctor(signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
      listModels: async signal => {
        const result = await remote.listModels(signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
    }
    scope.effect(() => scope.resources.register({
      protocol: 'student-openmaic-settings',
      async *open(_address, { signal }) {
        let wake = Promise.withResolvers<void>()
        const changed = () => wake.resolve()
        const off = scope.remote.$on('credentials/reference-updated', changed)
        const reset = scope.on('connection/reset', changed)
        signal.addEventListener('abort', changed, { once: true })
        try {
          while (!signal.aborted) {
            const pending = wake.promise
            try { const result = await remote.describe(signal); if (!signal.aborted) yield result }
            catch { if (!signal.aborted) yield { ok: false, error: new RemoteError('student/unavailable', 'Could not load OpenMAIC settings.', {}) } }
            await pending
            wake = Promise.withResolvers<void>()
          }
        } finally { off(); reset(); signal.removeEventListener('abort', changed) }
      },
    }), 'student: OpenMAIC credential presence')
    scope.slots.inject('plugins.item', () => scope.slots.register({ name: 'plugins.item', id: 'student', order: 50, label: () => scope.locale.bind(NS)('nav'), locale: NS, inject: () => actions }, OpenmaicSettingsCard))
    scope.slots.inject('shell.overlay', () => scope.slots.register({ name: 'shell.overlay', id: 'student-openmaic-settings-toast', locale: NS, inject: () => ({ hooks: { notice }, dismiss: () => notice.set(undefined) }) }, SettingsToast))
  })
}
