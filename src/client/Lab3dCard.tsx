import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, IconPlayOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { study3dLabMetaFrom, lab3dSubmissionSchema, type Study3dLabMeta } from '../lab3d-meta.ts'
import { computeVoxelViews, parseLab3dNumber } from '../lab3d-math.ts'
import type { PersistedPracticeAttempt, PracticeRecordInput } from '../student/practice/schema.ts'
import type { NS, Translate } from '../student/client/locales.ts'
import type { SubmitTutoringAnswer } from '../student/client/tutoring-answer.tsx'
import { CubeNetScene } from '../student/client/lab3d/CubeNetScene.tsx'
import { VoxelViewsScene } from '../student/client/lab3d/VoxelViewsScene.tsx'
import { BalanceScaleScene } from '../student/client/lab3d/BalanceScaleScene.tsx'
import { VolumeContainerScene } from '../student/client/lab3d/VolumeContainerScene.tsx'
import { SceneDioramaLab } from '../student/client/lab3d/SceneDioramaLab.tsx'
import type { TtsReply, TtsRequest } from '../student/tts/config.ts'
import { probeWebGLSupport } from '../student/client/scene3d/stage.ts'
import { webglSlots } from '../student/client/scene3d/slot-manager.ts'
import css from '../student/client/lab3d/lab3d.module.css'

/** Student-session callbacks for persistent 3D practice and main-conversation tutoring. */
export interface Lab3dHandlers {
  /** Session-bound cancellable TTS; browsers provide read-aloud when absent or delegated. */
  synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  /** Submit the retained exercise and learner answer to the tutor. */
  submitToTutor?: SubmitTutoringAnswer
  /** Record and deterministically check a source-bound submission on the Host. */
  recordPractice?: (input: PracticeRecordInput) => Promise<PersistedPracticeAttempt>
  /** Notify the existing reward flow after the Host confirms a correct attempt. */
  onLocalCorrect?: () => void
}

function LabRunner({ callId, meta, t, recordPractice, submitToTutor, onLocalCorrect, synthesizeSpeech }: { callId: string; meta: Study3dLabMeta; t: Translate } & Lab3dHandlers) {
  const { spec, mode } = meta
  const [active3d, setActive3d] = useState(false)
  const [fallback, setFallback] = useState(() => !probeWebGLSupport())
  const [snapshot, setSnapshot] = useState<string>()
  const [selectedCellId, setSelectedCellId] = useState<string>()
  const [selectedEmptyCell, setSelectedEmptyCell] = useState<{ row: number; col: number }>()
  const [builtVoxels, setBuiltVoxels] = useState<[number, number, number][]>([])
  const [drawGrid, setDrawGrid] = useState<boolean[][]>(() => spec.engine === 'voxel-views' ? Array.from({ length: spec.gridSize }, () => Array<boolean>(spec.gridSize).fill(false)) : [])
  const [addedIndices, setAddedIndices] = useState<number[]>([])
  const [numericAnswer, setNumericAnswer] = useState('')
  const [selectedPropIds, setSelectedPropIds] = useState<string[]>([])
  const [hintCount, setHintCount] = useState(0)
  const [attempt, setAttempt] = useState<PersistedPracticeAttempt>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState<PracticeRecordInput>()
  const pendingRef = useRef<PracticeRecordInput | undefined>(undefined)
  const busyRef = useRef(false)
  const capture = useRef<(() => string | undefined) | undefined>(undefined)
  const mounted = useRef(true)
  const captureReady = useCallback((next: (() => string | undefined) | undefined) => { capture.current = next }, [])
  const contextLost = useCallback(() => {
    capture.current = undefined
    setActive3d(false)
    setFallback(true)
    webglSlots.release('aid', callId)
  }, [callId])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      capture.current?.()
      capture.current = undefined
      webglSlots.release('aid', callId)
    }
  }, [callId])

  function activate() {
    if (!probeWebGLSupport()) { contextLost(); return }
    webglSlots.acquire('aid', { id: callId, channel: 'aid', onEvict: () => {
      const png = capture.current?.()
      capture.current = undefined
      setSnapshot(png)
      setActive3d(false)
      return png
    } })
    setFallback(false)
    setActive3d(true)
  }

  function sleep() {
    setSnapshot(capture.current?.())
    capture.current = undefined
    setActive3d(false)
    webglSlots.release('aid', callId)
  }

  function changeAnswer(change: () => void) {
    if (busyRef.current || pendingRef.current || attempt?.outcome === 'correct') return
    setAttempt(undefined)
    setSnapshot(undefined)
    setSent(false)
    change()
  }

  function submission() {
    switch (spec.challenge?.kind) {
      case 'find-item': return selectedPropIds[0] ? { kind: 'scene-pick' as const, propId: selectedPropIds[0] } : undefined
      case 'light-imagery': return selectedPropIds.length === spec.challenge.clues.length ? { kind: 'scene-sequence' as const, propIds: selectedPropIds } : undefined
      case 'opposite-face': return selectedCellId ? { kind: 'opposite-face' as const, selectedCellId } : undefined
      case 'complete-net': return selectedEmptyCell ? { kind: 'complete-net' as const, ...selectedEmptyCell } : undefined
      case 'build-from-views': return { kind: 'build-from-views' as const, voxels: builtVoxels }
      case 'draw-projection': return { kind: 'draw-projection' as const, grid: drawGrid }
      case 'balance-weights': return spec.engine === 'balance-scale' ? { kind: 'balance-weights' as const, addedWeights: addedIndices.map(index => spec.availableWeights![index]!) } : undefined
      case 'solve-unknown': {
        const value = parseLab3dNumber(numericAnswer)
        return value === undefined ? undefined : { kind: 'solve-unknown' as const, value }
      }
      case 'box-total-volume':
      case 'box-remaining-blocks':
      case 'cone-pours-to-fill':
      case 'cone-volume': {
        const value = parseLab3dNumber(numericAnswer)
        return value === undefined ? undefined : { kind: 'volume-answer' as const, value }
      }
      default: return undefined
    }
  }

  async function submit() {
    if (!recordPractice || busyRef.current || attempt?.outcome === 'correct') return
    const answer = lab3dSubmissionSchema.safeParse(submission())
    if (!answer.success) return
    const input = pendingRef.current ?? {
      requestId: crypto.randomUUID(), source: { kind: 'lab3d' as const, callId },
      answer: JSON.stringify(answer.data), recording: false, usedHint: hintCount > 0,
    }
    pendingRef.current = input
    setPending(input)
    busyRef.current = true
    setBusy(true)
    setError(false)
    try {
      const result = await recordPractice(input)
      if (!mounted.current) return
      pendingRef.current = undefined
      setPending(undefined)
      setAttempt(result)
      if (result.outcome === 'correct') onLocalCorrect?.()
    } catch {
      if (mounted.current) setError(true)
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
    }
  }

  async function askTutor() {
    if (!submitToTutor || busyRef.current || pendingRef.current) return
    busyRef.current = true
    setBusy(true)
    setError(false)
    try {
      await submitToTutor({
        source: { kind: 'aid', callId, question: t('lab3dTutorQuestion').replace('{title}', meta.title).replace('{spec}', JSON.stringify(spec)).slice(0, 2000) },
        ...(spec.targetId ? { targetId: spec.targetId } : {}),
        answer: t('lab3dTutorAnswer').replace('{answer}', attempt?.answer ?? JSON.stringify(submission()) ?? '').replace('{feedback}', attempt?.feedback ?? '').slice(0, 8000),
      }, crypto.randomUUID())
      if (mounted.current) setSent(true)
    } catch {
      if (mounted.current) setError(true)
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
    }
  }

  const correct = attempt?.outcome === 'correct'
  const challenge = mode === 'challenge'
  const viewKeys = { front: 'lab3dFront', left: 'lab3dLeft', top: 'lab3dTop' } as const
  let guide: string
  if (spec.engine === 'cube-net') {
    const targetId = spec.challenge?.kind === 'opposite-face' ? spec.challenge.targetCellId : undefined
    const target = spec.cells.find(cell => cell.id === targetId)
    guide = !challenge ? t('lab3dCubeDemo') : spec.challenge?.kind === 'opposite-face'
      ? t('lab3dOppositeGuide').replace('{label}', target?.label ?? target?.id ?? '') : t('lab3dCompleteGuide')
  } else if (spec.engine === 'balance-scale') guide = !challenge ? t('lab3dBalanceDemo') : t(spec.challenge?.kind === 'solve-unknown' ? 'lab3dEquationGuide' : 'lab3dBalanceGuide')
  else if (spec.engine === 'volume-container') {
    guide = spec.variant === 'fill-box'
      ? !challenge ? t('lab3dBoxDemo') : spec.challenge?.kind === 'box-remaining-blocks' ? t('lab3dBoxRemainingGuide').replace('{n}', String(spec.prefilledCount ?? 0)) : t('lab3dBoxTotalGuide')
      : !challenge ? t('lab3dConeDemo') : spec.challenge?.kind === 'cone-volume' ? t('lab3dConeVolumeGuide').replace('{n}', String(spec.cylinderVolume)) : t('lab3dConeGuide')
  } else if (spec.engine === 'scene-diorama') guide = t(!challenge ? 'lab3dSceneDemo' : spec.challenge?.kind === 'light-imagery' ? 'lab3dSceneImagery' : 'lab3dSceneFind')
  else guide = !challenge ? t('lab3dVoxelDemo') : spec.challenge?.kind === 'draw-projection'
    ? t('lab3dDrawGuide').replace('{view}', t(viewKeys[spec.challenge.view])) : t('lab3dBuildGuide')
  const hint = spec.engine === 'cube-net' ? t(hintCount > 1 ? 'lab3dHintCubeNext' : 'lab3dHintCube')
    : spec.engine === 'scene-diorama' ? t(spec.challenge?.kind === 'light-imagery' ? hintCount > 1 ? 'lab3dImageryHintNext' : 'lab3dImageryHint' : hintCount > 1 ? 'lab3dSceneHintNext' : 'lab3dSceneHint')
    : spec.engine === 'balance-scale' ? t(spec.challenge?.kind === 'solve-unknown' ? 'lab3dEquationHint' : 'lab3dBalanceHint')
      : spec.engine === 'volume-container' ? t(spec.variant === 'fill-box' ? 'lab3dBoxHint' : 'lab3dConeHint')
        : spec.challenge?.kind === 'draw-projection' ? hintCount > 1 ? t('lab3dHintDrawNext') : t('lab3dHintDraw').replace('{n}', String(computeVoxelViews(spec.voxels ?? [], spec.gridSize)[spec.challenge.view][0]?.filter(Boolean).length ?? 0))
      : t(hintCount > 1 ? 'lab3dHintBuildNext' : 'lab3dHintBuild')
  return <section className={css.card} aria-label={meta.title}>
    <header className={css.header}><h3>{meta.title}</h3><span className={css.badge}>{t('lab3dBadge')}{' · '}{t(challenge ? 'lab3dChallenge' : 'lab3dDemo')}</span></header>
    <p>{guide}</p>
    <div className={css.toolbar}>
      {active3d ? <Button type="button" size="sm" variant="outline" onClick={sleep}>{t('lab3dFlat')}</Button>
        : <Button type="button" size="sm" variant="outline" onClick={activate}><IconPlayOutlineRegular />{t('lab3dActivate')}</Button>}
    </div>
    {fallback && <p className={css.notice} role="status">{t('lab3dFallback')}</p>}
    {!active3d && snapshot && <img className={css.snapshot} src={snapshot} alt={t('lab3dSnapshot')} />}
    <fieldset className={css.frozen} disabled={busy || !!pending}>
      {spec.engine === 'cube-net' ? <CubeNetScene spec={spec} mode={mode} active3d={active3d}
        foldLocked={challenge && !attempt && hintCount === 0} maxFold={!challenge || !!attempt ? 1 : hintCount ? 0.5 : 0}
        selectedCellId={selectedCellId} selectedEmptyCell={selectedEmptyCell} submittedResult={attempt}
        onSelectCell={id => changeAnswer(() => setSelectedCellId(id))} onSelectEmptyCell={cell => changeAnswer(() => setSelectedEmptyCell(cell))}
        onCaptureSnapshot={captureReady} onContextLost={contextLost} t={t} />
        : spec.engine === 'balance-scale' ? <BalanceScaleScene spec={spec} mode={mode} active3d={active3d} addedIndices={addedIndices} answer={numericAnswer} showHints={hintCount > 0} correct={correct}
          onChangeAdded={indices => changeAnswer(() => setAddedIndices(indices))} onChangeAnswer={answer => changeAnswer(() => setNumericAnswer(answer))}
          onCaptureSnapshot={captureReady} onContextLost={contextLost} t={t} />
          : spec.engine === 'volume-container' ? <VolumeContainerScene spec={spec} mode={mode} active3d={active3d} answer={numericAnswer} showHints={hintCount > 0} correct={correct}
            onChangeAnswer={answer => changeAnswer(() => setNumericAnswer(answer))} onCaptureSnapshot={captureReady} onContextLost={contextLost} t={t} />
        : spec.engine === 'scene-diorama' ? <SceneDioramaLab spec={spec} mode={mode} active3d={active3d} selectedIds={selectedPropIds} locked={busy || !!pending || correct} correct={correct} synthesizeSpeech={synthesizeSpeech}
          onChangeSelection={ids => changeAnswer(() => setSelectedPropIds(ids))} onCaptureSnapshot={captureReady} onContextLost={contextLost} t={t} />
        : <VoxelViewsScene spec={spec} mode={mode} active3d={active3d} builtVoxels={builtVoxels} drawGrid={drawGrid} showHints={hintCount > 0} submitted={!!attempt}
          onChangeVoxels={voxels => changeAnswer(() => setBuiltVoxels(voxels))} onChangeDrawGrid={grid => changeAnswer(() => setDrawGrid(grid))}
          onCaptureSnapshot={captureReady} onContextLost={contextLost} t={t} />}
    </fieldset>
    {challenge && <>
      <div className={css.toolbar}>
        <Button type="button" size="sm" variant="primary" disabled={busy || correct || !recordPractice || !submission()} onClick={() => void submit()}>{t(busy ? 'lab3dPending' : 'lab3dSubmit')}</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy || !!pending || correct || hintCount >= 2} onClick={() => setHintCount(count => count + 1)}>{t('lab3dHint')}</Button>
        {attempt && !correct && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setAttempt(undefined)}>{t('lab3dRetry')}</Button>}
        {attempt && !correct && submitToTutor && <Button type="button" size="sm" variant="outline" disabled={busy || !!pending || sent} onClick={() => void askTutor()}>{t('lab3dAskTutor')}</Button>}
      </div>
      {hintCount > 0 && <p className={css.notice}>{hint}</p>}
      {!recordPractice && <p className={css.notice}>{t('lab3dUnavailable')}</p>}
      {attempt && <div className={css.result} role="status"><span>{t(correct ? 'lab3dCorrect' : attempt.outcome === 'incorrect' ? 'lab3dIncorrect' : 'lab3dUnknown')}</span><p>{attempt.feedback}</p></div>}
      {sent && <p role="status">{t('lab3dSent')}</p>}
      {error && <p role="alert">{t('lab3dFailed')}</p>}
    </>}
  </section>
}

/**
 * Render a persisted 3D lab result without creating a WebGL context until explicitly activated.
 * @param props - Tool result identity, locale and optional Student practice/tutoring callbacks.
 * @returns A keyed interactive lab, or a localized unavailable/loading state for invalid results.
 */
export function Lab3dCard({ callId, block, t, ...handlers }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS> & Lab3dHandlers) {
  const meta = useMemo(() => 'kind' in block && !block.isError ? study3dLabMetaFrom(block.meta) : undefined, [block])
  if (!('kind' in block)) return <p>{t('lab3dLoading')}</p>
  if (!meta) return <p>{t('lab3dInvalid')}</p>
  return <LabRunner key={`${callId}:${JSON.stringify(meta)}`} callId={callId} meta={meta} t={t} {...handlers} />
}
