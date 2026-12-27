import type { KnowledgeConcept } from './schema.ts'

// Only interchangeable skills belong here. In particular, finding a difference
// and finding the smaller number given a difference are distinct tasks.
const mathNames = new Map([
  ['交换乘数的位置，积不变', '乘法交换律'], ['交换乘数位置，积不变', '乘法交换律'],
  ['交换乘数的位置', '乘法交换律'], ['调换乘数位置，积不变', '乘法交换律'],
  ['求两个数量相差多少', '求两个数量的差'], ['求两数相差多少', '求两个数量的差'],
  ['用线段图表示数量比较', '用线段图表示数量比较关系'],
  ['相同加数的连加与乘法', '相同加数连加与乘法'], ['分类的标准', '分类标准'],
  ['已知较大数和相差数求较小数', '求比一个数少几的数'], ['已知较小数和相差数求较大数', '求比一个数多几的数'],
  ['用乘法求相同数量的总数', '用乘法求总数'], ['用乘法求相同各组的总数', '用乘法求总数'],
])
const sharedMathSkills = new Set([
  ...mathNames.values(), '用减法求剩余', '退位减法', '两位数减两位数的退位减法', '两位数加两位数的进位加法',
  '加减混合运算的竖式计算', '相同加数连加', '乘法的意义', '乘法算式的读法', '一个数与0相乘', '几个3相减',
  '分类标准与分类结果', '逐层分类', '幻方', ...Array.from({ length: 9 }, (_, i) => `${i + 1}的乘法口诀`),
])

export function conceptName(subject: string, name: string): string {
  const text = name.normalize('NFC').trim().replace(/\s+/gu, ' ')
  return subject === 'math' ? mathNames.get(text) ?? text : text
}

export function conceptGroup(subject: string, item: KnowledgeConcept) {
  const name = conceptName(subject, item.name)
  return JSON.stringify(subject === 'math' && sharedMathSkills.has(name) ? [name] : [name, item.definition, [...new Set(item.sources.map(s => s.lessonId))].sort()])
}

/** Merge proven aliases across lessons and identical definitions within a lesson.
 * Keep every source and redirect all edges before independent review. */
export function consolidateConcepts(subject: string, input: KnowledgeConcept[], digest: (text: string) => string, separate = new Set<string>()): KnowledgeConcept[] {
  const groups = new Map<string, KnowledgeConcept[]>()
  for (const item of input) {
    const key = separate.has(item.id) ? JSON.stringify(['separate', item.name, item.definition, item.sources.map(s => s.pageId).sort(), item.id]) : conceptGroup(subject, item)
    const group = groups.get(key) ?? []
    group.push(item)
    groups.set(key, group)
  }
  const redirects = new Map<string, string>(), result: KnowledgeConcept[] = []
  for (const [key, group] of groups) {
    const first = group[0]!, sources = [...new Map(group.flatMap(c => c.sources).map(s => [s.pageId, s])).values()]
    if (sources.length > 100) throw new Error('Too many sources for one knowledge concept')
    const id = 'skill-' + digest(key).slice(0, 32)
    for (const item of group) redirects.set(item.id, id)
    result.push({ ...first, id, name: separate.has(first.id) ? first.name : conceptName(subject, first.name), sources, related: group.flatMap(c => c.related) })
  }
  for (const item of result) item.related = [...new Set(item.related.map(id => redirects.get(id)!).filter(id => id !== item.id))]
  return result
}
