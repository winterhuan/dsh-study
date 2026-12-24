import { useRef, useState } from 'react'
import { BoxGeometry, OrthographicCamera, Raycaster, Vector2 } from 'three'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Study3dLabMeta } from '../../../lab3d-meta.ts'
import { computeVoxelViews, type VoxelViews } from '../../../lab3d-math.ts'
import type { Translate } from '../locales.ts'
import { SCENE3D_PALETTE } from '../scene3d/materials.ts'
import { makeGroup, placeParts, type PartSpec } from '../scene3d/primitives.ts'
import { positionOrbitCamera, useLab3dStage } from './use-lab3d-stage.ts'
import css from './lab3d.module.css'

type Spec = Extract<Study3dLabMeta['spec'], { engine: 'voxel-views' }>
type Voxel = [number, number, number]
type View = 'iso' | keyof VoxelViews
interface Props {
  spec: Spec
  mode: 'demo' | 'challenge'
  active3d: boolean
  builtVoxels: Voxel[]
  drawGrid: boolean[][]
  showHints: boolean
  submitted?: boolean
  onChangeVoxels: (voxels: Voxel[]) => void
  onChangeDrawGrid: (grid: boolean[][]) => void
  onCaptureSnapshot?: (capture: (() => string | undefined) | undefined) => void
  onContextLost: () => void
  t: Translate
}

const viewKeys = { iso: 'lab3dIso', front: 'lab3dFront', left: 'lab3dLeft', top: 'lab3dTop' } as const
const BLOCK_COLORS = [SCENE3D_PALETTE.coral, SCENE3D_PALETTE.mint, SCENE3D_PALETTE.amber, SCENE3D_PALETTE.sky, SCENE3D_PALETTE.lavender]

function Projection({ grid, difference, view, t }: { grid: boolean[][]; difference?: boolean[][] | undefined; view: keyof VoxelViews; t: Translate }) {
  return <div className={css.view}>
    <span>{t(viewKeys[view])}</span>
    <svg viewBox={`0 0 ${grid.length} ${grid.length}`} role="img" aria-label={t('lab3dProjection').replace('{view}', t(viewKeys[view]))}>
      {grid.flatMap((row, y) => row.map((filled, x) => <rect key={`${x},${y}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88}
        className={`${filled ? css.viewFull : css.viewEmpty} ${difference?.[y]?.[x] ? css.viewDiff : ''}`} />))}
    </svg>
  </div>
}

/**
 * Render voxel observation, supported building and projection drawing with complete flat editors.
 * @param props - Validated public exercise, retained answer grids and scene lifecycle callbacks.
 * @returns Target views, viewing controls, optional 3D stage and accessible layer/projection grids.
 */
export function VoxelViewsScene(props: Props) {
  const { spec, mode, active3d, builtVoxels, drawGrid, showHints, submitted, t } = props
  const [view, setView] = useState<View>('iso')
  const [layer, setLayer] = useState(0)
  const [remove, setRemove] = useState(false)
  const [supportNotice, setSupportNotice] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  latest.current = props
  const building = mode === 'challenge' && spec.challenge?.kind === 'build-from-views'
  const drawing = mode === 'challenge' && spec.challenge?.kind === 'draw-projection'
  const requireGravity = spec.challenge?.kind === 'build-from-views' ? spec.challenge.requireGravity : spec.requireGravity
  const currentView = drawing && !submitted && spec.challenge?.kind === 'draw-projection' && view === spec.challenge.view ? 'iso' : view
  const stageState = useRef({ view: currentView, remove, building, requireGravity })
  stageState.current = { view: currentView, remove, building, requireGravity }
  const voxels = building ? builtVoxels : spec.voxels ?? []
  const indices = Array.from({ length: spec.gridSize }, (_, index) => index)
  const views = computeVoxelViews(builtVoxels, spec.gridSize)
  const targetViews = spec.challenge?.kind === 'build-from-views' ? spec.challenge.targetViews : undefined

  function editVoxel(x: number, y: number, z: number, removing: boolean) {
    const current = latest.current.builtVoxels
    const exists = current.some(voxel => voxel[0] === x && voxel[1] === y && voxel[2] === z)
    setSupportNotice(false)
    if (removing) {
      if (!exists) return
      latest.current.onChangeVoxels(current.filter(voxel => !(voxel[0] === x && voxel[2] === z && (stageState.current.requireGravity ? voxel[1] >= y : voxel[1] === y))))
    } else if (!exists && y < spec.gridSize) {
      if (stageState.current.requireGravity && y > 0 && !current.some(voxel => voxel[0] === x && voxel[1] === y - 1 && voxel[2] === z)) {
        setSupportNotice(true)
        return
      }
      latest.current.onChangeVoxels([...current, [x, y, z]])
    }
  }
  const edit = useRef(editVoxel)
  edit.current = editVoxel

  useLab3dStage({
    container,
    active3d,
    far: 200,
    onContextLost: () => latest.current.onContextLost(),
    onCaptureSnapshot: capture => latest.current.onCaptureSnapshot?.(capture),
    build: ({ scene, camera, resources }) => {
      const root = makeGroup(scene)
      const ortho = new OrthographicCamera(-3, 3, 3, -3, 0.1, 200)
      const raycaster = new Raycaster()
      const n = spec.gridSize
      const halfOffset = (n - 1) / 2
      const tileGeo = resources.geo(new BoxGeometry(0.98, 0.06, 0.98))
      const cubeGeo = resources.geo(new BoxGeometry(0.94, 0.94, 0.94))
      const parts: PartSpec[] = []
      for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
        parts.push({ geo: tileGeo, mat: (x + z) % 2 ? SCENE3D_PALETTE.sky : SCENE3D_PALETTE.cream, pos: [x - halfOffset, -0.08, z - halfOffset], userData: { x, y: -1, z } })
      }
      for (const [x, y, z] of voxels) {
        parts.push({ geo: cubeGeo, mat: BLOCK_COLORS[y % BLOCK_COLORS.length]!, pos: [x - halfOffset, y + 0.5, z - halfOffset], userData: { x, y, z } })
      }
      placeParts(root, resources, parts)
      return {
        onFrame: ({ orbit, width, height }) => {
          const direction = stageState.current.view
          const targetY = n / 2 - 0.25
          if (direction === 'iso') {
            camera.up.set(0, 1, 0)
            positionOrbitCamera(camera, orbit, n * 3 * Math.max(1, height / width), targetY, { azimuthOffset: 0.6 })
            camera.updateProjectionMatrix()
          } else {
            const half = (n + 1) / 2
            const aspect = width / height
            ortho.left = -half * Math.max(1, aspect)
            ortho.right = -ortho.left
            ortho.top = half * Math.max(1, 1 / aspect)
            ortho.bottom = -ortho.top
            ortho.up.set(0, direction === 'top' ? 0 : 1, direction === 'top' ? -1 : 0)
            ortho.position.set(direction === 'left' ? -20 : 0, direction === 'top' ? 20 : targetY, direction === 'front' ? 20 : 0)
            ortho.lookAt(0, direction === 'top' ? 0 : targetY, 0)
            ortho.updateProjectionMatrix()
            ortho.updateMatrixWorld(true)
            // The shared stage owns a perspective camera; copy the exact orthographic projection.
            camera.position.copy(ortho.position)
            camera.quaternion.copy(ortho.quaternion)
            camera.projectionMatrix.copy(ortho.projectionMatrix)
            camera.projectionMatrixInverse.copy(ortho.projectionMatrixInverse)
          }
        },
        onTap: (x, y) => {
          if (!stageState.current.building) return
          raycaster.setFromCamera(new Vector2(x, y), stageState.current.view === 'iso' ? camera : ortho)
          const hit = raycaster.intersectObjects(root.children)[0]
          if (!hit) return
          const { x: vx, y: vy, z: vz } = hit.object.userData
          if (typeof vx !== 'number' || typeof vy !== 'number' || typeof vz !== 'number') return
          if (stageState.current.remove && vy >= 0) edit.current(vx, vy, vz, true)
          else if (!stageState.current.remove && (vy === -1 || hit.face?.normal.y === 1)) edit.current(vx, vy + 1, vz, false)
        },
      }
    },
  }, [spec, voxels])

  return <div className={css.scene}>
    {building && spec.challenge?.kind === 'build-from-views' && <>
      <div className={css.views} role="group" aria-label={t('lab3dTargets')}>
        {(['front', 'left', 'top'] as const).map(direction => <Projection key={direction} t={t} view={direction} grid={targetViews?.[direction] ?? []}
          difference={showHints ? targetViews?.[direction].map((row, y) => row.map((cell, x) => cell !== views[direction][y]?.[x])) : undefined} />)}
      </div>
      <div className={css.toolbar}>
        <span>{t('lab3dCount').replace('{n}', String(builtVoxels.length))}</span>
        {spec.challenge.exactCount !== undefined && <span>{t('lab3dExact').replace('{n}', String(spec.challenge.exactCount))}</span>}
        {spec.challenge.maxCount !== undefined && <span>{t('lab3dMax').replace('{n}', String(spec.challenge.maxCount))}</span>}
        {requireGravity && <span>{t('lab3dGravity')}</span>}
      </div>
    </>}
    <div className={css.toolbar} role="group" aria-label={t('lab3dViews')}>
      {(['iso', 'front', 'left', 'top'] as const).map(direction => <Button key={direction} type="button" size="sm" variant={currentView === direction ? 'primary' : 'outline'} aria-pressed={currentView === direction}
        disabled={drawing && !submitted && spec.challenge?.kind === 'draw-projection' && direction === spec.challenge.view}
        title={drawing && !submitted && spec.challenge?.kind === 'draw-projection' && direction === spec.challenge.view ? t('lab3dViewLocked') : t(viewKeys[direction])}
        onClick={() => setView(direction)}>{t(viewKeys[direction])}</Button>)}
    </div>
    {active3d && <div className={css.stage} ref={container} role="img" aria-label={t('lab3dScene')} />}
    {building && <div className={css.toolbar} role="group" aria-label={t('lab3dEditMode')}>
      <Button type="button" size="sm" variant={!remove ? 'primary' : 'outline'} aria-pressed={!remove} onClick={() => setRemove(false)}>{t('lab3dPlace')}</Button>
      <Button type="button" size="sm" variant={remove ? 'primary' : 'outline'} aria-pressed={remove} onClick={() => setRemove(true)}>{t('lab3dRemove')}</Button>
      <Button type="button" size="sm" variant="outline" onClick={() => props.onChangeVoxels([])}>{t('lab3dClear')}</Button>
    </div>}
    <div className={css.columns}>
      <div className={css.editor}>
        <div className={css.toolbar} role="group" aria-label={t('lab3dLayers')}>
          {indices.map(y => <Button key={y} type="button" size="sm" variant={layer === y ? 'primary' : 'outline'} aria-pressed={layer === y} onClick={() => setLayer(y)}>{t('lab3dLayer').replace('{n}', String(y + 1))}</Button>)}
        </div>
        <div className={css.grid} role="group" aria-label={t('lab3dLayer').replace('{n}', String(layer + 1))} style={{ gridTemplateColumns: `repeat(${spec.gridSize}, minmax(0, 1fr))` }}>
          {indices.flatMap(z => indices.map(x => {
            const filled = voxels.some(voxel => voxel[0] === x && voxel[1] === layer && voxel[2] === z)
            return <button key={`${x},${z}`} type="button" className={`${css.cell} ${filled ? css.filled : ''}`} aria-pressed={filled} disabled={!building}
              aria-label={t('lab3dVoxel').replace('{x}', String(x)).replace('{y}', String(layer)).replace('{z}', String(z))}
              onClick={() => editVoxel(x, layer, z, remove)}>{filled ? t('lab3dCount').replace('{n}', '1') : t('lab3dPlus')}</button>
          }))}
        </div>
        {!building && <div className={css.grid} role="img" aria-label={t('lab3dHeight')} style={{ gridTemplateColumns: `repeat(${spec.gridSize}, minmax(0, 1fr))` }}>
          {indices.flatMap(z => indices.map(x => {
            const height = Math.max(0, ...voxels.filter(voxel => voxel[0] === x && voxel[2] === z).map(voxel => voxel[1] + 1))
            return <span className={css.cell} key={`${x},${z}`} aria-label={t('lab3dHeightCell').replace('{x}', String(x)).replace('{z}', String(z)).replace('{n}', String(height))}>{height}</span>
          }))}
        </div>}
      </div>
      {drawing && spec.challenge?.kind === 'draw-projection' && <div className={css.editor}>
        <span>{t('lab3dProjection').replace('{view}', t(viewKeys[spec.challenge.view]))}</span>
        <div className={css.grid} role="group" aria-label={t('lab3dProjection').replace('{view}', t(viewKeys[spec.challenge.view]))} style={{ gridTemplateColumns: `repeat(${spec.gridSize}, minmax(0, 1fr))` }}>
          {drawGrid.flatMap((row, y) => row.map((filled, x) => <button key={`${x},${y}`} type="button" className={`${css.cell} ${filled ? css.filled : ''}`} aria-pressed={filled}
            aria-label={t('lab3dProjectionCell').replace('{row}', String(y + 1)).replace('{col}', String(x + 1))}
            onClick={() => props.onChangeDrawGrid(drawGrid.map((line, rowIndex) => line.map((cell, colIndex) => rowIndex === y && colIndex === x ? !cell : cell)))}>{filled ? t('lab3dCount').replace('{n}', '1') : t('lab3dPlus')}</button>))}
        </div>
      </div>}
    </div>
    {supportNotice && <p role="status" className={css.notice}>{t('lab3dSupportNotice')}</p>}
  </div>
}
