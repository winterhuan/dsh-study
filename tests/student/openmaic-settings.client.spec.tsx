// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OpenmaicSettingsCard } from '../../src/student/client/openmaic-settings.tsx'
import { en } from '../../src/student/client/openmaic-settings-copy.ts'
import type { OpenmaicCredentialSettings } from '../../src/student/openmaic/settings.ts'

afterEach(cleanup)
const settings: OpenmaicCredentialSettings = {
  account: { ref: 'CUSTOM_ACCOUNT', configured: true, writable: true },
  password: { ref: 'CUSTOM_PASSWORD', configured: true, writable: true },
  accessCode: { ref: 'CUSTOM_CODE', configured: false, writable: true },
}
function fixture() {
  const save = vi.fn(async () => true), notify = vi.fn()
  const useResource = vi.fn(() => ({ status: 'live' as const, value: settings, failure: undefined }))
  const props = { view: 'page' as const, t: (key: keyof typeof en) => en[key], save, notify, useResource }
  const view = render(<OpenmaicSettingsCard {...props} />)
  return { ...view, props, save, notify }
}

it('leaves saved values blank and saves only explicit edits to their configured references', async () => {
  const { save, notify } = fixture()
  const password = screen.getByLabelText(en.password) as HTMLInputElement
  expect(password.value).toBe('')
  expect(password.type).toBe('password')
  fireEvent.change(password, { target: { value: '  exact password  ' } })
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await waitFor(() => expect(notify).toHaveBeenCalledWith(true))
  expect(save).toHaveBeenCalledExactlyOnceWith('password', 'CUSTOM_PASSWORD', '  exact password  ')
  expect(password.value).toBe('')
})

it('clears successful edits but preserves failed drafts and never renders provider error text', async () => {
  const { save, notify } = fixture()
  save.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error('secret-leak'))
  const code = screen.getByLabelText(en.accessCode) as HTMLInputElement
  const password = screen.getByLabelText(en.password) as HTMLInputElement
  fireEvent.change(code, { target: { value: 'new-code' } })
  fireEvent.change(password, { target: { value: 'new-password' } })
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await waitFor(() => expect(notify).toHaveBeenCalledWith(false))
  expect(code.value).toBe('')
  expect(password.value).toBe('new-password')
  expect(screen.queryByText('secret-leak')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await waitFor(() => expect(notify).toHaveBeenLastCalledWith(true))
  expect(save).toHaveBeenCalledTimes(3)
})

it('drops drafts when configuration references change or the page closes', () => {
  const { rerender, props, unmount } = fixture()
  fireEvent.change(screen.getByLabelText(en.account), { target: { value: 'parent-account' } })
  props.useResource.mockReturnValue({ status: 'live', value: { ...settings, account: { ...settings.account, ref: 'NEW_ACCOUNT' } }, failure: undefined })
  rerender(<OpenmaicSettingsCard {...props} />)
  expect((screen.getByLabelText(en.account) as HTMLInputElement).value).toBe('')
  fireEvent.change(screen.getByLabelText(en.password), { target: { value: 'discard-me' } })
  unmount()
  render(<OpenmaicSettingsCard {...props} />)
  expect((screen.getByLabelText(en.password) as HTMLInputElement).value).toBe('')
})
