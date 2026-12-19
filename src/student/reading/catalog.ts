/** Curated grade-aligned primary Chinese reading catalog including Happy Reading Bar classics. */
import type { RecommendedBook } from './schema.ts'

/** Built-in curated reading list spanning grades 1–6 across all five balanced genres. */
export const RECOMMENDED_READING_CATALOG: readonly RecommendedBook[] = [
  // Grade 1–2 (快乐读书吧 & 经典桥梁书)
  { catalogId: 'kl-g2a-1', title: '小鲤鱼跳龙门', author: '金近', genre: 'story', gradeMin: 1, gradeMax: 2, estimatedPages: 96, blurb: '二年级上册《快乐读书吧》必读：小鲤鱼勇敢寻找龙门与成长的经典童话。', series: '快乐读书吧 · 二上' },
  { catalogId: 'kl-g2a-2', title: '“歪脑袋”木头桩', author: '严文井', genre: 'story', gradeMin: 1, gradeMax: 2, estimatedPages: 88, blurb: '二年级上册《快乐读书吧》必读：骄傲又孤单的老木头桩的有趣故事。', series: '快乐读书吧 · 二上' },
  { catalogId: 'kl-g2a-3', title: '孤独的小螃蟹', author: '冰波', genre: 'story', gradeMin: 1, gradeMax: 2, estimatedPages: 92, blurb: '二年级上册《快乐读书吧》必读：温柔善良的小螃蟹与友谊成长故事。', series: '快乐读书吧 · 二上' },
  { catalogId: 'kl-g2a-4', title: '小狗的小房子', author: '孙幼军', genre: 'story', gradeMin: 1, gradeMax: 2, estimatedPages: 84, blurb: '二年级上册《快乐读书吧》必读：小狗和小猫互助友爱的温暖童话。', series: '快乐读书吧 · 二上' },
  { catalogId: 'kl-g2a-5', title: '一只想飞的猫', author: '陈伯吹', genre: 'story', gradeMin: 1, gradeMax: 2, estimatedPages: 112, blurb: '二年级上册《快乐读书吧》必读：爱吹牛却充满活力的猫的冒险经历。', series: '快乐读书吧 · 二上' },
  { catalogId: 'kl-g2b-1', title: '神笔马良', author: '洪汛涛', genre: 'story', gradeMin: 2, gradeMax: 3, estimatedPages: 108, blurb: '二年级下册《快乐读书吧》必读：善良勇敢的马良用神笔帮助穷苦百姓。', series: '快乐读书吧 · 二下' },
  { catalogId: 'kl-g2b-2', title: '七色花', author: '卡达耶夫', genre: 'story', gradeMin: 2, gradeMax: 3, estimatedPages: 96, blurb: '二年级下册《快乐读书吧》必读：珍妮的七片花瓣与学会关爱他人。', series: '快乐读书吧 · 二下' },
  { catalogId: 'kl-g2b-3', title: '一起长大的玩具', author: '金波', genre: 'story', gradeMin: 2, gradeMax: 3, estimatedPages: 110, blurb: '二年级下册《快乐读书吧》必读：传统童年玩具里的温情与想象。', series: '快乐读书吧 · 二下' },
  { catalogId: 'sci-g12-1', title: '神奇校车（桥梁版）', author: '乔安娜·柯尔', genre: 'science', gradeMin: 1, gradeMax: 3, estimatedPages: 72, blurb: '低年级科普首选：跟着卷毛老师坐校车探秘人体、海底、太空与天气。', series: '科普启蒙' },
  { catalogId: 'sci-g12-2', title: '法布尔昆虫记（彩绘注音版）', author: '法布尔', genre: 'science', gradeMin: 2, gradeMax: 4, estimatedPages: 128, blurb: '用故事语言观察蝉、螳螂、屎壳郎等昆虫的奇妙习性，补足科普阅读。', series: '自然科学' },
  { catalogId: 'fab-g12-1', title: '中国古代寓言故事（注音版）', author: '传统经典', genre: 'fable', gradeMin: 1, gradeMax: 3, estimatedPages: 120, blurb: '坐井观天、刻舟求剑、画蛇添足等经典寓言，培养理解寓意与概括能力。', series: '寓言经典' },
  { catalogId: 'poem-g12-1', title: '小学生必背古诗词75首', author: '教育部推荐', genre: 'poem', gradeMin: 1, gradeMax: 4, estimatedPages: 150, blurb: '每天背读一首古诗，积累意象、韵律与传统文化底蕴。', series: '古诗积累' },
  { catalogId: 'info-g12-1', title: '中国国家地理少儿百科（自然与城市）', author: '编辑部', genre: 'info', gradeMin: 2, gradeMax: 4, estimatedPages: 112, blurb: '图文并茂的百科与地图信息，提前训练图表、标签与非连续性文本阅读。', series: '百科与信息' },
  // Grade 3–4
  { catalogId: 'kl-g3a-1', title: '安徒生童话', author: '安徒生', genre: 'story', gradeMin: 3, gradeMax: 4, estimatedPages: 180, blurb: '三年级上册《快乐读书吧》必读：世界经典童话宝库。', series: '快乐读书吧 · 三上' },
  { catalogId: 'kl-g3b-1', title: '伊索寓言', author: '伊索', genre: 'fable', gradeMin: 3, gradeMax: 4, estimatedPages: 160, blurb: '三年级下册《快乐读书吧》必读：短小精悍的智慧寓言集。', series: '快乐读书吧 · 三下' },
  { catalogId: 'kl-g4a-1', title: '中国古代神话故事', author: '袁珂 等', genre: 'fable', gradeMin: 3, gradeMax: 5, estimatedPages: 190, blurb: '四年级上册《快乐读书吧》必读：盘古开天、女娲补天、精卫填海。', series: '快乐读书吧 · 四上' },
  { catalogId: 'kl-g4b-1', title: '十万个为什么', author: '米·伊林', genre: 'science', gradeMin: 3, gradeMax: 5, estimatedPages: 176, blurb: '四年级下册《快乐读书吧》必读：从水龙头、炉子到衣柜里的科学奥秘。', series: '快乐读书吧 · 四下' },
  // Grade 5–6
  { catalogId: 'kl-g5a-1', title: '中国民间故事', author: '传统经典', genre: 'fable', gradeMin: 5, gradeMax: 6, estimatedPages: 210, blurb: '五年级上册《快乐读书吧》必读：薪火相传的民间叙事智慧。', series: '快乐读书吧 · 五上' },
  { catalogId: 'kl-g5b-1', title: '西游记（青少年版）', author: '吴承恩', genre: 'story', gradeMin: 4, gradeMax: 6, estimatedPages: 280, blurb: '五年级下册《快乐读书吧》必读：古典名著启蒙第一书。', series: '快乐读书吧 · 五下' },
  { catalogId: 'kl-g6a-1', title: '童年', author: '高尔基', genre: 'story', gradeMin: 5, gradeMax: 6, estimatedPages: 240, blurb: '六年级上册《快乐读书吧》必读：经典成长小说。', series: '快乐读书吧 · 六上' },
]

function parseGradeNumber(gradeText?: string): number {
  if (!gradeText) return 2
  const map: Record<string, number> = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 }
  const han = /([一二三四五六])年级/u.exec(gradeText)?.[1]
  if (han && map[han]) return map[han]!
  const digit = /([1-6])\s*(?:年级|grade)/iu.exec(gradeText)?.[1]
  if (digit) return Number(digit)
  return 2
}

/** Return curated book recommendations prioritized for the learner's current grade. */
export function recommendBooksForGrade(gradeText?: string): RecommendedBook[] {
  const grade = parseGradeNumber(gradeText)
  return [...RECOMMENDED_READING_CATALOG].sort((a, b) => {
    const aMatch = grade >= a.gradeMin && grade <= a.gradeMax ? 0 : 1
    const bMatch = grade >= b.gradeMin && grade <= b.gradeMax ? 0 : 1
    if (aMatch !== bMatch) return aMatch - bMatch
    const aDist = Math.min(Math.abs(grade - a.gradeMin), Math.abs(grade - a.gradeMax))
    const bDist = Math.min(Math.abs(grade - b.gradeMin), Math.abs(grade - b.gradeMax))
    return aDist - bDist
  })
}
