// @vitest-environment jsdom
/** Client UI tests for `Lab3dCard`, `CubeNetScene`, `VoxelViewsScene` and WebGL aid-slot fallback. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'
import { Lab3dCard } from '../src/client/Lab3dCard.tsx'
import { lab3dSubmissionSchema, publicLab3dSpec, type Study3dLabMeta } from '../src/lab3d-meta.ts'
import type { PersistedPracticeAttempt, PracticeRecordInput } from '../src/student/practice/schema.ts'
import { zh } from '../src/student/client/locales.ts'
import { webglSlots } from '../src/student/client/scene3d/slot-manager.ts'
import { clearCompanionBus, setStudyAudio } from '../src/student/client/companion/companion-bus.ts'

afterEach(() => {
  cleanup()
  clearCompanionBus()
  vi.unstubAllGlobals()
  webglSlots.release('aid', 'lab-a')
  webglSlots.release('aid', 'lab-b')
})

const t = (key: keyof typeof zh) => zh[key]

function toolResult(callId: string, meta: Study3dLabMeta): ToolResultNode {
  return {
    kind: 'tool-result',
    id: `node-${callId}`,
    callId: callId as ToolCallId,
    name: 'study_3d_lab',
    isError: false,
    meta,
    subCalls: [],
  } as ToolResultNode
}

function attemptResult(
  input: PracticeRecordInput,
  outcome: 'correct' | 'incorrect',
  feedback: string,
): PersistedPracticeAttempt {
  return {
    id: input.requestId,
    sessionId: 'main',
    at: 1_700_000_000_000,
    title: '3D 空间实验',
    question: '正方体展开图',
    answer: input.answer,
    recording: false,
    outcome,
    hint: input.usedHint ? 'assisted' : 'independent',
    feedback,
    selection: { kind: 'passage', bookId: 'b1', lessonId: 'l1', indexSha256: 'a'.repeat(64) },
  }
}

const SIX_CELL_NET = [
  { id: 'base', row: 1, col: 1, label: '底' },
  { id: 'top', row: 0, col: 1, label: '上' },
  { id: 'bottom', row: 2, col: 1, label: '下' },
  { id: 'left', row: 1, col: 0, label: '左' },
  { id: 'right', row: 1, col: 2, label: '右' },
  { id: 'far', row: 1, col: 3, label: '远' },
]

const FIVE_CELL_NET = SIX_CELL_NET.slice(0, 5)

const SCENE_PROPS = [
  { id: 'a', shape: 'apple' as const, label: 'apple', slot: 0, speakText: 'An apple', speakLanguage: 'en' as const },
  { id: 'c', shape: 'chair' as const, label: 'chair', slot: 1, speakText: 'A chair', speakLanguage: 'en' as const },
]

function mockSpeech() {
  const speak = vi.fn(), cancel = vi.fn()
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    constructor(public text: string) {}
  })
  vi.stubGlobal('speechSynthesis', { speak, cancel, getVoices: () => [] })
  return { speak, cancel }
}

describe('Lab3dCard client interactions', () => {
  it('reads demo objects with Host or browser speech, respects main audio and cancels on interruption and unmount', async () => {
    const browser = mockSpeech()
    const synthesizeSpeech = vi.fn(async () => ({ mode: 'browser' as const }))
    const meta: Study3dLabMeta = { kind: 'study-3d-lab', title: 'Room', mode: 'demo', spec: { engine: 'scene-diorama', scene: 'room', props: SCENE_PROPS } }
    const view = render(<Lab3dCard callId="scene-demo" block={toolResult('scene-demo', meta)} t={t} synthesizeSpeech={synthesizeSpeech} />)
    const mainAudio = {}
    setStudyAudio(mainAudio, true)
    fireEvent.click(screen.getByRole('button', { name: 'apple' }))
    expect(synthesizeSpeech).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'apple' }).getAttribute('aria-pressed')).toBe('true')
    setStudyAudio(mainAudio, false)
    fireEvent.click(screen.getByRole('button', { name: 'apple' }))
    await waitFor(() => expect(browser.speak).toHaveBeenCalledTimes(1))
    expect(synthesizeSpeech).toHaveBeenCalledWith({ text: 'An apple', language: 'en', rate: 1 }, expect.any(AbortSignal))
    expect(browser.speak.mock.calls[0]![0]).toMatchObject({ text: 'An apple', lang: 'en-US' })
    setStudyAudio(mainAudio, true, true)
    expect(browser.cancel).toHaveBeenCalledTimes(1)
    setStudyAudio(mainAudio, false)
    fireEvent.click(screen.getByRole('button', { name: 'chair' }))
    await waitFor(() => expect(browser.speak).toHaveBeenCalledTimes(2))
    const signal = synthesizeSpeech.mock.calls[1]![1]
    view.unmount()
    expect(signal.aborted).toBe(true)
    expect(browser.cancel).toHaveBeenCalledTimes(2)
  })

  it('uses browser speech and object labels when no speech provider or custom reading is supplied', async () => {
    const browser = mockSpeech()
    const meta: Study3dLabMeta = { kind: 'study-3d-lab', title: 'Park', mode: 'demo', spec: { engine: 'scene-diorama', scene: 'park', props: SCENE_PROPS.map(({ speakText: _text, speakLanguage: _language, ...prop }) => prop) } }
    render(<Lab3dCard callId="scene-browser" block={toolResult('scene-browser', meta)} t={t} />)
    fireEvent.click(screen.getByRole('button', { name: 'chair' }))
    await waitFor(() => expect(browser.speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'chair' })))
  })

  it('selects treasure silently, reads only the public clue, and records hint usage with the selection', async () => {
    const browser = mockSpeech()
    const spec = publicLab3dSpec({ engine: 'scene-diorama', scene: 'shop', props: SCENE_PROPS, challenge: { kind: 'find-item', prompt: 'Find the fruit', speakText: 'Find the round fruit', speakLanguage: 'en', targetPropId: 'a' } }, 'challenge')
    const meta: Study3dLabMeta = { kind: 'study-3d-lab', title: 'Treasure', mode: 'challenge', spec }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', 'Found it'))
    render(<Lab3dCard callId="scene-find" block={toolResult('scene-find', meta)} t={t} recordPractice={recordPractice} />)
    expect(spec).not.toHaveProperty('challenge.targetPropId')
    expect((screen.getByRole('button', { name: zh.lab3dSubmit }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'apple' }))
    expect(browser.speak).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dListenClue }))
    await waitFor(() => expect(browser.speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'Find the round fruit' })))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dActivate }))
    expect(screen.getByRole('button', { name: 'apple' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dHint }))
    expect(screen.getByText(zh.lab3dSceneHint)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))
    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(recordPractice.mock.calls[0]![0]).toMatchObject({ usedHint: true, answer: JSON.stringify({ kind: 'scene-pick', propId: 'a' }) })
    expect((screen.getByRole('button', { name: 'chair' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('lights imagery in order with current clues, undo, reset, duplicate guards and Host-confirmed celebration', async () => {
    const spec = publicLab3dSpec({ engine: 'scene-diorama', scene: 'poem-landscape', props: SCENE_PROPS, challenge: { kind: 'light-imagery', clues: ['第一句线索', '第二句线索'], targetOrder: ['c', 'a'] } }, 'challenge')
    const meta: Study3dLabMeta = { kind: 'study-3d-lab', title: 'Imagery', mode: 'challenge', spec }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', 'All images match'))
    render(<Lab3dCard callId="scene-imagery" block={toolResult('scene-imagery', meta)} t={t} recordPractice={recordPractice} />)
    expect(screen.getByText('第一句线索')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'apple' }))
    expect(screen.getByText('第二句线索')).toBeTruthy()
    expect(screen.getByText(zh.lab3dImageryLit.replace('{n}', '1'))).toBeTruthy()
    expect((screen.getByRole('button', { name: 'apple' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: zh.lab3dSubmit }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSceneUndo }))
    expect(screen.getByText('第一句线索')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'apple' }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'apple' }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSceneReset }))
    expect(screen.getByText('第一句线索')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'chair' }))
    fireEvent.click(screen.getByRole('button', { name: 'apple' }))
    expect(screen.queryByText(zh.lab3dSceneCelebration)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))
    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(JSON.parse(recordPractice.mock.calls[0]![0].answer)).toEqual({ kind: 'scene-sequence', propIds: ['c', 'a'] })
    expect(screen.getByText(zh.lab3dSceneCelebration)).toBeTruthy()
    expect((screen.getByRole('button', { name: zh.lab3dSceneUndo }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('keeps balance-scale interaction available in flat mode and submits a pool index once', async () => {
    const spec = publicLab3dSpec({ engine: 'balance-scale', leftWeights: [4], rightWeights: [], availableWeights: [2, 2], challenge: { kind: 'balance-weights', targetSide: 'right' } }, 'challenge')
    const meta: Study3dLabMeta = { kind: 'study-3d-lab', title: '配平天平', mode: 'challenge', spec }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', '两边一样重'))
    render(<Lab3dCard callId="lab-balance" block={toolResult('lab-balance', meta)} t={t} recordPractice={recordPractice} />)
    expect(screen.getByRole('img', { name: zh.lab3dBalance })).toBeTruthy()
    const first = screen.getByRole('button', { name: zh.lab3dAddWeight.replace('{n}', '2').replace('{i}', '1') })
    const second = screen.getByRole('button', { name: zh.lab3dAddWeight.replace('{n}', '2').replace('{i}', '2') })
    fireEvent.click(first)
    expect((first as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(second)
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))
    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(lab3dSubmissionSchema.parse(JSON.parse(recordPractice.mock.calls[0]![0].answer))).toEqual({ kind: 'balance-weights', addedWeights: [2, 2] })
  })

  it('accepts fraction input for a hidden-value equation without rendering its solution', async () => {
    const spec = publicLab3dSpec({ engine: 'balance-scale', leftWeights: [2], rightWeights: [12], unknown: { side: 'left', count: 2, value: 5 }, challenge: { kind: 'solve-unknown' } }, 'challenge')
    expect(spec).not.toHaveProperty('unknown.value')
    const meta: Study3dLabMeta = { kind: 'study-3d-lab', title: '求未知数', mode: 'challenge', spec }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', '天平平衡'))
    render(<Lab3dCard callId="lab-equation" block={toolResult('lab-equation', meta)} t={t} recordPractice={recordPractice} />)
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dHint }))
    expect(screen.getByText(zh.lab3dEquationHint)).toBeTruthy()
    expect(screen.getByRole('button', { name: zh.lab3dCancelConstants })).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: zh.lab3dUnknownValue.replace('{symbol}', 'x') }), { target: { value: '10/2' } })
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))
    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(recordPractice.mock.calls[0]![0].usedHint).toBe(true)
    expect(JSON.parse(recordPractice.mock.calls[0]![0].answer)).toEqual({ kind: 'solve-unknown', value: 5 })
    expect(screen.queryByText('5')).toBeNull()
  })

  it('runs box-fill demo controls and submits the remaining block count in flat mode', async () => {
    const demoSpec = publicLab3dSpec({ engine: 'volume-container', variant: 'fill-box', dimensions: [3, 2, 2] }, 'demo')
    const demoMeta: Study3dLabMeta = { kind: 'study-3d-lab', title: '铺块演示', mode: 'demo', spec: demoSpec }
    const demo = render(<Lab3dCard callId="lab-box-demo" block={toolResult('lab-box-demo', demoMeta)} t={t} />)
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dFillLayer }))
    expect(screen.getByText(zh.lab3dCount.replace('{n}', '6'))).toBeTruthy()
    demo.unmount()

    const spec = publicLab3dSpec({ engine: 'volume-container', variant: 'fill-box', dimensions: [3, 2, 2], prefilledCount: 4, challenge: { kind: 'box-remaining-blocks' } }, 'challenge')
    const meta: Study3dLabMeta = { kind: 'study-3d-lab', title: '还差几块', mode: 'challenge', spec }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', '铺满了'))
    render(<Lab3dCard callId="lab-box-answer" block={toolResult('lab-box-answer', meta)} t={t} recordPractice={recordPractice} />)
    fireEvent.change(screen.getByRole('textbox', { name: zh.lab3dVolumeAnswer }), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))
    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(JSON.parse(recordPractice.mock.calls[0]![0].answer)).toEqual({ kind: 'volume-answer', value: 8 })
  })

  it('pours three times in the cone-cylinder demonstration and submits volume fractions', async () => {
    const demoSpec = publicLab3dSpec({ engine: 'volume-container', variant: 'cone-cylinder', radius: 2, height: 6 }, 'demo')
    const demoMeta: Study3dLabMeta = { kind: 'study-3d-lab', title: '倒水演示', mode: 'demo', spec: demoSpec }
    render(<Lab3dCard callId="lab-pour" block={toolResult('lab-pour', demoMeta)} t={t} />)
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dPourFirst }))
    expect(screen.getByText(zh.lab3dPours.replace('{n}', '1'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dPourSecond }))
    expect(screen.getByText(zh.lab3dPours.replace('{n}', '2'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dPourThird }))
    expect(screen.getByText(zh.lab3dPours.replace('{n}', '3'))).toBeTruthy()
    cleanup()

    const spec = publicLab3dSpec({ engine: 'volume-container', variant: 'cone-cylinder', radius: 2, height: 6, cylinderVolume: 30, challenge: { kind: 'cone-volume' } }, 'challenge')
    const meta: Study3dLabMeta = { kind: 'study-3d-lab', title: '圆锥体积', mode: 'challenge', spec }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', '正确'))
    render(<Lab3dCard callId="lab-cone" block={toolResult('lab-cone', meta)} t={t} recordPractice={recordPractice} />)
    fireEvent.change(screen.getByRole('textbox', { name: zh.lab3dVolumeAnswer }), { target: { value: '30/3' } })
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))
    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(JSON.parse(recordPractice.mock.calls[0]![0].answer)).toEqual({ kind: 'volume-answer', value: 10 })
  })

  it('renders cube-net demo mode with flat fallback and fold controls', () => {
    const meta: Study3dLabMeta = {
      kind: 'study-3d-lab',
      title: '正方体展开演示',
      mode: 'demo',
      spec: { engine: 'cube-net', cells: SIX_CELL_NET, baseCellId: 'base' },
    }
    render(<Lab3dCard callId="lab-demo" block={toolResult('lab-demo', meta)} t={t} />)
    expect(screen.getByRole('region', { name: '正方体展开演示' })).toBeTruthy()
    expect(screen.getByText(zh.lab3dFallback)).toBeTruthy()
    const leftFace = screen.getByRole('button', { name: zh.lab3dFace.replace('{label}', '左') })
    fireEvent.click(leftFace)
    expect(leftFace.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dFullFold }))
    expect(screen.getByText(zh.lab3dFoldValue.replace('{n}', '90'))).toBeTruthy()
  })

  it('submits opposite-face challenge with independent or assisted hint flag', async () => {
    const meta: Study3dLabMeta = {
      kind: 'study-3d-lab',
      title: '找相对面',
      mode: 'challenge',
      spec: {
        engine: 'cube-net',
        cells: SIX_CELL_NET,
        baseCellId: 'base',
        challenge: { kind: 'opposite-face', targetCellId: 'base' },
      },
    }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', '答对了，远与底相对'))
    const onLocalCorrect = vi.fn()
    render(<Lab3dCard callId="lab-opp" block={toolResult('lab-opp', meta)} t={t} recordPractice={recordPractice} onLocalCorrect={onLocalCorrect} />)

    const halfFold = screen.getByRole('button', { name: zh.lab3dHalfFold }) as HTMLButtonElement
    expect(halfFold.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: zh.lab3dFace.replace('{label}', '远') }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))

    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    const firstCall = recordPractice.mock.calls[0]![0]
    expect(firstCall.source).toEqual({ kind: 'lab3d', callId: 'lab-opp' })
    expect(firstCall.usedHint).toBe(false)
    expect(lab3dSubmissionSchema.parse(JSON.parse(firstCall.answer))).toEqual({ kind: 'opposite-face', selectedCellId: 'far' })
    expect(onLocalCorrect).toHaveBeenCalledOnce()

    cleanup()
    const recordAssisted = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', '借助半折提示找到相对面'))
    render(<Lab3dCard callId="lab-opp-2" block={toolResult('lab-opp-2', meta)} t={t} recordPractice={recordAssisted} />)
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dHint }))
    expect((screen.getByRole('button', { name: zh.lab3dHalfFold }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dFace.replace('{label}', '远') }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))

    await waitFor(() => expect(recordAssisted).toHaveBeenCalledTimes(1))
    expect(recordAssisted.mock.calls[0]![0].usedHint).toBe(true)
  })

  it('submits complete-net challenge from an adjacent empty cell', async () => {
    const meta: Study3dLabMeta = {
      kind: 'study-3d-lab',
      title: '补全第六个面',
      mode: 'challenge',
      spec: {
        engine: 'cube-net',
        cells: FIVE_CELL_NET,
        baseCellId: 'base',
        challenge: { kind: 'complete-net' },
      },
    }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', '成功封口'))
    render(<Lab3dCard callId="lab-complete" block={toolResult('lab-complete', meta)} t={t} recordPractice={recordPractice} />)

    fireEvent.click(screen.getByRole('button', { name: zh.lab3dEmpty.replace('{row}', '1').replace('{col}', '3') }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))

    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(lab3dSubmissionSchema.parse(JSON.parse(recordPractice.mock.calls[0]![0].answer))).toEqual({
      kind: 'complete-net',
      row: 1,
      col: 3,
    })
  })

  it('builds voxels with gravity guard, records attempts, and escalates misses to tutor', async () => {
    const publicSpec = publicLab3dSpec({
      engine: 'voxel-views',
      gridSize: 2,
      voxels: [[0, 0, 0], [0, 1, 0]],
      requireGravity: true,
      challenge: { kind: 'build-from-views', exactCount: 2, requireGravity: true },
    }, 'challenge')
    const meta: Study3dLabMeta = {
      kind: 'study-3d-lab',
      title: '按三视图搭积木',
      mode: 'challenge',
      spec: publicSpec,
    }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'incorrect', '左视图还差一格'))
    const submitToTutor = vi.fn(async () => {})
    render(<Lab3dCard callId="lab-voxel" block={toolResult('lab-voxel', meta)} t={t} recordPractice={recordPractice} submitToTutor={submitToTutor} />)

    // Attempting to place on layer 2 without lower support triggers support notice.
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dLayer.replace('{n}', '2') }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dVoxel.replace('{x}', '0').replace('{y}', '1').replace('{z}', '0') }))
    expect(screen.getByText(zh.lab3dSupportNotice)).toBeTruthy()

    // Place bottom block first, then submit.
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dLayer.replace('{n}', '1') }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dVoxel.replace('{x}', '0').replace('{y}', '0').replace('{z}', '0') }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))

    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(lab3dSubmissionSchema.parse(JSON.parse(recordPractice.mock.calls[0]![0].answer))).toEqual({
      kind: 'build-from-views',
      voxels: [[0, 0, 0]],
    })
    expect(screen.getByText('左视图还差一格')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: zh.lab3dAskTutor }))
    await waitFor(() => expect(submitToTutor).toHaveBeenCalledTimes(1))
    expect(submitToTutor.mock.calls[0]![0].source.kind).toBe('aid')
    expect(screen.getByText(zh.lab3dSent)).toBeTruthy()
  })

  it('locks the challenged orthographic direction in draw-projection and submits the painted grid', async () => {
    const publicSpec = publicLab3dSpec({
      engine: 'voxel-views',
      gridSize: 2,
      voxels: [[0, 0, 0], [1, 0, 0]],
      requireGravity: true,
      challenge: { kind: 'draw-projection', view: 'front' },
    }, 'challenge')
    const meta: Study3dLabMeta = {
      kind: 'study-3d-lab',
      title: '画前面轮廓',
      mode: 'challenge',
      spec: publicSpec,
    }
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => attemptResult(input, 'correct', '轮廓完全一致'))
    render(<Lab3dCard callId="lab-draw" block={toolResult('lab-draw', meta)} t={t} recordPractice={recordPractice} />)

    expect((screen.getByRole('button', { name: zh.lab3dFront }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dProjectionCell.replace('{row}', '2').replace('{col}', '1') }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dProjectionCell.replace('{row}', '2').replace('{col}', '2') }))
    fireEvent.click(screen.getByRole('button', { name: zh.lab3dSubmit }))

    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(lab3dSubmissionSchema.parse(JSON.parse(recordPractice.mock.calls[0]![0].answer))).toEqual({
      kind: 'draw-projection',
      grid: [[false, false], [true, true]],
    })
  })

  it('handles aid-slot activation and cleanup cleanly across multiple cards without WebGL', () => {
    const metaA: Study3dLabMeta = {
      kind: 'study-3d-lab',
      title: '卡片 A',
      mode: 'demo',
      spec: { engine: 'cube-net', cells: SIX_CELL_NET, baseCellId: 'base' },
    }
    const metaB: Study3dLabMeta = {
      kind: 'study-3d-lab',
      title: '卡片 B',
      mode: 'demo',
      spec: { engine: 'cube-net', cells: SIX_CELL_NET, baseCellId: 'base' },
    }
    const view = render(<>
      <Lab3dCard callId="lab-a" block={toolResult('lab-a', metaA)} t={t} />
      <Lab3dCard callId="lab-b" block={toolResult('lab-b', metaB)} t={t} />
    </>)
    const activateButtons = screen.getAllByRole('button', { name: zh.lab3dActivate })
    expect(activateButtons).toHaveLength(2)
    fireEvent.click(activateButtons[0]!)
    fireEvent.click(activateButtons[1]!)
    expect(webglSlots.getActiveCount()).toBeLessThanOrEqual(1)
    view.unmount()
    expect(webglSlots.activeId('aid')).toBeUndefined()
  })
})
