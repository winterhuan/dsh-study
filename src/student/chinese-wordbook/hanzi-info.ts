/** Offline deterministic primary-Chinese character structure, stroke-order, look-alike and polyphone helpers. */

/** Verified offline character structure and stroke metadata; never fabricated by a model. */
export interface HanziInfo {
  char: string
  radical: string
  structure: string
  strokes: number
  strokeOrder: string
}

/** One group of visually confusable primary-school Chinese characters with a concise mnemonic. */
export interface LookalikeGroup {
  chars: readonly string[]
  tip: string
}

/** One structured polyphone pronunciation paired with its word examples. */
export interface PolyphoneReading {
  pinyin: string
  examples: string
}

const HANZI_TABLE: Readonly<Record<string, Omit<HanziInfo, 'char'>>> = {
  '明': { radical: '日', structure: '左右结构', strokes: 8, strokeOrder: '竖、横折、横、横、撇、横折钩、横、横' },
  '月': { radical: '月', structure: '独体字', strokes: 4, strokeOrder: '撇、横折钩、横、横' },
  '床': { radical: '广', structure: '半包围（左上包围）', strokes: 7, strokeOrder: '点、横、撇、横、竖、撇、捺' },
  '前': { radical: '刂', structure: '上下结构', strokes: 9, strokeOrder: '点、撇、横、竖、横折钩、横、横、竖、竖钩' },
  '光': { radical: '儿', structure: '上下结构', strokes: 6, strokeOrder: '竖、点、撇、横、撇、竖弯钩' },
  '思': { radical: '心', structure: '上下结构', strokes: 9, strokeOrder: '竖、横折、横、竖、横、点、斜钩、点、点' },
  '故': { radical: '攵', structure: '左右结构', strokes: 9, strokeOrder: '横、竖、竖、横折、横、撇、横、撇、捺' },
  '乡': { radical: '乙', structure: '独体字', strokes: 3, strokeOrder: '撇折、撇折、撇' },
  '低': { radical: '亻', structure: '左右结构', strokes: 7, strokeOrder: '撇、竖、撇、竖提、横、斜钩、点' },
  '头': { radical: '大', structure: '独体字', strokes: 5, strokeOrder: '点、点、横、撇、点' },
  '春': { radical: '日', structure: '上下结构', strokes: 9, strokeOrder: '横、横、横、撇、捺、竖、横折、横、横' },
  '风': { radical: '风', structure: '半包围（上三包围）', strokes: 4, strokeOrder: '撇、横斜钩、撇、点' },
  '花': { radical: '艹', structure: '上下结构', strokes: 7, strokeOrder: '横、竖、竖、撇、竖、撇、竖弯钩' },
  '草': { radical: '艹', structure: '上下结构', strokes: 9, strokeOrder: '横、竖、竖、竖、横折、横、横、横、竖' },
  '寻': { radical: '寸', structure: '上下结构', strokes: 6, strokeOrder: '横折、横、横、横、竖钩、点' },
  '找': { radical: '扌', structure: '左右结构', strokes: 7, strokeOrder: '横、竖钩、提、横、斜钩、撇、点' },
  '冲': { radical: '冫', structure: '左右结构', strokes: 6, strokeOrder: '点、提、竖、横折、横、竖' },
  '姑': { radical: '女', structure: '左右结构', strokes: 8, strokeOrder: '撇点、撇、横、横、竖、竖、横折、横' },
  '娘': { radical: '女', structure: '左右结构', strokes: 10, strokeOrder: '撇点、撇、横、点、横折、横、横、竖提、撇、捺' },
  '霜': { radical: '雨', structure: '上下结构', strokes: 17, strokeOrder: '横、点、横钩、竖、点、点、点、点、横、竖、撇、点、竖、横折、横、横、横' },
  '静': { radical: '青', structure: '左右结构', strokes: 14, strokeOrder: '横、横、竖、横、竖、横折钩、横、横、撇、横撇、横折、横、横、竖钩' },
  '夜': { radical: '夕', structure: '上下结构', strokes: 8, strokeOrder: '点、横、撇、竖、撇、横撇、点、捺' },
  '望': { radical: '月', structure: '上下结构', strokes: 11, strokeOrder: '点、横、竖折、撇、横折钩、横、横、横、横、竖、横' },
  '举': { radical: '丶', structure: '上下结构', strokes: 9, strokeOrder: '点、点、撇、横、撇、捺、横、横、竖' },
  '疑': { radical: '疋', structure: '左右结构', strokes: 14, strokeOrder: '撇、竖弯钩、撇、横、横、撇、点、横撇、点、横撇、竖、横、撇、捺' },
  '藏': { radical: '艹', structure: '上下结构', strokes: 17, strokeOrder: '横、竖、竖、横、撇、竖、横折、横、竖、横折、横、竖折、斜钩、撇、点、竖、横' },
  '晴': { radical: '日', structure: '左右结构', strokes: 12, strokeOrder: '竖、横折、横、横、横、横、竖、横、竖、横折钩、横、横' },
  '情': { radical: '忄', structure: '左右结构', strokes: 11, strokeOrder: '点、点、竖、横、横、竖、横、竖、横折钩、横、横' },
  '清': { radical: '氵', structure: '左右结构', strokes: 11, strokeOrder: '点、点、提、横、横、竖、横、竖、横折钩、横、横' },
  '请': { radical: '讠', structure: '左右结构', strokes: 10, strokeOrder: '点、横折提、横、横、竖、横、竖、横折钩、横、横' },
  '睛': { radical: '目', structure: '左右结构', strokes: 13, strokeOrder: '竖、横折、横、横、横、横、横、竖、横、竖、横折钩、横、横' },
  '己': { radical: '己', structure: '独体字', strokes: 3, strokeOrder: '横折、横、竖弯钩' },
  '已': { radical: '己', structure: '独体字', strokes: 3, strokeOrder: '横折、横、竖弯钩（半出头）' },
  '拔': { radical: '扌', structure: '左右结构', strokes: 8, strokeOrder: '横、竖钩、提、横、撇、横撇、捺、点' },
  '拨': { radical: '扌', structure: '左右结构', strokes: 8, strokeOrder: '横、竖钩、提、竖折、撇、横撇、捺、点' },
  '进': { radical: '辶', structure: '半包围（左下包围）', strokes: 7, strokeOrder: '横、横、撇、竖、点、横折折撇、捺' },
  '近': { radical: '辶', structure: '半包围（左下包围）', strokes: 7, strokeOrder: '撇、撇、横、竖、点、横折折撇、捺' },
  '在': { radical: '土', structure: '半包围（左上包围）', strokes: 6, strokeOrder: '横、撇、竖、横、竖、横' },
  '再': { radical: '冂', structure: '独体字', strokes: 6, strokeOrder: '横、竖、横折钩、竖、横、横' },
  '像': { radical: '亻', structure: '左右结构', strokes: 13, strokeOrder: '撇、竖、撇、横撇、竖、横折、横、撇、弯钩、撇、撇、撇、捺' },
  '象': { radical: '豕', structure: '上下结构', strokes: 11, strokeOrder: '撇、横撇、竖、横折、横、撇、弯钩、撇、撇、撇、捺' },
  '辨': { radical: '辛', structure: '左中右结构', strokes: 16, strokeOrder: '点、横、点、撇、横、横、撇、点、撇、点、横、点、撇、横、横、竖' },
  '辩': { radical: '辛', structure: '左中右结构', strokes: 16, strokeOrder: '点、横、点、撇、横、横、撇、点、横折提、点、横、点、撇、横、横、竖' },
  '辫': { radical: '辛', structure: '左中右结构', strokes: 17, strokeOrder: '点、横、点、撇、横、横、撇、撇折、撇折、提、点、横、点、撇、横、横、竖' },
}

/** Curated primary-school look-alike character families for explicit visual discrimination. */
export const LOOKALIKE_GROUPS: readonly LookalikeGroup[] = [
  { chars: ['晴', '情', '请', '清', '睛'], tip: '有日天气晴，有水河水清，有言去请客，有心心情好，有目看眼睛' },
  { chars: ['己', '已', '巳'], tip: '开口自己（己），半口已经（已），封口巳时（巳）' },
  { chars: ['拔', '拨'], tip: '朋友用力拔（拔河），发丝轻轻拨（拨动）' },
  { chars: ['进', '近'], tip: '井里走出来是前进（进），一斤距离很相近（近）' },
  { chars: ['在', '再'], tip: '正在哪里用“在”，再次一遍用“再”' },
  { chars: ['像', '象'], tip: '单人旁是好像、画像（像），大象、气象无单人旁（象）' },
  { chars: ['辩', '辨', '辫', '瓣'], tip: '用言来辩论，用点撇来分辨，用丝扎辫子，用瓜分花瓣' },
  { chars: ['燥', '躁', '澡', '操'], tip: '火烤干燥，足跺急躁，用水洗澡，用手做操' },
  { chars: ['明', '朋', '月', '曰'], tip: '日月相伴是明亮（明），扁扁开口是子曰（曰）' },
  { chars: ['找', '我', '划'], tip: '提手旁去寻找（找），竖钩撇是自我（我）' },
  { chars: ['低', '底'], tip: '单人旁低头（低），广字头海底（底）' },
  { chars: ['故', '胡', '估'], tip: '反文旁故乡、故事（故），单人旁估计（估）' },
  { chars: ['床', '庆', '庄'], tip: '广字头木头床（床），广字头大字庆（庆），广字头土字庄（庄）' },
  { chars: ['密', '蜜'], tip: '山字底秘密、茂密（密），虫字底甜蜜、蜜蜂（蜜）' },
  { chars: ['蓝', '篮'], tip: '草字头蓝天（蓝），竹字头竹篮、篮球（篮）' },
  { chars: ['园', '圆'], tip: '元字在里是公园、花园（园），员字在里是圆圈、圆形（圆）' },
  { chars: ['带', '戴'], tip: '丝巾随身带（带领），穿戴帽子用“戴”（戴红领巾）' },
  { chars: ['坐', '座'], tip: '两人土上坐（动词：坐下），广字头座位（名词：一座山）' },
  { chars: ['峰', '锋', '蜂'], tip: '山字旁山峰，金字旁锋利，虫字旁蜜蜂' },
  { chars: ['幕', '慕', '墓', '暮'], tip: '巾字底开幕，小字底羡慕，土字底坟墓，日字底暮色' },
  { chars: ['渴', '喝'], tip: '三点水口渴（缺水），口字旁喝水（用口）' },
  { chars: ['泼', '波', '坡', '披'], tip: '发字水泼洒，皮字水波浪，土字旁山坡，提手旁披衣' },
  { chars: ['未', '末'], tip: '上短下长是未来（未），上长下短是末尾（末）' },
  { chars: ['土', '士'], tip: '上短下长是土地（土），上长下短是战士（士）' },
]

/** Look up offline verified structure and stroke-order info for a single Chinese character. */
export function lookupHanziInfo(char: string): HanziInfo | undefined {
  const trimmed = [...char.trim()][0]
  if (!trimmed) return undefined
  const entry = HANZI_TABLE[trimmed]
  return entry ? { char: trimmed, ...entry } : undefined
}

/** Find a curated primary-school look-alike character group containing the given character. */
export function findLookalikeGroup(char: string): LookalikeGroup | undefined {
  const trimmed = [...char.trim()][0]
  if (!trimmed) return undefined
  return LOOKALIKE_GROUPS.find(group => group.chars.includes(trimmed))
}

/** Parse structured polyphone pronunciation pairs from stored pinyin and meaning text. */
export function parsePolyphoneReadings(pinyin: string, meaning: string): PolyphoneReading[] {
  const result: PolyphoneReading[] = []
  const source = meaning || pinyin
  const pattern = /([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê]+)\s*[（(]([^）)]+)[）)]/gu
  for (const match of source.matchAll(pattern)) {
    result.push({ pinyin: match[1]!.trim(), examples: match[2]!.trim() })
  }
  if (result.length) return result
  const readings = pinyin.split(/[\/、,，;；]+/u).map(item => item.trim()).filter(Boolean)
  if (readings.length > 1) return readings.map(item => ({ pinyin: item, examples: '' }))
  return []
}
