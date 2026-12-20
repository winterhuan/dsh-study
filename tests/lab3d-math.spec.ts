import { describe, expect, it } from 'vitest'
import { computeVoxelViews, evaluateCubeNetChallenge, evaluateVoxelChallenge, hasValidSupport, normalizeVoxels, validateCubeNet, type CubeNetCell } from '../src/lab3d-math.ts'
import { balanceScaleDifference, evaluateBalanceScaleChallenge, evaluateVolumeContainerChallenge, parseLab3dNumber, validateBalanceScale, validateVolumeContainer, type BalanceScaleSpec, type VolumeContainerSpec } from '../src/lab3d-math.ts'
import { balanceScaleSpecSchema, publicLab3dSpec, study3dLabMetaFrom, study3dLabSpecSchema, volumeContainerSpecSchema } from '../src/lab3d-meta.ts'
import { evaluateSceneDioramaChallenge, validateSceneDiorama, type SceneDioramaSpec } from '../src/lab3d-math.ts'
import { lab3dSubmissionSchema, sceneDioramaSpecSchema } from '../src/lab3d-meta.ts'

describe('scene-diorama validation and hidden solutions', () => {
  const props = [
    { id: 'a', shape: 'apple' as const, label: 'apple', slot: 0 },
    { id: 'c', shape: 'chair' as const, label: 'chair', slot: 7 },
  ]
  const find = { engine: 'scene-diorama' as const, scene: 'room' as const, props, challenge: { kind: 'find-item' as const, prompt: 'Find the fruit', targetPropId: 'a', speakText: 'Find the fruit', speakLanguage: 'en' as const } }
  const imagery = { ...find, scene: 'poem-landscape' as const, challenge: { kind: 'light-imagery' as const, clues: ['第一句', '第二句'], targetOrder: ['c', 'a'] } }

  it('validates both authored challenges and rejects duplicate placement and missing references', () => {
    expect(sceneDioramaSpecSchema.parse(find)).toEqual(find)
    expect(study3dLabSpecSchema.parse(imagery)).toEqual(imagery)
    for (const slot of [-1, 8, 1.5, 0]) expect(() => validateSceneDiorama({ ...find, props: [props[0]!, { ...props[1]!, slot }] })).toThrow('slot')
    expect(() => validateSceneDiorama({ props: [props[0]!, { ...props[1]!, id: 'a' }] })).toThrow('id')
    expect(() => validateSceneDiorama({ ...find, challenge: { kind: 'find-item', targetPropId: 'missing' } })).toThrow('目标')
    expect(sceneDioramaSpecSchema.safeParse({ ...find, props: [props[0]] }).success).toBe(false)
    expect(sceneDioramaSpecSchema.safeParse({ ...find, props: props.map(prop => ({ ...prop, extra: true })) }).success).toBe(false)
    expect(sceneDioramaSpecSchema.safeParse({ ...find, props: props.map(prop => ({ ...prop, shape: 'unrecognized' })) }).success).toBe(false)
  })

  it('requires two to six equally sized, distinct and existing imagery targets', () => {
    const invalid: NonNullable<SceneDioramaSpec['challenge']>[] = [
      { kind: 'light-imagery', clues: ['one'], targetOrder: ['a'] },
      { kind: 'light-imagery', clues: ['one', 'two'], targetOrder: ['a'] },
      { kind: 'light-imagery', clues: ['one', 'two'], targetOrder: ['a', 'a'] },
      { kind: 'light-imagery', clues: ['one', 'two'], targetOrder: ['a', 'missing'] },
      { kind: 'light-imagery', clues: Array<string>(7).fill('line'), targetOrder: Array<string>(7).fill('a') },
    ]
    for (const challenge of invalid) expect(() => validateSceneDiorama({ props, challenge })).toThrow()
    expect(() => publicLab3dSpec({ ...find, challenge: undefined }, 'challenge')).toThrow('challenge')
  })

  it.each(['demo', 'challenge'] as const)('strips both solution formats in %s and rejects leaked metadata', mode => {
    for (const spec of [find, imagery]) {
      const published = publicLab3dSpec(spec, mode)
      expect(published).not.toHaveProperty('challenge.targetPropId')
      expect(published).not.toHaveProperty('challenge.targetOrder')
      expect(published).toHaveProperty('props', props)
      expect(study3dLabMetaFrom({ kind: 'study-3d-lab', title: 'Scene', mode, spec: published })).toBeDefined()
      expect(study3dLabMetaFrom({ kind: 'study-3d-lab', title: 'Scene', mode, spec })).toBeUndefined()
    }
    expect(publicLab3dSpec(find, mode)).toHaveProperty('challenge.speakText', 'Find the fruit')
    expect(publicLab3dSpec(imagery, mode)).toHaveProperty('challenge.clues', ['第一句', '第二句'])
  })

  it('checks scene choices without revealing the correct object on a miss', () => {
    expect(evaluateSceneDioramaChallenge(find, { kind: 'scene-pick', propId: 'a' }).outcome).toBe('correct')
    const miss = evaluateSceneDioramaChallenge(find, { kind: 'scene-pick', propId: 'c' })
    expect(miss).toMatchObject({ outcome: 'incorrect', feedback: expect.stringContaining('chair') })
    expect(miss.feedback).not.toContain('apple')
    expect(evaluateSceneDioramaChallenge(find, { kind: 'scene-pick', propId: 'missing' }).outcome).toBe('incorrect')
    expect(() => evaluateSceneDioramaChallenge(find, { kind: 'scene-sequence', propIds: ['a'] })).toThrow('不匹配')
  })

  it('checks exact sequence, length, duplicate objects and the first incorrect step', () => {
    expect(evaluateSceneDioramaChallenge(imagery, { kind: 'scene-sequence', propIds: ['c', 'a'] }).outcome).toBe('correct')
    for (const propIds of [[], ['a', 'c'], ['c'], ['c', 'c'], ['c', 'a', 'c'], ['missing', 'a']]) {
      const miss = evaluateSceneDioramaChallenge(imagery, { kind: 'scene-sequence', propIds })
      expect(miss.outcome).toBe('incorrect')
      expect(miss.feedback).not.toContain('chair')
      expect(miss.feedback).not.toContain('apple')
    }
    expect(evaluateSceneDioramaChallenge(imagery, { kind: 'scene-sequence', propIds: ['c', 'c'] }).feedback).toContain('第 2 处')
    expect(lab3dSubmissionSchema.safeParse({ kind: 'scene-sequence', propIds: [] }).success).toBe(false)
    expect(lab3dSubmissionSchema.safeParse({ kind: 'scene-sequence', propIds: Array<string>(9).fill('a') }).success).toBe(false)
    expect(lab3dSubmissionSchema.safeParse({ kind: 'scene-pick', propId: 'a', targetPropId: 'a' }).success).toBe(false)
  })
})

describe('balance-scale deterministic physics', () => {
  const spec: BalanceScaleSpec = { leftWeights: [10], rightWeights: [3], availableWeights: [2, 2, 5, 7], challenge: { kind: 'balance-weights', targetSide: 'right', exactCount: 2 } }
  it('checks a bounded multiset instead of unlimited copies or a greedy solution', () => {
    expect(() => validateBalanceScale(spec)).not.toThrow()
    expect(evaluateBalanceScaleChallenge(spec, { kind: 'balance-weights', addedWeights: [2, 5] }).outcome).toBe('correct')
    expect(evaluateBalanceScaleChallenge(spec, { kind: 'balance-weights', addedWeights: [7] }).outcome).toBe('incorrect')
    expect(evaluateBalanceScaleChallenge(spec, { kind: 'balance-weights', addedWeights: [1, 6] }).feedback).toContain('砝码池')
    expect(evaluateBalanceScaleChallenge({ ...spec, challenge: { kind: 'balance-weights', targetSide: 'right' } }, { kind: 'balance-weights', addedWeights: [2, 2, 2, 1] }).outcome).toBe('incorrect')
    const duplicates: BalanceScaleSpec = { leftWeights: [4], rightWeights: [], availableWeights: [2, 2], challenge: { kind: 'balance-weights', targetSide: 'right' } }
    expect(evaluateBalanceScaleChallenge(duplicates, { kind: 'balance-weights', addedWeights: [2, 2] }).outcome).toBe('correct')
    expect(evaluateBalanceScaleChallenge({ ...duplicates, availableWeights: [2] }, { kind: 'balance-weights', addedWeights: [2, 2] }).outcome).toBe('incorrect')
  })
  it('rejects impossible count-constrained subsets and succeeds at the twelve-entry bound', () => {
    expect(() => validateBalanceScale({ ...spec, challenge: { kind: 'balance-weights', targetSide: 'left' } })).toThrow('子集')
    expect(() => validateBalanceScale({ ...spec, availableWeights: [2, 2] })).toThrow('子集')
    expect(() => validateBalanceScale({ ...spec, challenge: { kind: 'balance-weights', targetSide: 'right', exactCount: 1, maxCount: 0 } })).toThrow('exactCount')
    expect(() => validateBalanceScale({ ...spec, availableWeights: [] })).toThrow('砝码池')
    expect(() => validateBalanceScale({ leftWeights: [12], rightWeights: [], availableWeights: Array<number>(12).fill(1), challenge: { kind: 'balance-weights', targetSide: 'right', exactCount: 12 } })).not.toThrow()
    expect(() => validateBalanceScale({ leftWeights: [12], rightWeights: [], availableWeights: Array<number>(12).fill(1), challenge: { kind: 'balance-weights', targetSide: 'right', maxCount: 11 } })).toThrow('子集')
  })
  it.each([0, -1, NaN, Infinity, 1001])('rejects invalid mass %s in all mass locations', mass => {
    expect(() => validateBalanceScale({ leftWeights: [mass], rightWeights: [] })).toThrow()
    expect(() => validateBalanceScale({ leftWeights: [], rightWeights: [mass] })).toThrow()
    expect(() => validateBalanceScale({ leftWeights: [], rightWeights: [], availableWeights: [mass] })).toThrow()
    expect(() => balanceScaleSpecSchema.parse({ engine: 'balance-scale', leftWeights: [mass], rightWeights: [] })).toThrow()
  })
  it('enforces finite positive unknown values, count bounds and balanced reference equations', () => {
    const equation: BalanceScaleSpec = { leftWeights: [2], rightWeights: [12], unknown: { side: 'left', count: 2, value: 5 }, challenge: { kind: 'solve-unknown' } }
    expect(() => validateBalanceScale(equation)).not.toThrow()
    expect(() => validateBalanceScale({ ...equation, unknown: { side: 'left', count: 2, value: 4 } })).toThrow('初始方程')
    expect(() => validateBalanceScale({ ...equation, unknown: undefined })).toThrow('unknown')
    for (const count of [0, 7, 1.5]) expect(() => validateBalanceScale({ ...equation, unknown: { side: 'left', count, value: 5 } })).toThrow()
    for (const value of [0, NaN, Infinity, 1001]) expect(() => validateBalanceScale({ ...equation, unknown: { side: 'left', count: 2, value } })).toThrow()
    expect(() => validateBalanceScale({ leftWeights: Array<number>(11).fill(1), rightWeights: [] })).toThrow()
  })
  it.each(['left', 'right'] as const)('checks substitution with the unknown on the %s without hidden state', side => {
    const equation: BalanceScaleSpec = { leftWeights: side === 'left' ? [2] : [12], rightWeights: side === 'left' ? [12] : [2], unknown: { side, count: 2 }, challenge: { kind: 'solve-unknown' } }
    expect(evaluateBalanceScaleChallenge(equation, { kind: 'solve-unknown', value: 5 }).outcome).toBe('correct')
    expect(evaluateBalanceScaleChallenge(equation, { kind: 'solve-unknown', value: 4 }).feedback).toContain('大一点')
    expect(evaluateBalanceScaleChallenge(equation, { kind: 'solve-unknown', value: 6 }).feedback).toContain('小一点')
    expect(evaluateBalanceScaleChallenge(equation, { kind: 'solve-unknown', value: Infinity }).outcome).toBe('incorrect')
    expect(() => evaluateBalanceScaleChallenge(equation, { kind: 'balance-weights', addedWeights: [] })).toThrow('不匹配')
  })
  it('uses strict 1e-6 balance tolerance and signed physical feedback', () => {
    const decimal: BalanceScaleSpec = { leftWeights: [0.3], rightWeights: [0.1], availableWeights: [0.2], challenge: { kind: 'balance-weights', targetSide: 'right' } }
    expect(evaluateBalanceScaleChallenge(decimal, { kind: 'balance-weights', addedWeights: [0.2] }).outcome).toBe('correct')
    expect(balanceScaleDifference(spec, [2])).toBe(5)
    expect(evaluateBalanceScaleChallenge(spec, { kind: 'balance-weights', addedWeights: [2, 2] }).feedback).toContain('重 3')
    const small: BalanceScaleSpec = { leftWeights: [0.000001], rightWeights: [], availableWeights: [1], challenge: { kind: 'balance-weights', targetSide: 'right' } }
    expect(evaluateBalanceScaleChallenge(small, { kind: 'balance-weights', addedWeights: [] }).outcome).toBe('incorrect')
  })
  it('strips unknown.value in every public presentation and refuses leaked public equations', () => {
    const authored = { engine: 'balance-scale' as const, leftWeights: [2], rightWeights: [12], unknown: { side: 'left' as const, count: 2, value: 5 }, challenge: { kind: 'solve-unknown' as const } }
    for (const mode of ['demo', 'challenge'] as const) {
      const publicSpec = publicLab3dSpec(authored, mode)
      expect(publicSpec).toHaveProperty('unknown.symbol', 'x')
      expect(publicSpec).not.toHaveProperty('unknown.value')
      expect(study3dLabMetaFrom({ kind: 'study-3d-lab', title: 'Equation', mode, spec: publicSpec })).toBeDefined()
      expect(study3dLabMetaFrom({ kind: 'study-3d-lab', title: 'Equation', mode, spec: authored })).toBeUndefined()
    }
    expect(authored.unknown.value).toBe(5)
  })
})

describe('volume-container geometry', () => {
  const box: VolumeContainerSpec = { variant: 'fill-box', dimensions: [3, 2, 2], prefilledCount: 4, challenge: { kind: 'box-remaining-blocks' } }
  const cone: VolumeContainerSpec = { variant: 'cone-cylinder', radius: 2, height: 6, initialPours: 2, challenge: { kind: 'cone-pours-to-fill' } }
  it('distinguishes total blocks, remaining blocks, total pours and a third of given cylinder volume', () => {
    for (const [spec, value] of [[box, 8], [{ ...box, challenge: { kind: 'box-total-volume' } }, 12], [cone, 3], [{ ...cone, cylinderVolume: 10, challenge: { kind: 'cone-volume' } }, 10 / 3]] as const) {
      expect(evaluateVolumeContainerChallenge(spec, { kind: 'volume-answer', value }).outcome).toBe('correct')
      expect(evaluateVolumeContainerChallenge(spec, { kind: 'volume-answer', value: value + 0.001 }).outcome).toBe('incorrect')
      expect(evaluateVolumeContainerChallenge(spec, { kind: 'volume-answer', value: value + 0.00009 }).outcome).toBe('correct')
    }
    expect(evaluateVolumeContainerChallenge(cone, { kind: 'volume-answer', value: 1 }).outcome).toBe('incorrect')
    expect(evaluateVolumeContainerChallenge(box, { kind: 'volume-answer', value: NaN }).outcome).toBe('incorrect')
  })
  it('validates dimension product, initial fills and variant-specific challenge requirements', () => {
    expect(() => validateVolumeContainer({ variant: 'fill-box', dimensions: [5, 4, 3], prefilledCount: 59 })).not.toThrow()
    for (const dimensions of [[5, 5, 3], [0, 2, 2], [1.5, 2, 2], [6, 1, 1]] as const) expect(() => validateVolumeContainer({ ...box, dimensions })).toThrow()
    for (const prefilledCount of [-1, 12, 0.5]) expect(() => validateVolumeContainer({ ...box, prefilledCount })).toThrow()
    for (const initialPours of [-1, 4, 1.5]) expect(() => validateVolumeContainer({ ...cone, initialPours })).toThrow()
    for (const radius of [0, 11, Infinity]) expect(() => validateVolumeContainer({ ...cone, radius })).toThrow()
    for (const height of [0, 21, NaN]) expect(() => validateVolumeContainer({ ...cone, height })).toThrow()
    expect(() => validateVolumeContainer({ ...cone, challenge: { kind: 'cone-volume' } })).toThrow('cylinderVolume')
    expect(() => validateVolumeContainer({ ...box, challenge: { kind: 'cone-volume' } })).toThrow('box')
    expect(() => validateVolumeContainer({ ...cone, challenge: { kind: 'box-total-volume' } })).toThrow('cone')
    expect(volumeContainerSpecSchema.safeParse({ engine: 'volume-container', ...box, cylinderVolume: 3 }).success).toBe(false)
    expect(study3dLabSpecSchema.safeParse({ engine: 'volume-container', ...cone, challenge: { kind: 'cone-volume' } }).success).toBe(false)
    expect(() => validateVolumeContainer({ ...cone, cylinderVolume: Infinity })).toThrow()
    expect(() => validateVolumeContainer({ ...cone, cylinderVolume: 0 })).toThrow()
  })
  it.each([['3', 3], [' 10 / 3 ', 10 / 3], ['.5', 0.5], ['-2.5', -2.5], ['1⁄3', 1 / 3], ['', undefined], ['1/0', undefined], ['1/2/3', undefined], ['NaN', undefined], ['Infinity', undefined], ['2+3', undefined], ['1e4', undefined]])('parses %s without evaluating expressions', (text, expected) => {
    expect(parseLab3dNumber(String(text))).toBe(expected)
  })
})

function canonical(points: readonly [number, number][]): string {
  const variants = Array.from({ length: 8 }, (_, transform) => {
    const mapped = points.map(([x, y]) => {
      const values: [number, number][] = [[x, y], [x, -y], [-x, y], [-x, -y], [y, x], [y, -x], [-y, x], [-y, -x]]
      return values[transform]!
    })
    const minX = Math.min(...mapped.map(point => point[0])), minY = Math.min(...mapped.map(point => point[1]))
    return mapped.map(([x, y]) => `${x - minX},${y - minY}`).sort().join(';')
  })
  return variants.sort()[0]!
}

function hexominoes(): [number, number][][] {
  let shapes = new Map([[canonical([[0, 0]]), [[0, 0] as [number, number]]]])
  for (let size = 1; size < 6; size += 1) {
    const next = new Map<string, [number, number][]>()
    for (const points of shapes.values()) for (const [x, y] of points) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const key = `${x + dx},${y + dy}`
      if (points.some(([px, py]) => `${px},${py}` === key)) continue
      const expanded = [...points, [x + dx, y + dy] as [number, number]]
      next.set(canonical(expanded), expanded)
    }
    shapes = next
  }
  return [...shapes.values()]
}

function cells(points: readonly [number, number][]): CubeNetCell[] {
  return points.map(([col, row], index) => ({ id: `f${index}`, row, col }))
}

describe('cube-net geometry', () => {
  it('accepts exactly the eleven free cube nets among free hexominoes', () => {
    const valid = hexominoes().filter(shape => {
      try { validateCubeNet(cells(shape), 'f0'); return true } catch { return false }
    })
    expect(hexominoes()).toHaveLength(35)
    expect(valid).toHaveLength(11)
  })

  it('rejects duplicate ids, duplicate cells, missing base and disconnected shapes', () => {
    const shape = cells([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]])
    expect(() => validateCubeNet([{ ...shape[0]! }, ...shape.slice(1).map((cell, index) => index ? cell : { ...cell, id: shape[0]!.id })], 'f0')).toThrow('id')
    expect(() => validateCubeNet(shape.map(cell => ({ ...cell, row: 0, col: 0 })), 'f0')).toThrow('重叠')
    expect(() => validateCubeNet(shape, 'missing')).toThrow('底面')
    expect(() => validateCubeNet(cells([[0, 0], [1, 0], [4, 4], [4, 5], [4, 6], [4, 7]]), 'f0')).toThrow('四连通')
  })

  it('returns six exact directions and unique opposite faces', () => {
    const net = cells([[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [0, -2]])
    const result = validateCubeNet(net, 'f0')
    expect(new Set(result.folds.map(fold => fold.normal.join(','))).size).toBe(6)
    expect(result.oppositeMap).toHaveProperty('f0')
  })

  it('checks opposite-face and complete-net answers without giving away the opposite face', () => {
    const net = cells([[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [0, -2]])
    const target = 'f0', opposite = validateCubeNet(net, target).oppositeMap[target]!
    expect(evaluateCubeNetChallenge({ cells: net, baseCellId: 'f0', challenge: { kind: 'opposite-face', targetCellId: target } }, { kind: 'opposite-face', selectedCellId: opposite }).outcome).toBe('correct')
    expect(evaluateCubeNetChallenge({ cells: net, baseCellId: 'f0', challenge: { kind: 'opposite-face', targetCellId: target } }, { kind: 'opposite-face', selectedCellId: 'f1' })).toMatchObject({ outcome: 'incorrect', feedback: expect.not.stringContaining(opposite) })
    expect(evaluateCubeNetChallenge({ cells: net.slice(0, 5), baseCellId: 'f0', challenge: { kind: 'complete-net' } }, { kind: 'complete-net', row: net[5]!.row, col: net[5]!.col }).outcome).toBe('correct')
  })
})

describe('voxel geometry', () => {
  const target = [[0, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1]] as const
  const targetViews = computeVoxelViews(target, 2)

  it('normalizes duplicates and sorts by y, z, x, then computes the documented projections', () => {
    expect(normalizeVoxels([[1, 0, 0], [0, 0, 0], [1, 0, 0]], 3)).toEqual([[0, 0, 0], [1, 0, 0]])
    expect(computeVoxelViews(target, 2)).toMatchObject({
      front: [[true, true], [true, true]],
      left: [[true, true], [true, true]],
      top: [[true, true], [true, true]],
    })
    expect(() => normalizeVoxels([[3, 0, 0]], 3)).toThrow('网格内')
  })

  it('allows any matching build, while enforcing support, gravity, and count limits', () => {
    const spec = { gridSize: 2, challenge: { kind: 'build-from-views' as const, targetViews, exactCount: 6, requireGravity: true } }
    expect(evaluateVoxelChallenge(spec, { kind: 'build-from-views', voxels: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [1, 0, 0], [1, 1, 0], [1, 0, 1]] }).outcome).toBe('correct')
    expect(evaluateVoxelChallenge(spec, { kind: 'build-from-views', voxels: [[0, 1, 0]] }).feedback).toContain('悬空')
    expect(evaluateVoxelChallenge(spec, { kind: 'build-from-views', voxels: [] }).feedback).toContain('至少一块')
    expect(evaluateVoxelChallenge(spec, { kind: 'build-from-views', voxels: [[0, 0, 0]] }).feedback).toContain('数量')
    expect(hasValidSupport([[0, 0, 0], [0, 1, 0]])).toBe(true)
    expect(hasValidSupport([[0, 1, 0]])).toBe(false)
  })

  it('checks projection dimensions and target cells', () => {
    const spec = { gridSize: 2, challenge: { kind: 'draw-projection' as const, view: 'top' as const, target: targetViews.top } }
    expect(evaluateVoxelChallenge(spec, { kind: 'draw-projection', grid: targetViews.top }).outcome).toBe('correct')
    expect(evaluateVoxelChallenge(spec, { kind: 'draw-projection', grid: [[true]] }).outcome).toBe('incorrect')
  })
})
