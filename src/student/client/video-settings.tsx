/** Host environment diagnostics for animated explainers and local MP4 video export. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { VideoDoctorReport } from '../video/schema.ts'
import type { NS } from './openmaic-settings-copy.ts'
import css from './openmaic-settings.module.css'

/** Display browser, FFmpeg, and optional HyperFrames CLI readiness in Study Settings. */
export function VideoSettings({
  doctor,
  t,
}: PropsLocale<typeof NS> & {
  doctor?: ((signal: AbortSignal) => Promise<VideoDoctorReport>) | undefined
}) {
  const [report, setReport] = useState<VideoDoctorReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const controllerRef = useRef<AbortController | null>(null)

  const check = useCallback(async () => {
    if (!doctor) return
    controllerRef.current?.abort()
    const ctrl = new AbortController()
    controllerRef.current = ctrl
    setLoading(true)
    setError('')
    try {
      const next = await doctor(ctrl.signal)
      if (!ctrl.signal.aborted) setReport(next)
    } catch (reason) {
      if (!ctrl.signal.aborted) setError(reason instanceof Error ? reason.message : t('videoCheckFailed'))
    } finally {
      if (controllerRef.current === ctrl) {
        controllerRef.current = null
        setLoading(false)
      }
    }
  }, [doctor, t])

  useEffect(() => {
    void check()
    return () => { controllerRef.current?.abort() }
  }, [check])

  return (
    <section className={css.section} aria-label={t('videoTitle')}>
      <h3 className={css.title}>{t('videoTitle')}</h3>
      <p className={css.description}>{t('videoHint')}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
        <div>• {t('videoInlineReady')}</div>
        {report && (
          <>
            <div>
              • {t('videoBrowser')}: {report.browser.available ? `${t('videoReady')} (${report.browser.detail ?? report.browser.path})` : t('videoMissing')}
            </div>
            <div>
              • {t('videoFfmpeg')}: {report.ffmpeg.available ? `${t('videoReady')} (${report.ffmpeg.path ?? 'ffmpeg'})` : t('videoMissing')}
            </div>
            <div>
              • {t('videoHyperframesCli')}: {report.hyperframesCli.available ? `${t('videoReady')} (${report.hyperframesCli.path})` : t('videoOptionalMissing')}
            </div>
            <div style={{ fontWeight: 600 }}>
              {t(report.mp4Ready ? 'videoMp4Ready' : 'videoMp4Unavailable')}
            </div>
          </>
        )}
        {error && <div className={css.error} role="alert">{error}</div>}
        {doctor && (
          <div>
            <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => void check()}>
              {t(loading ? 'videoChecking' : 'videoRecheck')}
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
