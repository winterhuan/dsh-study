// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Context } from '@deepseek-ai/cordis'
import { resolveCategoryModelConfig, type AvailableStudyModel } from '../../src/student/fast-model/config.ts'
import { resolveFastOrMainModel, resolveStudyModel, StudentFastModel } from '../../src/student/fast-model/service.ts'
import { FastModelSettings } from '../../src/student/client/fast-model-settings.tsx'
import { en } from '../../src/student/client/openmaic-settings-copy.ts'

afterEach(cleanup)

it('resolves per-category model routes with legacy fastModel compatibility and main-session fallback', async () => {
  expect(resolveCategoryModelConfig(
    { vision: { provider: 'winter-codex', model: 'gpt-6-luna' }, exam: { provider: 'deepseek', model: 'deepseek-reasoner' } },
    'vision',
  )).toEqual({ provider: 'winter-codex', model: 'gpt-6-luna' })

  expect(resolveCategoryModelConfig(
    { vision: { provider: 'winter-codex', model: 'gpt-6-luna' } },
    'fast',
    { provider: 'me', model: 'deepseek-chat' },
  )).toEqual({ provider: 'me', model: 'deepseek-chat' })

  // Incomplete pair falls back cleanly
  expect(resolveCategoryModelConfig({ knowledge: { provider: 'deepseek', model: '' } }, 'knowledge')).toBeUndefined()

  const ctx = new Context()
  try {
    await ctx.plugin(StudentFastModel, {
      models: {
        vision: { provider: 'winter-codex', model: 'gpt-6-luna' },
        knowledge: { provider: 'deepseek', model: 'deepseek-reasoner' },
      },
      fastModel: { provider: 'me', model: 'deepseek-chat' },
    })
    const agent = {
      model: { current: () => ({ provider: 'main-p', model: 'main-m' }) },
      options: { provider: 'main-p', model: 'main-m' },
    } as never

    expect(resolveStudyModel(ctx, agent, 'vision')).toEqual({ provider: 'winter-codex', model: 'gpt-6-luna' })
    expect(resolveStudyModel(ctx, agent, 'knowledge')).toEqual({ provider: 'deepseek', model: 'deepseek-reasoner' })
    expect(resolveStudyModel(ctx, agent, 'exam')).toEqual({ provider: 'main-p', model: 'main-m' })
    expect(resolveFastOrMainModel(ctx, agent)).toEqual({ provider: 'me', model: 'deepseek-chat' })
  } finally {
    await ctx.fiber.dispose()
  }
})

it('renders per-category model pickers from live DSH catalog and saves selected models', async () => {
  const models: AvailableStudyModel[] = [
    { provider: 'deepseek', providerName: 'DeepSeek', model: 'deepseek-chat', modelName: 'DeepSeek Chat', supportsImage: false },
    { provider: 'winter-codex', providerName: 'Winter Codex', model: 'gpt-6-luna', modelName: 'GPT-6 Luna', supportsImage: true },
  ]
  const listModels = vi.fn(async () => models)
  const mutate = vi.fn(async () => true)
  const notify = vi.fn()
  const form = {
    state: { status: 'ready' as const, writable: true, revision: 4, value: { models: {}, fastModel: {} } },
    mutate,
  }

  render(<FastModelSettings
    form={form as never}
    listModels={listModels}
    t={(key: keyof typeof en) => en[key]}
    notify={notify}
  />)

  await waitFor(() => expect(listModels).toHaveBeenCalledTimes(1))
  const visionSelect = screen.getByRole<HTMLSelectElement>('combobox', { name: en.modelCatVision })
  const knowledgeSelect = screen.getByRole<HTMLSelectElement>('combobox', { name: en.modelCatKnowledge })

  // Vision dropdown prioritizes image-capable models ahead of text-only models
  await waitFor(() => expect(visionSelect.options.length).toBe(3))
  expect(visionSelect.options[1]?.text).toContain('GPT-6 Luna')
  expect(visionSelect.options[1]?.text).toContain(en.modelSupportsImage)

  fireEvent.change(visionSelect, { target: { value: JSON.stringify(['winter-codex', 'gpt-6-luna']) } })
  fireEvent.change(knowledgeSelect, { target: { value: JSON.stringify(['deepseek', 'deepseek-chat']) } })
  fireEvent.click(screen.getByRole('button', { name: en.fastModelSave }))

  await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
  expect(mutate).toHaveBeenCalledWith([
    { op: 'set', path: ['models', 'vision', 'provider'], value: 'winter-codex' },
    { op: 'set', path: ['models', 'vision', 'model'], value: 'gpt-6-luna' },
    { op: 'set', path: ['models', 'knowledge', 'provider'], value: 'deepseek' },
    { op: 'set', path: ['models', 'knowledge', 'model'], value: 'deepseek-chat' },
  ], 4)
  expect(notify).toHaveBeenCalledWith(true)
})
