/** Deterministic, dependency-free geometry and answer evaluation for the 3D lab. */

/** A square in a 2D cube net. Rows increase downward and columns increase rightward. */
export interface CubeNetCell {
  id: string
  row: number
  col: number
  label?: string | undefined
  color?: string | undefined
}

/** An integer unit vector in the folded cube's local coordinate system. */
export type CubeVector = readonly [number, number, number]

/** One face's parent hinge and folded outward normal. */
export interface CubeNetFold {
  id: string
  parentId: string | null
  hingeEdge: 'top' | 'right' | 'bottom' | 'left' | null
  normal: CubeVector
}

/** A validated net tree and the opposite face lookup for every face. */
export interface CubeNetValidation {
  folds: CubeNetFold[]
  oppositeMap: Record<string, string>
}

/** A cube-net answer checked by the Host. */
export type CubeNetSubmission =
  | { kind: 'opposite-face'; selectedCellId: string }
  | { kind: 'complete-net'; row: number; col: number }

/** A deterministic challenge result suitable for evidence storage. */
export interface Lab3dEvaluation {
  outcome: 'correct' | 'incorrect'
  feedback: string
  summaryAnswer: string
}

/** A single voxel coordinate `[x, y, z]`. */
export type Voxel = readonly [number, number, number]

/** Three orthographic occupancy projections, each indexed by row then column. */
export interface VoxelViews {
  front: boolean[][]
  left: boolean[][]
  top: boolean[][]
}

/** Known masses, optional symbolic masses and a finite pool used by the balance lab. */
export interface BalanceScaleSpec {
  engine?: 'balance-scale'
  leftWeights: readonly number[]
  rightWeights: readonly number[]
  unknown?: { side: 'left' | 'right'; count: number; value?: number | undefined; symbol?: string | undefined } | undefined
  availableWeights?: readonly number[] | undefined
  challenge?: { kind: 'balance-weights'; targetSide: 'left' | 'right'; exactCount?: number | undefined; maxCount?: number | undefined } | { kind: 'solve-unknown' } | undefined
}

/** Learner-selected masses or a numerical substitution for a symbolic mass. */
export type BalanceScaleSubmission = { kind: 'balance-weights'; addedWeights: number[] } | { kind: 'solve-unknown'; value: number }

/** Box dimensions or equal-base, equal-height cone/cylinder measurements. */
export interface VolumeContainerSpec {
  engine?: 'volume-container'
  variant: 'fill-box' | 'cone-cylinder'
  dimensions?: readonly [number, number, number] | undefined
  prefilledCount?: number | undefined
  unitLabel?: string | undefined
  radius?: number | undefined
  height?: number | undefined
  cylinderVolume?: number | undefined
  initialPours?: number | undefined
  challenge?: { kind: 'box-total-volume' | 'box-remaining-blocks' | 'cone-pours-to-fill' | 'cone-volume' } | undefined
}

const sumMasses = (weights: readonly number[]): number => weights.reduce((sum, value) => sum + value, 0)

/**
 * Compute signed left-minus-right mass, substituting an answer without needing a stored solution.
 * @param spec - Public or authored balance measurements.
 * @param addedWeights - Masses added to the challenge's target pan.
 * @param value - Optional learner substitution for every symbolic block.
 * @returns Positive for a heavier left pan, negative for a heavier right pan.
 */
export function balanceScaleDifference(spec: BalanceScaleSpec, addedWeights: readonly number[] = [], value?: number): number {
  let difference = sumMasses(spec.leftWeights) - sumMasses(spec.rightWeights)
  if (spec.unknown) difference += (spec.unknown.side === 'left' ? 1 : -1) * spec.unknown.count * (value ?? spec.unknown.value ?? 0)
  if (spec.challenge?.kind === 'balance-weights') difference += (spec.challenge.targetSide === 'left' ? 1 : -1) * sumMasses(addedWeights)
  return difference
}

/**
 * Reject invalid masses and unsolvable authored balance challenges, including count-constrained pools.
 * @param spec - Model-authored balance, including the reference value of any unknown.
 * @returns Nothing; throws when the exercise cannot be played fairly.
 */
export function validateBalanceScale(spec: BalanceScaleSpec): void {
  const validMass = (value: number): boolean => Number.isFinite(value) && value > 0 && value <= 1000
  if ([spec.leftWeights, spec.rightWeights].some(weights => weights.length > 10 || weights.some(value => !validMass(value)))) throw new Error('砝码必须是 0 到 1000 之间的有限正数，每盘最多 10 个')
  if (spec.unknown && (!['left', 'right'].includes(spec.unknown.side) || !Number.isInteger(spec.unknown.count) || spec.unknown.count < 1 || spec.unknown.count > 6 || spec.unknown.value === undefined || !validMass(spec.unknown.value))) throw new Error('未知砝码需要合法的 side、1..6 个数及正数 value')
  if (spec.availableWeights && (spec.availableWeights.length < 1 || spec.availableWeights.length > 12 || spec.availableWeights.some(value => !validMass(value)))) throw new Error('可用砝码池需要 1..12 个有限正数砝码')
  const challenge = spec.challenge
  if (challenge?.kind === 'solve-unknown') {
    if (!spec.unknown || Math.abs(balanceScaleDifference(spec)) >= 1e-6) throw new Error('求未知数挑战必须提供使初始方程平衡的 unknown.value')
  }
  if (challenge?.kind !== 'balance-weights') return
  const balanceChallenge = challenge
  if (!['left', 'right'].includes(balanceChallenge.targetSide)) throw new Error('targetSide 必须是 left 或 right')
  for (const count of [balanceChallenge.exactCount, balanceChallenge.maxCount]) if (count !== undefined && (!Number.isInteger(count) || count < 0 || count > 12)) throw new Error('砝码数量限制必须是 0..12 的整数')
  if (balanceChallenge.exactCount !== undefined && balanceChallenge.maxCount !== undefined && balanceChallenge.exactCount > balanceChallenge.maxCount) throw new Error('exactCount 不能大于 maxCount')
  const pool = spec.availableWeights
  if (!pool?.length) throw new Error('配平挑战需要非空 availableWeights')
  const initial = balanceScaleDifference(spec)
  const sign = balanceChallenge.targetSide === 'left' ? 1 : -1
  function feasible(index: number, count: number, difference: number): boolean {
    if (balanceChallenge.maxCount !== undefined && count > balanceChallenge.maxCount || balanceChallenge.exactCount !== undefined && count > balanceChallenge.exactCount) return false
    if (index === pool!.length) return (balanceChallenge.exactCount === undefined || count === balanceChallenge.exactCount) && Math.abs(difference) < 1e-6
    return feasible(index + 1, count, difference) || feasible(index + 1, count + 1, difference + sign * pool![index]!)
  }
  if (!feasible(0, 0, initial)) throw new Error('可用砝码中不存在满足数量限制的配平子集')
}

/**
 * Check a balance answer against the public equation and the pool's multiset, never a client verdict.
 * @param spec - Public equation; solving an unknown does not require its hidden reference value.
 * @param submission - Selected physical masses or a finite numeric substitution.
 * @returns Deterministic result with directional, non-combination feedback.
 */
export function evaluateBalanceScaleChallenge(spec: BalanceScaleSpec, submission: BalanceScaleSubmission): Lab3dEvaluation {
  if (!spec.challenge || spec.challenge.kind !== submission.kind) throw new Error('提交类型与挑战类型不匹配')
  const summaryAnswer = submission.kind === 'solve-unknown' ? `${spec.unknown?.symbol ?? 'x'} = ${submission.value}` : `放入砝码：${submission.addedWeights.join('、') || '0'}`
  const incorrect = (feedback: string): Lab3dEvaluation => ({ outcome: 'incorrect', feedback, summaryAnswer })
  if (submission.kind === 'balance-weights' && spec.challenge.kind === 'balance-weights') {
    const remaining = [...spec.availableWeights ?? []]
    for (const weight of submission.addedWeights) {
      const index = remaining.indexOf(weight)
      if (!Number.isFinite(weight) || weight <= 0 || index < 0) return incorrect('请只使用砝码池里的砝码，每个砝码只能放入一次。')
      remaining.splice(index, 1)
    }
    if (spec.challenge.exactCount !== undefined && submission.addedWeights.length !== spec.challenge.exactCount) return incorrect(`需要恰好放入 ${spec.challenge.exactCount} 个砝码。`)
    if (spec.challenge.maxCount !== undefined && submission.addedWeights.length > spec.challenge.maxCount) return incorrect(`最多只能放入 ${spec.challenge.maxCount} 个砝码。`)
  } else if (submission.kind === 'solve-unknown') {
    if (!spec.unknown) throw new Error('求未知数需要 unknown')
    if (!Number.isFinite(submission.value)) return incorrect('请代入一个有限数值。')
  }
  const difference = submission.kind === 'solve-unknown' ? balanceScaleDifference(spec, [], submission.value) : balanceScaleDifference(spec, submission.addedWeights)
  if (Math.abs(difference) < 1e-6) return { outcome: 'correct', feedback: '两边一样重，天平平衡了。', summaryAnswer }
  const amount = Number(Math.abs(difference).toFixed(6))
  const direction = difference > 0 ? '左边比右边重' : '左边比右边轻'
  if (submission.kind === 'solve-unknown') {
    const increase = (spec.unknown!.side === 'left') === (difference < 0)
    return incorrect(`代入 ${summaryAnswer} 时${direction} ${amount}，试试${increase ? '大' : '小'}一点的数。`)
  }
  return incorrect(`${direction} ${amount}，再调整一下砝码吧。`)
}

/**
 * Validate bounded box geometry, pour counts and mode-specific volume challenges.
 * @param spec - Authored or public volume measurements.
 * @returns Nothing; throws for incompatible challenges or invalid measurements.
 */
export function validateVolumeContainer(spec: VolumeContainerSpec): void {
  const kind = spec.challenge?.kind
  if (spec.variant === 'fill-box') {
    const dimensions = spec.dimensions
    if (!dimensions || dimensions.length !== 3 || dimensions.some(value => !Number.isInteger(value) || value < 1 || value > 5)) throw new Error('dimensions 必须是三个 1..5 的整数')
    const total = dimensions[0] * dimensions[1] * dimensions[2]
    if (total > 60) throw new Error('单位块总数不能超过 60')
    const prefilled = spec.prefilledCount ?? 0
    if (!Number.isInteger(prefilled) || prefilled < 0 || prefilled >= total) throw new Error('prefilledCount 必须是小于总体积的非负整数')
    if (kind && kind !== 'box-total-volume' && kind !== 'box-remaining-blocks') throw new Error('铺块模式需要 box 类型挑战')
    if (spec.radius !== undefined || spec.height !== undefined || spec.cylinderVolume !== undefined || spec.initialPours !== undefined) throw new Error('铺块模式不能包含圆锥参数')
  } else if (spec.variant === 'cone-cylinder') {
    if (!Number.isFinite(spec.radius) || spec.radius! < 1 || spec.radius! > 10 || !Number.isFinite(spec.height) || spec.height! < 1 || spec.height! > 20) throw new Error('圆锥半径必须是 1..10，高必须是 1..20')
    if (spec.cylinderVolume !== undefined && (!Number.isFinite(spec.cylinderVolume) || spec.cylinderVolume <= 0)) throw new Error('cylinderVolume 必须是有限正数')
    const pours = spec.initialPours ?? 0
    if (!Number.isInteger(pours) || pours < 0 || pours > 3) throw new Error('initialPours 必须是 0..3 的整数')
    if (kind && kind !== 'cone-pours-to-fill' && kind !== 'cone-volume') throw new Error('倒水模式需要 cone 类型挑战')
    if (kind === 'cone-volume' && spec.cylinderVolume === undefined) throw new Error('cone-volume 需要 cylinderVolume')
    if (spec.dimensions !== undefined || spec.prefilledCount !== undefined || spec.unitLabel !== undefined) throw new Error('倒水模式不能包含铺块参数')
  } else throw new Error('未知体积模式')
}

/**
 * Compare a numerical volume answer to exact block counts or the cone's one-third volume.
 * @param spec - Valid volume challenge measurements.
 * @param submission - Frontend-parsed integer, decimal or fraction answer.
 * @returns Deterministic verdict with an absolute tolerance of 1e-4.
 */
export function evaluateVolumeContainerChallenge(spec: VolumeContainerSpec, submission: { kind: 'volume-answer'; value: number }): Lab3dEvaluation {
  validateVolumeContainer(spec)
  if (!spec.challenge || submission.kind !== 'volume-answer') throw new Error('提交类型与挑战类型不匹配')
  let expected: number
  if (spec.variant === 'fill-box' && spec.dimensions) expected = spec.dimensions[0] * spec.dimensions[1] * spec.dimensions[2] - (spec.challenge.kind === 'box-remaining-blocks' ? spec.prefilledCount ?? 0 : 0)
  else expected = spec.challenge.kind === 'cone-volume' ? spec.cylinderVolume! / 3 : 3
  const correct = Number.isFinite(submission.value) && Math.abs(submission.value - expected) <= 1e-4
  return { outcome: correct ? 'correct' : 'incorrect', feedback: correct ? '观察和计算都正确。' : spec.variant === 'fill-box' ? '数一数每排、每层的块数，再留意题目问的是全部还是剩余。' : '比较等底等高圆锥与圆柱的容积，再检查你的计算。', summaryAnswer: `体积作答：${submission.value}` }
}

/**
 * Parse one integer, decimal or simple fraction without executing expressions.
 * @param text - Learner input; a fraction may use a slash or the fraction slash.
 * @returns Finite numeric value, or undefined for incomplete/invalid input and zero denominators.
 */
export function parseLab3dNumber(text: string): number | undefined {
  const decimal = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)'
  const match = text.trim().match(new RegExp(`^(${decimal})(?:\\s*[/⁄]\\s*(${decimal}))?$`))
  if (!match || match[2] !== undefined && Number(match[2]) === 0) return undefined
  const value = Number(match[1]) / (match[2] === undefined ? 1 : Number(match[2]))
  return Number.isFinite(value) ? value : undefined
}

/** Validate connectivity, fold a net from its base, and derive all opposite faces. */
export function validateCubeNet(cells: readonly CubeNetCell[], baseCellId: string): CubeNetValidation {
  if (cells.length !== 5 && cells.length !== 6) throw new Error('展开图必须由 5 或 6 个正方形组成')
  const byId = new Map<string, CubeNetCell>()
  const byPosition = new Map<string, CubeNetCell>()
  for (const cell of cells) {
    if (!cell.id || byId.has(cell.id)) throw new Error('展开图面片 id 必须唯一且非空')
    const key = `${cell.row},${cell.col}`
    if (byPosition.has(key)) throw new Error('展开图不能有重叠的平面格子')
    byId.set(cell.id, cell)
    byPosition.set(key, cell)
  }
  const base = byId.get(baseCellId)
  if (!base) throw new Error('找不到指定底面')

  interface Frame { u: CubeVector; v: CubeVector; normal: CubeVector }
  const frames = new Map<string, Frame>([[base.id, { u: [1, 0, 0], v: [0, 0, 1], normal: [0, -1, 0] }]])
  const folds = new Map<string, CubeNetFold>([[base.id, { id: base.id, parentId: null, hingeEdge: null, normal: [0, -1, 0] }]])
  const queue = [base]
  const directions = [
    { dr: -1, dc: 0, edge: 'top' as const, axis: 'u' as const, sign: -1 },
    { dr: 0, dc: 1, edge: 'right' as const, axis: 'v' as const, sign: 1 },
    { dr: 1, dc: 0, edge: 'bottom' as const, axis: 'u' as const, sign: 1 },
    { dr: 0, dc: -1, edge: 'left' as const, axis: 'v' as const, sign: -1 },
  ]
  const rotate = (vector: CubeVector, axis: CubeVector, sign: number): CubeVector => {
    const dot = vector[0] * axis[0] + vector[1] * axis[1] + vector[2] * axis[2]
    const cross: CubeVector = [axis[1] * vector[2] - axis[2] * vector[1], axis[2] * vector[0] - axis[0] * vector[2], axis[0] * vector[1] - axis[1] * vector[0]]
    return [axis[0] * dot + sign * cross[0], axis[1] * dot + sign * cross[1], axis[2] * dot + sign * cross[2]]
  }
  while (queue.length) {
    const parent = queue.shift()!
    const parentFrame = frames.get(parent.id)!
    for (const direction of directions) {
      const child = byPosition.get(`${parent.row + direction.dr},${parent.col + direction.dc}`)
      if (!child || folds.has(child.id)) continue
      const axis = direction.axis === 'u' ? parentFrame.u : parentFrame.v
      const frame = { u: rotate(parentFrame.u, axis, direction.sign), v: rotate(parentFrame.v, axis, direction.sign), normal: rotate(parentFrame.normal, axis, direction.sign) }
      frames.set(child.id, frame)
      folds.set(child.id, {
        id: child.id,
        parentId: parent.id,
        hingeEdge: direction.edge,
        normal: frame.normal,
      })
      queue.push(child)
    }
  }
  if (folds.size !== cells.length) throw new Error('展开图中的所有面片必须四连通')
  const byNormal = new Map<string, string>()
  for (const fold of folds.values()) {
    const key = fold.normal.join(',')
    if (byNormal.has(key)) throw new Error(`折叠后面片 ${fold.id} 与 ${byNormal.get(key)} 重合`)
    byNormal.set(key, fold.id)
  }
  if (cells.length === 6 && byNormal.size !== 6) throw new Error('六面展开图必须覆盖立方体的六个方向')
  if (cells.length === 5 && byNormal.size !== 5) throw new Error('五面展开图必须覆盖五个不同方向')
  const oppositeMap = Object.fromEntries([...folds.values()].flatMap(fold => {
    const opposite = byNormal.get(fold.normal.map(value => -value).join(','))
    return opposite ? [[fold.id, opposite]] : []
  }))
  return { folds: [...folds.values()], oppositeMap }
}

/** Return the unique opposite face for a valid six-square cube net. */
export function findCubeNetOpposite(cells: readonly CubeNetCell[], baseCellId: string, targetCellId: string): string {
  const result = validateCubeNet(cells, baseCellId)
  const opposite = result.oppositeMap[targetCellId]
  if (!opposite) throw new Error('目标面不存在相对面')
  return opposite
}

/** Check an opposite-face or five-face completion challenge without revealing the answer on a miss. */
export function evaluateCubeNetChallenge(
  spec: { cells: readonly CubeNetCell[]; baseCellId: string; challenge: { kind: 'opposite-face'; targetCellId: string } | { kind: 'complete-net' } },
  submission: CubeNetSubmission,
): Lab3dEvaluation {
  if (spec.challenge.kind === 'opposite-face' && submission.kind === 'opposite-face') {
    const expected = findCubeNetOpposite(spec.cells, spec.baseCellId, spec.challenge.targetCellId)
    const valid = submission.selectedCellId === expected
    return {
      outcome: valid ? 'correct' : 'incorrect',
      feedback: valid ? '正确，这两个面折叠后正好相对。' : '再观察折叠后的方向：它与目标面相邻，而不是相对。',
      summaryAnswer: `选择面：${submission.selectedCellId}`,
    }
  }
  if (spec.challenge.kind === 'complete-net' && submission.kind === 'complete-net') {
    const occupied = new Set(spec.cells.map(cell => `${cell.row},${cell.col}`))
    if (occupied.has(`${submission.row},${submission.col}`)) return { outcome: 'incorrect', feedback: '这个格子已经有面片，请试试相邻的空格。', summaryAnswer: `补入位置：${submission.row},${submission.col}` }
    if (!spec.cells.some(cell => Math.abs(cell.row - submission.row) + Math.abs(cell.col - submission.col) === 1)) {
      return { outcome: 'incorrect', feedback: '新面片需要沿一条边连接现有展开图。', summaryAnswer: `补入位置：${submission.row},${submission.col}` }
    }
    const completed = [...spec.cells, { id: '__submitted__', row: submission.row, col: submission.col }]
    try {
      validateCubeNet(completed, spec.baseCellId)
      return { outcome: 'correct', feedback: '补得很好，六个面可以折成一个立方体。', summaryAnswer: `补入位置：${submission.row},${submission.col}` }
    } catch (error) {
      const text = error instanceof Error ? error.message : ''
      const overlap = text.match(/面片 (.+) 与 (.+) 重合/u)
      return { outcome: 'incorrect', feedback: overlap ? `折起后新面会与「${spec.cells.find(cell => cell.id === overlap[1])?.label ?? overlap[1]}」占据同一方向，换个位置试试。` : '这个位置折起后无法封成立方体，再换一个相邻空格试试。', summaryAnswer: `补入位置：${submission.row},${submission.col}` }
    }
  }
  throw new Error('提交类型与挑战类型不匹配')
}

/** Deduplicate and sort voxel coordinates by y, then z, then x; reject invalid grid coordinates. */
export function normalizeVoxels(voxels: readonly Voxel[], gridSize: number): Voxel[] {
  if (!Number.isInteger(gridSize) || gridSize < 2 || gridSize > 5) throw new Error('gridSize 必须是 2 到 5 的整数')
  const result = new Map<string, Voxel>()
  for (const voxel of voxels) {
    if (voxel.length !== 3 || voxel.some(value => !Number.isInteger(value) || value < 0 || value >= gridSize)) throw new Error('积木坐标必须是网格内的整数')
    result.set(voxel.join(','), [voxel[0], voxel[1], voxel[2]])
  }
  return [...result.values()].sort((left, right) => left[1] - right[1] || left[2] - right[2] || left[0] - right[0])
}

/** Return whether every voxel above the floor has a supporting voxel immediately below it. */
export function hasValidSupport(voxels: readonly Voxel[]): boolean {
  const occupied = new Set(voxels.map(voxel => voxel.join(',')))
  return voxels.every(([x, y, z]) => y === 0 || occupied.has(`${x},${y - 1},${z}`))
}

/** Project voxels to front (+Z), left (-X), and top (+Y) views. Matrices are `[row][column]`: `front[gridSize - 1 - y][x]`, `left[gridSize - 1 - y][z]`, and `top[z][x]`. */
export function computeVoxelViews(voxels: readonly Voxel[], gridSize: number): VoxelViews {
  const normalized = normalizeVoxels(voxels, gridSize)
  const front = Array.from({ length: gridSize }, () => Array<boolean>(gridSize).fill(false))
  const left = Array.from({ length: gridSize }, () => Array<boolean>(gridSize).fill(false))
  const top = Array.from({ length: gridSize }, () => Array<boolean>(gridSize).fill(false))
  for (const [x, y, z] of normalized) {
    front[gridSize - 1 - y]![x] = true
    left[gridSize - 1 - y]![z] = true
    top[z]![x] = true
  }
  return { front, left, top }
}

/** Evaluate a voxel build or a single orthographic projection against a validated target. */
export function evaluateVoxelChallenge(
  spec: { gridSize: number; challenge: { kind: 'build-from-views'; targetViews: VoxelViews; exactCount?: number | undefined; maxCount?: number | undefined; requireGravity?: boolean | undefined } | { kind: 'draw-projection'; view: 'front' | 'left' | 'top'; target: boolean[][] } },
  submission: { kind: 'build-from-views'; voxels: Voxel[] } | { kind: 'draw-projection'; grid: boolean[][] },
): Lab3dEvaluation {
  if (spec.challenge.kind === 'build-from-views' && submission.kind === 'build-from-views') {
    let voxels: Voxel[]
    try { voxels = normalizeVoxels(submission.voxels, spec.gridSize) } catch { return { outcome: 'incorrect', feedback: '有积木超出网格范围，请调整后再检查。', summaryAnswer: `提交 ${submission.voxels.length} 块积木` } }
    if (!voxels.length) return { outcome: 'incorrect', feedback: '先放入至少一块积木，再观察三个方向。', summaryAnswer: '提交 0 块积木' }
    if (spec.challenge.requireGravity && !hasValidSupport(voxels)) return { outcome: 'incorrect', feedback: '有积木悬空了，请让每一层都由下方积木支撑。', summaryAnswer: `提交 ${voxels.length} 块积木` }
    if (spec.challenge.exactCount !== undefined && voxels.length !== spec.challenge.exactCount) return { outcome: 'incorrect', feedback: `积木数量还不对，目前是 ${voxels.length} 块。`, summaryAnswer: `提交 ${voxels.length} 块积木` }
    if (spec.challenge.maxCount !== undefined && voxels.length > spec.challenge.maxCount) return { outcome: 'incorrect', feedback: `积木不能超过 ${spec.challenge.maxCount} 块，目前是 ${voxels.length} 块。`, summaryAnswer: `提交 ${voxels.length} 块积木` }
    const actual = computeVoxelViews(voxels, spec.gridSize)
    const viewNames = { front: '前视图', left: '左视图', top: '俯视图' }
    for (const key of ['front', 'left', 'top'] as const) {
      if (JSON.stringify(actual[key]) !== JSON.stringify(spec.challenge.targetViews[key])) return { outcome: 'incorrect', feedback: `${viewNames[key]}还没有匹配，试着从这个方向检查轮廓。`, summaryAnswer: `提交 ${voxels.length} 块积木` }
    }
    return { outcome: 'correct', feedback: '三个方向都匹配，搭建完成。', summaryAnswer: `提交 ${voxels.length} 块积木` }
  }
  if (spec.challenge.kind === 'draw-projection' && submission.kind === 'draw-projection') {
    const grid = submission.grid
    if (grid.length !== spec.gridSize || grid.some(row => row.length !== spec.gridSize)) return { outcome: 'incorrect', feedback: `投影需要是 ${spec.gridSize} × ${spec.gridSize} 的网格。`, summaryAnswer: '提交了一个投影网格' }
    const target = spec.challenge.target
    const valid = target.length === spec.gridSize && target.every(row => row.length === spec.gridSize) && JSON.stringify(grid) === JSON.stringify(target)
    return { outcome: valid ? 'correct' : 'incorrect', feedback: valid ? '投影画对了。' : `投影还没有匹配${{ front: '前视图', left: '左视图', top: '俯视图' }[spec.challenge.view]}。`, summaryAnswer: '提交了一个投影网格' }
  }
  throw new Error('提交类型与挑战类型不匹配')
}
/** Host-owned scene objects and optional hidden treasure or imagery solution. */
export interface SceneDioramaSpec {
  /** Clickable objects; identifiers and placement slots must be unique. */
  props: readonly { id: string; slot: number; label: string }[]
  /** Authored solution, never included in public scene metadata. */
  challenge?: { kind: 'find-item'; targetPropId: string } | { kind: 'light-imagery'; clues: readonly string[]; targetOrder: readonly string[] } | undefined
}

/**
 * Validate scene placement and references without a rendering or schema dependency.
 * @param spec - Authored scene with two to eight objects and optional solution.
 * @returns Nothing; throws for duplicate slots, identifiers or invalid challenge references.
 */
export function validateSceneDiorama(spec: SceneDioramaSpec): void {
  if (spec.props.length < 2 || spec.props.length > 8) throw new Error('情境盒需要 2 到 8 个物件')
  const ids = new Set<string>(), slots = new Set<number>()
  for (const prop of spec.props) {
    if (!prop.id.trim() || ids.has(prop.id)) throw new Error('物件 id 必须唯一且非空')
    if (!Number.isInteger(prop.slot) || prop.slot < 0 || prop.slot > 7 || slots.has(prop.slot)) throw new Error('物件 slot 必须是 0 到 7 的唯一整数')
    ids.add(prop.id); slots.add(prop.slot)
  }
  const challenge = spec.challenge
  if (challenge?.kind === 'find-item' && !ids.has(challenge.targetPropId)) throw new Error('寻宝目标必须在物件列表中')
  if (challenge?.kind === 'light-imagery') {
    if (challenge.clues.length < 2 || challenge.clues.length > 6 || challenge.clues.length !== challenge.targetOrder.length) throw new Error('意象线索与目标顺序需要相同的 2 到 6 步')
    if (new Set(challenge.targetOrder).size !== challenge.targetOrder.length || challenge.targetOrder.some(id => !ids.has(id))) throw new Error('意象目标必须存在且不重复')
  }
}

/**
 * Check a scene choice or ordered imagery sequence without disclosing its solution.
 * @param spec - Host-owned, fully authored scene.
 * @param submission - Learner-selected object or sequence.
 * @returns Deterministic feedback naming only the submitted choice or first incorrect step.
 */
export function evaluateSceneDioramaChallenge(spec: SceneDioramaSpec, submission: { kind: 'scene-pick'; propId: string } | { kind: 'scene-sequence'; propIds: string[] }): Lab3dEvaluation {
  validateSceneDiorama(spec)
  const challenge = spec.challenge
  if (challenge?.kind === 'find-item' && submission.kind === 'scene-pick') {
    const prop = spec.props.find(item => item.id === submission.propId)
    const correct = prop?.id === challenge.targetPropId
    return { outcome: correct ? 'correct' : 'incorrect', feedback: correct ? '找到线索里的物件了！' : prop ? `你点的是「${prop.label}」，再听一遍线索找找别的物件吧。` : '这个物件不在情境盒里，请重新选择。', summaryAnswer: prop ? `选择「${prop.label}」` : '选择了场景外的物件' }
  }
  if (challenge?.kind === 'light-imagery' && submission.kind === 'scene-sequence') {
    const ids = submission.propIds
    const invalidStep = ids.findIndex((id, index) => !spec.props.some(prop => prop.id === id) || ids.indexOf(id) !== index || challenge.targetOrder[index] !== id)
    const correct = invalidStep < 0 && ids.length === challenge.targetOrder.length
    const step = invalidStep >= 0 ? invalidStep + 1 : Math.min(ids.length + 1, challenge.targetOrder.length)
    return { outcome: correct ? 'correct' : 'incorrect', feedback: correct ? '所有意象都按顺序点亮了！' : `第 ${step} 处意象顺序还不对，再读读这一句线索吧。`, summaryAnswer: `依次点亮 ${ids.length} 处意象` }
  }
  throw new Error('提交类型与情境盒挑战不匹配')
}

