import { expect, it } from 'vitest'
import { reviewMerges, reviewSkill } from '../../src/student/textbooks/catalog-review.ts'
import { ProcessingError } from '../../src/student/textbooks/reviewer.ts'

const input = ['求两个数量的差', '求两数相差多少'].map((name, i) => ({ id: String(i), name, definition: '比较数量', foundation: '减法', example: '例题', sources: [{ lessonId: 'a', pageId: String(i) }], related: [String(1 - i)] }))
const texts = new Map([['0', '例题'], ['1', '例题']])

it('preserves disputed aliases and their links, but propagates transport and budget errors', async () => {
  const { concepts } = await reviewMerges('math', input, texts, async () => { throw new ProcessingError('needs-correction', 'different') })
  expect(concepts.map(c => c.name)).toEqual(input.map(c => c.name))
  expect(concepts[0]!.related).toEqual([concepts[1]!.id])
  for (const state of ['budget', 'uncertain'] as const) await expect(reviewMerges('math', input, texts, async () => { throw new ProcessingError(state, state) })).rejects.toMatchObject({ state })
})

it('checks non-disclosure separately for literal quotes and removes only a rejected relation', async () => {
  const concepts = structuredClone(input), keys: string[] = []
  await reviewSkill(concepts[0]!, concepts, texts, undefined, async req => {
    keys.push(...Object.keys(req.questions))
    if (req.questions.relation) throw new ProcessingError('needs-correction', 'unrelated')
  })
  expect(keys).toContain('unanswered')
  expect(keys).not.toContain('example')
  expect(concepts[0]!.related).toEqual([])
  expect(concepts[1]).toEqual(input[1])
})
