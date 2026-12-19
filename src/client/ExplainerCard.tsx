/**
 * Keyed toolview for `study_explainer`: renders a HyperFrames-compatible animated
 * micro-lesson / step-by-step slideshow inside `<iframe sandbox="allow-scripts">`
 * with fragment stepping, branching hotspots, timeline scrubbing, synchronized
 * Student TTS narration, fullscreen cinema modal, and standalone HTML export.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import {
  buildExplainerSteps,
  explainerMetaFrom,
  type ExplainerHotspot,
  type ExplainerMeta,
  type ExplainerStep,
} from '../explainer-meta.ts'
import type { NS, Translate } from '../student/client/locales.ts'
import type { TtsReply, TtsRequest } from '../student/tts/config.ts'
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../student/video/schema.ts'
import { useTextSpeaker } from '../student/client/english-speech.ts'
import {
  buildExplainerDoc,
  EXPLAINER_READY_EVENT_TYPE,
  EXPLAINER_SEEK_EVENT_TYPE,
} from './shell.ts'
import cardCss from './teaching-card.module.css'
import css from './explainer-card.module.css'

/** Optional host-backed speech and local MP4 export callbacks wired in Student sessions. */
export interface ExplainerHandlers {
  synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  exportMp4?: ((request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<RenderExplainerMp4Reply>) | undefined
}

const SPEEDS = [0.75, 1, 1.25] as const

function firstResultLine(content: readonly { type: string; text?: string }[], fallback: string): string {
  for (const block of content) {
    if (block.type === 'text' && typeof block.text === 'string' && block.text.length > 0) {
      const newline = block.text.indexOf('\n')
      return newline === -1 ? block.text : block.text.slice(0, newline)
    }
  }
  return fallback
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
  const mins = Math.floor(safe / 60)
  const secs = Math.floor(safe % 60)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function downloadExplainerHtml(title: string, html: string): void {
  const safeName = title.replace(/[\\/:*?"<>|]/gu, '-').trim() || 'study-explainer'
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeName}.html`)
}

function base64ToBlob(base64: string, mediaType: string): Blob {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mediaType })
}

function StageFrame({
  meta,
  callId,
  stageToken,
  time,
  activeSceneId,
  hotspots,
  onHotspot,
}: {
  meta: ExplainerMeta
  callId: string
  stageToken: string
  time: number
  activeSceneId: string | undefined
  hotspots: readonly ExplainerHotspot[]
  onHotspot: (hotspot: ExplainerHotspot) => void
}) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const doc = useMemo(
    () => buildExplainerDoc(meta.html, callId, stageToken, meta.width, meta.height),
    [meta.html, meta.width, meta.height, callId, stageToken],
  )
  const latestRef = useRef({ time, activeSceneId })
  latestRef.current = { time, activeSceneId }

  const postSeek = useCallback((nextTime: number, nextSceneId: string | undefined) => {
    frameRef.current?.contentWindow?.postMessage(
      {
        type: EXPLAINER_SEEK_EVENT_TYPE,
        token: stageToken,
        time: nextTime,
        activeSceneId: nextSceneId,
      },
      '*',
    )
  }, [stageToken])

  useEffect(() => {
    postSeek(time, activeSceneId)
  }, [time, activeSceneId, postSeek])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data: unknown = event.data
      if (typeof data !== 'object' || data === null) return
      const payload = data as { type?: unknown; token?: unknown }
      if (payload.type === EXPLAINER_READY_EVENT_TYPE && payload.token === stageToken) {
        postSeek(latestRef.current.time, latestRef.current.activeSceneId)
      }
    }
    addEventListener('message', onMessage)
    return () => removeEventListener('message', onMessage)
  }, [stageToken, postSeek])

  const regionHotspots = hotspots.filter(item => item.region !== undefined)
  const trayHotspots = hotspots.filter(item => item.region === undefined)

  return (
    <div className={css.stageWrap} style={{ aspectRatio: `${meta.width} / ${meta.height}` }}>
      <iframe
        ref={frameRef}
        data-openmaic-call={callId}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        title={meta.title}
        srcDoc={doc}
        className={css.frame}
      />
      {regionHotspots.map(hotspot => (
        <button
          key={hotspot.id}
          type="button"
          className={css.hotspotRegion}
          style={{
            left: `${hotspot.region!.x}%`,
            top: `${hotspot.region!.y}%`,
            width: `${hotspot.region!.w}%`,
            height: `${hotspot.region!.h}%`,
          }}
          onClick={() => onHotspot(hotspot)}
        >
          {hotspot.label}
        </button>
      ))}
      {trayHotspots.length > 0 && (
        <div className={css.hotspotTray}>
          {trayHotspots.map(hotspot => (
            <button
              key={hotspot.id}
              type="button"
              className={css.hotspotPill}
              onClick={() => onHotspot(hotspot)}
            >
              {hotspot.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Reusable animated explainer player accepting a validated ExplainerMeta. */
export function ExplainerPlayer({
  meta,
  callId,
  t,
  synthesizeSpeech,
  exportMp4,
  hideExpand = false,
}: {
  meta: ExplainerMeta
  callId: string
  t: Translate
  hideExpand?: boolean | undefined
} & ExplainerHandlers) {
  const mainSteps = useMemo(() => buildExplainerSteps(meta.scenes, meta.manifest.slides), [meta.scenes, meta.manifest.slides])
  const [branchId, setBranchId] = useState<string | null>(null)
  const [returnStepIndex, setReturnStepIndex] = useState(0)
  const [stepIndex, setStepIndex] = useState(0)
  const [currentTime, setCurrentTime] = useState(() => mainSteps[0]?.time ?? 0)
  const [playing, setPlaying] = useState(false)
  const [speedIndex, setSpeedIndex] = useState(1)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [expanded, setExpanded] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportedVideo, setExportedVideo] = useState<{
    reply: RenderExplainerMp4Reply
    objectUrl?: string | undefined
  } | null>(null)
  const exportControllerRef = useRef<AbortController | null>(null)

  const speed = SPEEDS[speedIndex] ?? 1
  const activeSequence = useMemo(
    () => (branchId ? meta.manifest.slideSequences.find(seq => seq.id === branchId) : undefined),
    [branchId, meta.manifest.slideSequences],
  )
  const steps = useMemo(
    () => (activeSequence ? buildExplainerSteps(meta.scenes, activeSequence.slides) : mainSteps),
    [activeSequence, meta.scenes, mainSteps],
  )
  const activeStep: ExplainerStep | undefined = steps[Math.min(stepIndex, Math.max(0, steps.length - 1))]
  const trackMin = steps[0]?.sceneStart ?? 0
  const trackMax = steps[steps.length - 1]?.sceneEnd ?? meta.duration

  const speaker = useTextSpeaker(synthesizeSpeech)
  const speakerRef = useRef(speaker)
  speakerRef.current = speaker

  const rafRef = useRef<number | null>(null)
  const playTokenRef = useRef(0)

  const cancelAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const stopPlayback = useCallback(() => {
    playTokenRef.current += 1
    cancelAnimation()
    setPlaying(false)
    speakerRef.current.stop()
  }, [cancelAnimation])

  useEffect(() => () => {
    cancelAnimation()
    speakerRef.current.stop()
    exportControllerRef.current?.abort()
  }, [cancelAnimation])

  useEffect(() => {
    const url = exportedVideo?.objectUrl
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [exportedVideo?.objectUrl])

  const handleExportMp4 = useCallback(async () => {
    if (!exportMp4 || exporting) return
    exportControllerRef.current?.abort()
    const ctrl = new AbortController()
    exportControllerRef.current = ctrl
    setExporting(true)
    setExportError('')
    try {
      const reply = await exportMp4({
        title: meta.title,
        html: meta.html,
        fps: 24,
        includeAudio: voiceEnabled,
        saveToWorkspace: true,
      }, ctrl.signal)
      if (ctrl.signal.aborted) return
      let objectUrl: string | undefined
      if (reply.data) {
        const blob = base64ToBlob(reply.data, reply.mediaType)
        objectUrl = URL.createObjectURL(blob)
        downloadBlob(blob, reply.filename)
      }
      setExportedVideo({ reply, objectUrl })
    } catch (reason) {
      if (!ctrl.signal.aborted) {
        setExportError(reason instanceof Error ? reason.message : t('explainerExportMp4Failed'))
      }
    } finally {
      if (exportControllerRef.current === ctrl) {
        exportControllerRef.current = null
        setExporting(false)
      }
    }
  }, [exportMp4, exporting, meta.title, meta.html, voiceEnabled, t])

  const animateRange = useCallback((from: number, to: number, playbackSpeed: number, token: number): Promise<boolean> => {
    cancelAnimation()
    const delta = to - from
    if (Math.abs(delta) < 0.01) {
      setCurrentTime(to)
      return Promise.resolve(playTokenRef.current === token)
    }
    const durationMs = Math.min(Math.max((Math.abs(delta) / playbackSpeed) * 1000, 220), 4000)
    const startWall = performance.now()
    return new Promise(resolve => {
      const tick = (now: number) => {
        if (playTokenRef.current !== token) {
          rafRef.current = null
          resolve(false)
          return
        }
        const progress = Math.min(1, (now - startWall) / durationMs)
        setCurrentTime(from + delta * progress)
        if (progress < 1) {
          rafRef.current = requestAnimationFrame(tick)
        } else {
          rafRef.current = null
          resolve(true)
        }
      }
      rafRef.current = requestAnimationFrame(tick)
    })
  }, [cancelAnimation])

  const goToStep = useCallback((nextIndex: number, opts?: { animate?: boolean; speak?: boolean }) => {
    const clamped = Math.max(0, Math.min(steps.length - 1, nextIndex))
    const target = steps[clamped]
    if (!target) return
    playTokenRef.current += 1
    const token = playTokenRef.current
    cancelAnimation()
    setPlaying(false)
    speakerRef.current.stop()
    setStepIndex(clamped)
    if (opts?.animate !== false && target.time > target.fromTime + 0.02) {
      void animateRange(target.fromTime, target.time, speed, token)
    } else {
      setCurrentTime(target.time)
    }
    if (opts?.speak && voiceEnabled && target.narration) {
      void speakerRef.current.speak(`${callId}:step:${branchId ?? 'main'}:${clamped}`, target.narration, {
        language: target.speakLanguage,
        slow: speed < 0.9,
      })
    }
  }, [steps, cancelAnimation, animateRange, speed, voiceEnabled, callId, branchId])

  const startContinuousPlay = useCallback(async () => {
    if (steps.length === 0) return
    playTokenRef.current += 1
    const token = playTokenRef.current
    cancelAnimation()
    speakerRef.current.stop()
    setPlaying(true)

    const startIndex = stepIndex >= steps.length - 1 ? 0 : stepIndex
    for (let idx = startIndex; idx < steps.length; idx++) {
      if (playTokenRef.current !== token) return
      const step = steps[idx]!
      setStepIndex(idx)
      const finished = await animateRange(step.fromTime, step.time, speed, token)
      if (!finished || playTokenRef.current !== token) return
      if (voiceEnabled && step.narration) {
        await speakerRef.current.speak(`${callId}:play:${branchId ?? 'main'}:${idx}`, step.narration, {
          language: step.speakLanguage,
          slow: speed < 0.9,
          waitForEnd: true,
        })
        if (playTokenRef.current !== token) return
      } else if (idx < steps.length - 1) {
        await new Promise<void>(resolve => {
          const timer = setTimeout(resolve, Math.round(900 / speed))
          const check = setInterval(() => {
            if (playTokenRef.current !== token) {
              clearTimeout(timer)
              clearInterval(check)
              resolve()
            }
          }, 80)
          setTimeout(() => clearInterval(check), Math.round(950 / speed))
        })
        if (playTokenRef.current !== token) return
      }
    }
    if (playTokenRef.current === token) setPlaying(false)
  }, [steps, stepIndex, cancelAnimation, animateRange, speed, voiceEnabled, callId, branchId])

  const enterHotspot = useCallback((hotspot: ExplainerHotspot) => {
    const seq = meta.manifest.slideSequences.find(item => item.id === hotspot.target)
    if (!seq) return
    stopPlayback()
    if (!branchId) setReturnStepIndex(stepIndex)
    const branchSteps = buildExplainerSteps(meta.scenes, seq.slides)
    setBranchId(seq.id)
    setStepIndex(0)
    const first = branchSteps[0]
    if (first) {
      const token = ++playTokenRef.current
      if (first.time > first.fromTime + 0.02) {
        void animateRange(first.fromTime, first.time, speed, token)
      } else {
        setCurrentTime(first.time)
      }
      if (voiceEnabled && first.narration) {
        void speakerRef.current.speak(`${callId}:branch:${seq.id}:0`, first.narration, {
          language: first.speakLanguage,
          slow: speed < 0.9,
        })
      }
    }
  }, [meta.manifest.slideSequences, meta.scenes, stopPlayback, branchId, stepIndex, animateRange, speed, voiceEnabled, callId])

  const exitBranch = useCallback(() => {
    stopPlayback()
    setBranchId(null)
    const clamped = Math.max(0, Math.min(mainSteps.length - 1, returnStepIndex))
    setStepIndex(clamped)
    const target = mainSteps[clamped]
    if (target) setCurrentTime(target.time)
  }, [stopPlayback, mainSteps, returnStepIndex])

  const handleScrub = useCallback((nextTime: number) => {
    stopPlayback()
    setCurrentTime(nextTime)
    const matching = steps.findIndex(step => nextTime >= step.fromTime - 0.02 && nextTime <= step.time + 0.02)
    if (matching !== -1) {
      setStepIndex(matching)
      return
    }
    const byScene = steps.findIndex(step => nextTime >= step.sceneStart - 0.02 && nextTime <= step.sceneEnd + 0.02)
    if (byScene !== -1) setStepIndex(byScene)
  }, [stopPlayback, steps])

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON')) return
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      if (stepIndex < steps.length - 1) goToStep(stepIndex + 1, { speak: true })
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      if (stepIndex > 0) goToStep(stepIndex - 1, { speak: true })
    } else if (event.key === ' ') {
      event.preventDefault()
      if (playing) stopPlayback()
      else void startContinuousPlay()
    } else if (event.key === 'Backspace' && branchId) {
      event.preventDefault()
      exitBranch()
    }
  }, [stepIndex, steps.length, goToStep, playing, stopPlayback, startContinuousPlay, branchId, exitBranch])

  const stepLabel = t('explainerStepProgress')
    .replace('{n}', String(Math.min(stepIndex + 1, Math.max(1, steps.length))))
    .replace('{total}', String(Math.max(1, steps.length)))

  const renderControls = (stageToken: string) => (
    <>
      <div className={css.header}>
        <span className={css.title}>{meta.title}</span>
        <span className={css.badge}>{stepLabel}{activeStep?.label ? ` · ${activeStep.label}` : ''}</span>
        {activeSequence && (
          <>
            <span className={css.branchBadge}>{t('explainerBranch')}: {activeSequence.label}</span>
            <Button type="button" size="sm" variant="outline" onClick={exitBranch}>{t('explainerBackMain')}</Button>
          </>
        )}
        <div className={css.actions}>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setSpeedIndex(i => (i + 1) % SPEEDS.length)}
            aria-label={t('explainerSpeed')}
          >
            {`${speed}×`}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={voiceEnabled ? 'outline' : 'ghost'}
            onClick={() => {
              if (voiceEnabled) speaker.stop()
              setVoiceEnabled(prev => !prev)
            }}
          >
            {t(voiceEnabled ? 'explainerVoiceOn' : 'explainerVoiceOff')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => downloadExplainerHtml(meta.title, meta.html)}>
            {t('explainerExportHtml')}
          </Button>
          {exportMp4 && (
            exporting ? (
              <Button type="button" size="sm" variant="outline" onClick={() => exportControllerRef.current?.abort()}>
                {t('explainerExportMp4Cancel')}
              </Button>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => void handleExportMp4()}>
                {t('explainerExportMp4')}
              </Button>
            )
          )}
          {!hideExpand && stageToken === callId && (
            <Button type="button" size="sm" variant="outline" onClick={() => setExpanded(true)}>
              {t('openmaicExpand')}
            </Button>
          )}
        </div>
      </div>

      <StageFrame
        meta={meta}
        callId={callId}
        stageToken={stageToken}
        time={currentTime}
        activeSceneId={activeStep?.sceneId}
        hotspots={activeStep?.hotspots ?? []}
        onHotspot={enterHotspot}
      />

      <div className={css.controls}>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={stepIndex <= 0}
          onClick={() => goToStep(stepIndex - 1, { speak: true })}
        >
          {t('explainerPrevStep')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="primary"
          onClick={() => {
            if (playing) stopPlayback()
            else void startContinuousPlay()
          }}
        >
          {t(playing ? 'explainerPause' : 'explainerPlay')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={stepIndex >= steps.length - 1}
          onClick={() => goToStep(stepIndex + 1, { speak: true })}
        >
          {t('explainerNextStep')}
        </Button>
        <div className={css.scrubberWrap}>
          <input
            type="range"
            className={css.scrubber}
            aria-label={t('explainerTimeline')}
            min={trackMin}
            max={Math.max(trackMax, trackMin + 0.1)}
            step={0.05}
            value={Math.max(trackMin, Math.min(trackMax, currentTime))}
            onChange={event => handleScrub(Number(event.target.value))}
          />
          <span className={css.clock}>
            {formatClock(currentTime - trackMin)} / {formatClock(trackMax - trackMin)}
          </span>
        </div>
      </div>

      {activeStep?.narration && (
        <div className={css.subtitleBar} role="status" aria-live="polite">
          <p className={css.subtitleText}>{activeStep.narration}</p>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              void speaker.speak(`${callId}:manual:${branchId ?? 'main'}:${stepIndex}`, activeStep.narration, {
                language: activeStep.speakLanguage,
                slow: speed < 0.9,
              })
            }}
          >
            {speaker.playingKey ? t('speechStop') : t('explainerReadStep')}
          </Button>
        </div>
      )}
      {exporting && (
        <div className={css.exportNotice} role="status">{t('explainerExportMp4Working')}</div>
      )}

      {exportError && (
        <div className={css.exportError} role="alert">{exportError}</div>
      )}

      {exportedVideo && (
        <div className={css.exportNotice}>
          <div className={css.exportRow}>
            <span>
              {t('explainerExportMp4Done')
                .replace('{sec}', String(exportedVideo.reply.durationSec))
                .replace('{kb}', String(Math.max(1, Math.round(exportedVideo.reply.bytes / 1024))))}
              {exportedVideo.reply.savedPath ? ` · ${exportedVideo.reply.savedPath}` : ''}
            </span>
            {exportedVideo.reply.data && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => downloadBlob(base64ToBlob(exportedVideo.reply.data!, exportedVideo.reply.mediaType), exportedVideo.reply.filename)}
              >
                {t('explainerExportMp4Again')}
              </Button>
            )}
          </div>
          {exportedVideo.objectUrl && (
            <video className={css.exportVideo} controls src={exportedVideo.objectUrl} />
          )}
        </div>
      )}
    </>
  )

  return (
    <div className={css.card} tabIndex={0} onKeyDown={handleKeyDown} aria-label={meta.title}>
      {renderControls(callId)}
      {!hideExpand && (
        <Modal
          open={expanded}
          onClose={() => setExpanded(false)}
          title={meta.title}
          closeLabel={t('openmaicClose')}
          className={cardCss.modal}
        >
          <div className={css.modalBody}>{renderControls(`${callId}:modal`)}</div>
        </Modal>
      )}
    </div>
  )
}

/** Keyed toolview for `study_explainer`. */
export function ExplainerCard({
  callId,
  block,
  t,
  synthesizeSpeech,
  exportMp4,
}: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS> & ExplainerHandlers) {
  if (!('kind' in block)) {
    return <div className={css.header}>{t('explainerGenerating')}</div>
  }
  if (block.isError) {
    return <div className={css.header}>{t('explainerBrand')} · {firstResultLine(block.content, t('explainerFailed'))}</div>
  }
  const meta = explainerMetaFrom(block.meta)
  if (!meta) {
    return <div className={css.header}>{firstResultLine(block.content, t('explainerFailed'))}</div>
  }
  return <ExplainerPlayer meta={meta} callId={callId} t={t} synthesizeSpeech={synthesizeSpeech} exportMp4={exportMp4} />
}
