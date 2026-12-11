import { Context } from '@deepseek-ai/cordis'
import TypertRegistry from '@deepseek-ai/dsh-typert-registry'
import RemoteAccessService from '@deepseek-ai/dsh-api-remote-access'
import TypertGatewayService from '@deepseek-ai/dsh-api-gateway'
import { Peer } from '@deepseek-ai/dsh-client-connection'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentOpenmaicSettings } from '../../src/student/openmaic/settings.ts'
import { openmaicConfig } from '../../src/student/openmaic/service.ts'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface PrincipalMap { 'student-settings-test-guest': { kind: 'student-settings-test-guest' } }
}

async function fixture(accessCodeRef = 'CUSTOM_CODE') {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  const describe = vi.fn(async () => ({ configured: true, writable: true, masked: 'private-fragment', value: 'private-value', source: 'file' }))
  const set = vi.fn(async () => {})
  ctx.provide('credentials', { describe, set })
  await ctx.plugin(TypertRegistry)
  await ctx.plugin(RemoteAccessService)
  await ctx.plugin(TypertGatewayService)
  await ctx.plugin(StudentOpenmaicSettings, openmaicConfig({ accountRef: 'CUSTOM_ACCOUNT', passwordRef: 'CUSTOM_PASSWORD', accessCodeRef }))
  return { ctx, settings: ctx.studentOpenmaicSettings, describe, set }
}

it('uses configured references and excludes values, previews and source details', async () => {
  const { settings, describe } = await fixture()
  expect(await settings.describe(new AbortController().signal)).toEqual({
    account: { ref: 'CUSTOM_ACCOUNT', configured: true, writable: true },
    password: { ref: 'CUSTOM_PASSWORD', configured: true, writable: true },
    accessCode: { ref: 'CUSTOM_CODE', configured: true, writable: true },
  })
  expect(describe.mock.calls).toHaveLength(3)
})

it('allows owner configuration through the gateway and rejects an ungranted peer', async () => {
  const { ctx, set, describe } = await fixture()
  const owner = new Peer(ctx, { principal: { kind: 'owner' } })
  const guest = new Peer(ctx, { principal: { kind: 'student-settings-test-guest' } })
  onTestFinished(async () => { await Promise.all([owner.dispose(), guest.dispose()]) })
  const request = { namespace: 'studentOpenmaicSettings', method: 'set', args: { field: 'accessCode', ref: 'CUSTOM_CODE', value: 'code' } }
  await expect(ctx.typertGateway.invoke({ ...request, peer: guest })).rejects.toBeDefined()
  await expect(ctx.typertGateway.invoke({ peer: guest, namespace: 'studentOpenmaicSettings', method: 'describe', args: {} })).rejects.toBeDefined()
  expect(set).not.toHaveBeenCalled()
  expect(describe).not.toHaveBeenCalled()
  await ctx.typertGateway.invoke({ ...request, peer: owner })
  expect(set).toHaveBeenCalledExactlyOnceWith('CUSTOM_CODE', 'code')
})

it('preserves password whitespace and rejects empty values, foreign references and oversized input', async () => {
  const { settings, set } = await fixture()
  await settings.set('password', 'CUSTOM_PASSWORD', '  exact password  ')
  expect(set).toHaveBeenCalledExactlyOnceWith('CUSTOM_PASSWORD', '  exact password  ')
  await expect(settings.set('account', 'UNRELATED_SECRET', 'new-account')).rejects.toMatchObject({ code: 'gateway/bad-request' })
  await expect(settings.set('account', 'CUSTOM_ACCOUNT', '')).rejects.toMatchObject({ code: 'gateway/bad-request' })
  await expect(settings.set('account', 'CUSTOM_ACCOUNT', 'a'.repeat(16385))).rejects.toMatchObject({ code: 'gateway/bad-request' })
  expect(set).toHaveBeenCalledTimes(1)
})

it('keeps disabled references read-only and sanitizes provider errors', async () => {
  const { settings, set, describe } = await fixture('')
  expect((await settings.describe(new AbortController().signal)).accessCode).toEqual({ ref: '', configured: false, writable: false })
  await expect(settings.set('accessCode', '', 'code')).rejects.toMatchObject({ code: 'gateway/bad-request' })
  set.mockRejectedValueOnce(new Error('secret input must never reach the browser'))
  await expect(settings.set('password', 'CUSTOM_PASSWORD', 'secret input')).rejects.toMatchObject({ message: 'Could not save the OpenMAIC credential.' })
  describe.mockRejectedValue(new Error('private provider data'))
  await expect(settings.describe(new AbortController().signal)).rejects.toMatchObject({ message: 'Could not read OpenMAIC credential status.' })
  describe.mockClear()
  await expect(settings.describe(AbortSignal.abort())).rejects.toBeDefined()
  expect(describe).not.toHaveBeenCalled()
})
