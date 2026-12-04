import { readdir } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { createStudySkillProvider } from '../../src/student/skill-provider.ts'

it('provides the generation skill without requiring teaching or website resources', async () => {
  const provider = createStudySkillProvider()
  const candidates = await provider.list()
  expect(candidates.map(item => item.name)).toEqual(['study'])
  const study = await provider.get(candidates[0]!)
  expect(study?.content).toContain('openmaic_generate')
  expect(study?.content).not.toMatch(/references\/|textbooks\//u)
  expect(await readdir(new URL('../../knowledge/skills/study/', import.meta.url))).toEqual(['SKILL.md'])
})
