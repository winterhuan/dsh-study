/** Lightweight DOM-only practice play skins that scaffold phonics and radical assembly without Three.js. */
import { useEffect, useMemo, useState } from 'react'
import { isPhonicsPhrase, splitEnglishPhonics } from '../vocabulary/phonics.ts'
import type { Translate } from './locales.ts'
import css from './practice-play-skins.module.css'

/** Structured left/right component decomposition and a child-friendly meaning clue for one character. */
interface RadicalParts {
  left: string
  right: string
  clue: string
}

/** High-frequency primary-school compound characters with deterministic radical decompositions. */
const RADICAL_PARTS: Record<string, RadicalParts> = {
  清: { left: '氵', right: '青', clue: '三点水，和水有关，清澈见底' },
  晴: { left: '日', right: '青', clue: '有太阳，天气晴朗' },
  请: { left: '讠', right: '青', clue: '用语言请人帮忙' },
  情: { left: '忄', right: '青', clue: '心里的感受' },
  河: { left: '氵', right: '可', clue: '水流成河' },
  海: { left: '氵', right: '每', clue: '很大的一片水' },
  江: { left: '氵', right: '工', clue: '长长的大河' },
  湖: { left: '氵', right: '胡', clue: '一大片安静的水' },
  明: { left: '日', right: '月', clue: '太阳和月亮都很亮' },
  早: { left: '日', right: '十', clue: '太阳刚从地平线升起' },
  时: { left: '日', right: '寸', clue: '时间一天天走过' },
  星: { left: '日', right: '生', clue: '夜里天上发光的小点' },
  休: { left: '亻', right: '木', clue: '人靠着树休息' },
  林: { left: '木', right: '木', clue: '两棵树在一起' },
  森: { left: '木', right: '林', clue: '三棵树聚在一起' },
  树: { left: '木', right: '对', clue: '高高的树木' },
  桥: { left: '木', right: '乔', clue: '架在水上的木桥' },
  花: { left: '艹', right: '化', clue: '草地上开放的花朵' },
  草: { left: '艹', right: '早', clue: '绿绿的小草' },
  蓝: { left: '艹', right: '监', clue: '天空和大海的颜色' },
  语: { left: '讠', right: '吾', clue: '说出来的话' },
  说: { left: '讠', right: '兑', clue: '用嘴表达' },
  读: { left: '讠', right: '卖', clue: '看着字念出来' },
  话: { left: '讠', right: '舌', clue: '嘴巴里说出的话' },
  字: { left: '宀', right: '子', clue: '屋檐下认字' },
  家: { left: '宀', right: '豕', clue: '温暖的屋子' },
  安: { left: '宀', right: '女', clue: '平平安安' },
  写: { left: '冖', right: '与', clue: '拿起笔写字' },
  想: { left: '相', right: '心', clue: '心里在思考' },
  思: { left: '田', right: '心', clue: '用心想事情' },
  忘: { left: '亡', right: '心', clue: '不小心忘记了' },
  听: { left: '口', right: '斤', clue: '用耳朵听声音' },
  唱: { left: '口', right: '昌', clue: '开口唱歌' },
  吃: { left: '口', right: '乞', clue: '嘴巴吃东西' },
  喝: { left: '口', right: '曷', clue: '嘴巴喝水' },
  跑: { left: '⻊', right: '包', clue: '迈开腿跑步' },
  跳: { left: '⻊', right: '兆', clue: '双脚蹦起来' },
  路: { left: '⻊', right: '各', clue: '脚下走的路' },
  打: { left: '扌', right: '丁', clue: '用手敲打' },
  拍: { left: '扌', right: '白', clue: '用手轻轻拍' },
  拉: { left: '扌', right: '立', clue: '用手拉一拉' },
  找: { left: '扌', right: '戈', clue: '用手寻找' },
  抱: { left: '扌', right: '包', clue: '用手抱住' },
  把: { left: '扌', right: '巴', clue: '用手握住' },
  眼: { left: '目', right: '艮', clue: '用眼睛看世界' },
  睛: { left: '目', right: '青', clue: '眼睛亮晶晶' },
  红: { left: '纟', right: '工', clue: '像红领巾一样的颜色' },
  绿: { left: '纟', right: '录', clue: '小草和树叶的颜色' },
  纸: { left: '纟', right: '氏', clue: '薄薄的一张纸' },
  给: { left: '纟', right: '合', clue: '把东西交给别人' },
  练: { left: '纟', right: '东', clue: '认真练习' },
  级: { left: '纟', right: '及', clue: '一步一步升级' },
  地: { left: '土', right: '也', clue: '脚下的大地' },
  城: { left: '土', right: '成', clue: '高高的城墙' },
  块: { left: '土', right: '夬', clue: '一小块泥土' },
  园: { left: '囗', right: '元', clue: '围起来的花园' },
  国: { left: '囗', right: '玉', clue: '我们的国家' },
  回: { left: '囗', right: '口', clue: '绕一圈回来' },
  妈: { left: '女', right: '马', clue: '亲爱的妈妈' },
  姐: { left: '女', right: '且', clue: '姐姐' },
  妹: { left: '女', right: '未', clue: '妹妹' },
  他: { left: '亻', right: '也', clue: '男孩子的他' },
  们: { left: '亻', right: '门', clue: '我们大家一起' },
  你: { left: '亻', right: '尔', clue: '对面的你' },
  做: { left: '亻', right: '故', clue: '动手做事情' },
  作: { left: '亻', right: '乍', clue: '认真做作业' },
  住: { left: '亻', right: '主', clue: '住在房子里' },
  体: { left: '亻', right: '本', clue: '锻炼身体' },
  雪: { left: '雨', right: '彐', clue: '天上飘下的雪花' },
  雷: { left: '雨', right: '田', clue: '轰隆隆的雷声' },
  空: { left: '穴', right: '工', clue: '蓝蓝的天空' },
  笔: { left: '⺮', right: '毛', clue: '竹竿和毛笔' },
  笑: { left: '⺮', right: '夭', clue: '开心地笑' },
  答: { left: '⺮', right: '合', clue: '回答问题' },
}

const PHONICS_DISTRACTORS = ['ee', 'ea', 'oo', 'ai', 'oa', 'ar', 'or', 'sh', 'th', 'ch', 'igh', 'ay'] as const
const RADICAL_DISTRACTOR_POOL = ['氵', '讠', '忄', '日', '目', '亻', '扌', '木', '口', '女', '纟', '土', '⻊', '宀', '艹', '雨', '心', '火', '王', '石'] as const

function stableHash(input: string): number {
  let hash = 2166136261
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function stableShuffle<T>(items: readonly T[], seedOf: (item: T, index: number) => string): T[] {
  return items
    .map((item, index) => ({ item, index, order: stableHash(seedOf(item, index)) }))
    .sort((left, right) => left.order - right.order || left.index - right.index)
    .map(entry => entry.item)
}

/** One draggable phonics syllable block shown in the train-track builder. */
interface PhonicsTile {
  id: string
  text: string
}

function buildPhonicsTiles(term: string, itemId: string): PhonicsTile[] {
  const chunks = splitEnglishPhonics(term.trim())
  const target = chunks.map((chunk, index) => ({ id: `target-${index}`, text: chunk.text }))
  const used = new Set(target.map(tile => tile.text.toLowerCase()))
  const pool = PHONICS_DISTRACTORS.filter(text => !used.has(text))
  const offset = pool.length > 0 ? stableHash(`${itemId}:distractor`) % pool.length : 0
  const distractors: PhonicsTile[] = []
  for (let step = 0; distractors.length < 2 && step < pool.length; step += 1) {
    const text = pool[(offset + step) % pool.length]!
    if (used.has(text)) continue
    used.add(text)
    distractors.push({ id: `distractor-${distractors.length}`, text })
  }
  return stableShuffle([...target, ...distractors], tile => `${itemId}:${tile.id}:${tile.text}`)
}

/** Props for the English phonics syllable-track builder. */
export interface PhonicsTrackBuilderProps {
  /** Stable practice item identity used to seed deterministic tile ordering. */
  itemId: string
  /** Target English word or short phrase to assemble from phonics chunks. */
  term: string
  /** Called when the learner expands the scaffold, so the runner can mark the attempt as assisted. */
  onUseScaffold(): void
  /** Receives the currently assembled syllable text after every tile change. */
  onChangeDraft(value: string): void
  /** Optional lightweight pronunciation hook for a clicked chunk. */
  onSpeakChunk?(text: string): void
  /** Localized copy lookup. */
  t: Translate
}

/**
 * Determine whether an English spelling target can be scaffolded with the syllable track.
 * @param term - Candidate target word or phrase.
 * @returns True when the term is a bounded English phonics phrase with at least one letter chunk.
 */
export function canUsePhonicsTrack(term: string): boolean {
  const clean = term.trim()
  return isPhonicsPhrase(clean) && splitEnglishPhonics(clean).some(chunk => /[A-Za-z]/u.test(chunk.text))
}

/**
 * Render a collapsed-by-default phonics syllable track where learners assemble chunks into train carriages.
 * @param props - Target term, deterministic item id, scaffold/draft callbacks and localized copy.
 * @returns Accessible DOM-only play skin with no Three.js dependency.
 */
export function PhonicsTrackBuilder({ itemId, term, onUseScaffold, onChangeDraft, onSpeakChunk, t }: PhonicsTrackBuilderProps) {
  const [expanded, setExpanded] = useState(false)
  const [track, setTrack] = useState<PhonicsTile[]>([])
  const tiles = useMemo(() => buildPhonicsTiles(term, itemId), [term, itemId])

  useEffect(() => {
    setExpanded(false)
    setTrack([])
  }, [itemId, term])

  const usedIds = new Set(track.map(tile => tile.id))

  function toggleExpanded(): void {
    if (!expanded) onUseScaffold()
    setExpanded(!expanded)
  }

  function addTile(tile: PhonicsTile): void {
    if (usedIds.has(tile.id)) return
    const next = [...track, tile]
    setTrack(next)
    onChangeDraft(next.map(item => item.text).join(''))
    onSpeakChunk?.(tile.text)
  }

  function removeTile(tile: PhonicsTile): void {
    const next = track.filter(item => item.id !== tile.id)
    setTrack(next)
    onChangeDraft(next.map(item => item.text).join(''))
  }

  function clearTrack(): void {
    setTrack([])
    onChangeDraft('')
  }

  return <section className={css.skin} data-play-skin="phonics">
    <button type="button" className={css.toggle} aria-expanded={expanded} onClick={toggleExpanded}>
      {t(expanded ? 'phonicsTrackClose' : 'phonicsTrackOpen')}
    </button>
    {expanded && <div className={css.body}>
      <div className={css.trackRow}>
        <span className={css.trackLabel}>{t('phonicsTrackCarriages')}</span>
        <div className={css.track} role="group" aria-label={t('phonicsTrackLabel')} data-phonics-track="">
          {track.length === 0
            ? <span className={css.trackEmpty}>{t('phonicsTrackEmpty')}</span>
            : track.map(tile => <button key={tile.id} type="button" className={css.carriage} data-phonics-tile={tile.id} onClick={() => removeTile(tile)}>{tile.text}</button>)}
        </div>
        <button type="button" className={css.clear} disabled={track.length === 0} onClick={clearTrack}>{t('phonicsTrackClear')}</button>
      </div>
      <small className={css.hint}>{t('phonicsTrackRemoveHint')}</small>
      <div className={css.pool} role="group" aria-label={t('phonicsTrackPoolLabel')}>
        {tiles.filter(tile => !usedIds.has(tile.id)).map(tile => <button key={tile.id} type="button" className={css.block} data-phonics-tile={tile.id} onClick={() => addTile(tile)}>{tile.text}</button>)}
      </div>
    </div>}
  </section>
}

/** One candidate wooden radical/component block for a target character. */
interface RadicalTile {
  id: string
  part: string
}

/** One decomposable character entry with its deterministic candidate blocks. */
interface RadicalEntry {
  char: string
  index: number
  parts: RadicalParts
  tiles: RadicalTile[]
}

/** Per-character selection and solved state inside the radical workshop. */
interface RadicalCharState {
  slots: string[]
  solved: boolean
  wrongTick: number
}

function buildRadicalTiles(char: string, parts: RadicalParts, itemId: string): RadicalTile[] {
  const base: RadicalTile[] = [
    { id: 'left', part: parts.left },
    { id: 'right', part: parts.right },
  ]
  const used = new Set([parts.left, parts.right])
  const pool = RADICAL_DISTRACTOR_POOL.filter(part => !used.has(part))
  const offset = pool.length > 0 ? stableHash(`${itemId}:${char}:distractor`) % pool.length : 0
  const distractors: RadicalTile[] = []
  for (let step = 0; distractors.length < 2 && step < pool.length; step += 1) {
    const part = pool[(offset + step) % pool.length]!
    if (used.has(part)) continue
    used.add(part)
    distractors.push({ id: `distractor-${distractors.length}`, part })
  }
  return stableShuffle([...base, ...distractors], tile => `${itemId}:${char}:${tile.id}:${tile.part}`)
}

/** Props for the Chinese radical wooden-block assembly workshop. */
export interface ChineseRadicalWorkshopProps {
  /** Stable practice item identity used to seed deterministic block ordering. */
  itemId: string
  /** Target Chinese word or phrase containing at least one decomposable character. */
  term: string
  /** Called when the learner expands the scaffold, so the runner can mark the attempt as assisted. */
  onUseScaffold(): void
  /** Receives the currently assembled answer draft after each solved character. */
  onChangeDraft(value: string): void
  /** Localized copy lookup. */
  t: Translate
}

/**
 * Determine whether a Chinese dictation target contains at least one supported compound character.
 * @param term - Candidate Chinese word or phrase.
 * @returns True when at least one character exists in the built-in radical decomposition table.
 */
export function canUseRadicalWorkshop(term: string): boolean {
  return Array.from(term.trim()).some(char => Object.hasOwn(RADICAL_PARTS, char))
}

/**
 * Render a collapsed-by-default wooden-block workshop that snaps radicals into real characters.
 * @param props - Target term, deterministic item id, scaffold/draft callbacks and localized copy.
 * @returns Accessible DOM-only play skin with no Three.js dependency.
 */
export function ChineseRadicalWorkshop({ itemId, term, onUseScaffold, onChangeDraft, t }: ChineseRadicalWorkshopProps) {
  const [expanded, setExpanded] = useState(false)
  const [states, setStates] = useState<Record<number, RadicalCharState>>({})
  const [notice, setNotice] = useState<{ kind: 'wrong' | 'snap'; index: number } | undefined>(undefined)
  const chars = useMemo(() => Array.from(term.trim()), [term])
  const entries = useMemo<RadicalEntry[]>(() => chars.flatMap((char, index) => {
    const parts = RADICAL_PARTS[char]
    if (!parts) return []
    return [{ char, index, parts, tiles: buildRadicalTiles(char, parts, itemId) }]
  }), [chars, itemId])

  useEffect(() => {
    setExpanded(false)
    setStates({})
    setNotice(undefined)
  }, [itemId, term])

  function buildDraft(nextStates: Record<number, RadicalCharState>): string {
    return chars.map((char, index) => {
      if (!Object.hasOwn(RADICAL_PARTS, char)) return char
      return nextStates[index]?.solved ? char : ''
    }).join('')
  }

  function toggleExpanded(): void {
    if (!expanded) onUseScaffold()
    setExpanded(!expanded)
  }

  function removeSlot(entry: RadicalEntry, slotIndex: number): void {
    const current = states[entry.index] ?? { slots: [], solved: false, wrongTick: 0 }
    if (current.solved || slotIndex >= current.slots.length) return
    const nextSlots = current.slots.filter((_, index) => index !== slotIndex)
    setStates(prev => ({ ...prev, [entry.index]: { ...current, slots: nextSlots } }))
    setNotice(undefined)
  }

  function selectPart(entry: RadicalEntry, tile: RadicalTile): void {
    const current = states[entry.index] ?? { slots: [], solved: false, wrongTick: 0 }
    if (current.solved || current.slots.includes(tile.id)) return
    const nextSlots = [...current.slots, tile.id]
    if (nextSlots.length < 2) {
      setStates(prev => ({ ...prev, [entry.index]: { ...current, slots: nextSlots } }))
      setNotice(undefined)
      return
    }
    const tileMap = new Map(entry.tiles.map(candidate => [candidate.id, candidate]))
    const firstPart = tileMap.get(nextSlots[0]!)?.part ?? ''
    const secondPart = tileMap.get(nextSlots[1]!)?.part ?? ''
    const correct = (firstPart === entry.parts.left && secondPart === entry.parts.right)
      || (firstPart === entry.parts.right && secondPart === entry.parts.left)
    if (correct) {
      const nextStates = { ...states, [entry.index]: { slots: nextSlots, solved: true, wrongTick: current.wrongTick } }
      setStates(nextStates)
      setNotice({ kind: 'snap', index: entry.index })
      onChangeDraft(buildDraft(nextStates))
      return
    }
    const nextStates = { ...states, [entry.index]: { slots: [], solved: false, wrongTick: current.wrongTick + 1 } }
    setStates(nextStates)
    setNotice({ kind: 'wrong', index: entry.index })
  }

  return <section className={css.skin} data-play-skin="radical">
    <button type="button" className={css.toggle} aria-expanded={expanded} onClick={toggleExpanded}>
      {t(expanded ? 'radicalWorkshopClose' : 'radicalWorkshopOpen')}
    </button>
    {expanded && <div className={css.body}>
      <small className={css.hint}>{t('radicalHint')}</small>
      {entries.map(entry => {
        const state = states[entry.index] ?? { slots: [], solved: false, wrongTick: 0 }
        const used = new Set(state.slots)
        const tileMap = new Map(entry.tiles.map(tile => [tile.id, tile]))
        const slotTiles = [state.slots[0], state.slots[1]].map(id => (id ? tileMap.get(id) : undefined))
        const wrongHere = notice?.kind === 'wrong' && notice.index === entry.index
        const snapHere = notice?.kind === 'snap' && notice.index === entry.index && state.solved
        return <div key={`${entry.index}:${entry.char}`} className={css.charCard} data-radical-char={entry.char}>
          <div className={css.clue}>{t('radicalClue').replace('{clue}', entry.parts.clue)}</div>
          <div className={css.slots} role="group" aria-label={t('radicalSlotLabel').replace('{char}', entry.char)}>
            {[0, 1].map(slotIndex => {
              const tile = slotTiles[slotIndex]
              return <button
                key={slotIndex}
                type="button"
                className={css.slot + (state.solved ? ' ' + css.slotSolved : '')}
                data-radical-slot={slotIndex}
                disabled={!tile || state.solved}
                onClick={() => removeSlot(entry, slotIndex)}
              >
                {tile ? tile.part : t(slotIndex === 0 ? 'radicalSlotLeft' : 'radicalSlotRight')}
              </button>
            })}
            {state.solved && <strong className={css.snapChar} data-radical-solved={entry.char}>{entry.char}</strong>}
          </div>
          {!state.solved && <div className={css.pool} role="group" aria-label={t('radicalPoolLabel').replace('{char}', entry.char)}>
            {entry.tiles.filter(tile => !used.has(tile.id)).map(tile => <button
              key={`${tile.id}:${state.wrongTick}`}
              type="button"
              className={css.block + (wrongHere ? ' ' + css.shake : '')}
              data-radical-tile={tile.id}
              onClick={() => selectPart(entry, tile)}
            >{tile.part}</button>)}
          </div>}
          {wrongHere && <p className={css.wrong} role="status">{t('radicalWrong')}</p>}
          {snapHere && <p className={css.snap} role="status">{t('radicalSnap').replace('{char}', entry.char)}</p>}
        </div>
      })}
    </div>}
  </section>
}
