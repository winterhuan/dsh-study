// @vitest-environment jsdom
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { JevSettings } from '../../src/student/client/jev-settings.tsx'
import { en } from '../../src/student/client/openmaic-settings-copy.ts'

afterEach(cleanup)
function fixture(writable = true) {
  const mutate = vi.fn(async () => true), notify = vi.fn()
  const form: ConfigPageForm = { state: { status: 'ready', value: { textbooks: { jevBaseUrl: 'https://api.typesafe.ai' } }, base: {}, user: {}, revision: 7, writable }, mutate }
  const props = { form, t: (key: keyof typeof en) => en[key], notify }
  const view = render(<JevSettings {...props} />)
  const url = screen.getByLabelText(en.jevBaseUrl) as HTMLInputElement
  const key = screen.getByLabelText(en.jevApiKey) as HTMLInputElement
  const save = () => fireEvent.click(screen.getByRole('button', { name: en.jevSave }))
  return { ...view, props, mutate, notify, url, key, save }
}

it('saves only Jev fields together with the observed revision and clears the secret draft', async () => {
  const { mutate, notify, url, key, save } = fixture()
  expect(url.value).toBe('https://api.typesafe.ai')
  expect(key.value).toBe('')
  expect(key.type).toBe('password')
  fireEvent.change(url, { target: { value: 'https://review.example/proxy/' } })
  fireEvent.change(key, { target: { value: '  fixture-key  ' } })
  save()
  await waitFor(() => expect(notify).toHaveBeenCalledWith(true))
  expect(mutate).toHaveBeenCalledExactlyOnceWith([
    { op: 'set', path: ['textbooks', 'jevBaseUrl'], value: 'https://review.example/proxy/' },
    { op: 'set', path: ['textbooks', 'jevApiKey'], value: 'fixture-key' },
  ], 7)
  expect(key.value).toBe('')
})

it('preserves a saved key when its input is blank and blocks invalid or read-only edits', async () => {
  const { mutate, notify, url, save, props, rerender } = fixture()
  fireEvent.change(url, { target: { value: 'https://user:password@review.example' } })
  save()
  expect(mutate).not.toHaveBeenCalled()
  fireEvent.change(url, { target: { value: 'https://review.example' } })
  save()
  await waitFor(() => expect(notify).toHaveBeenCalledWith(true))
  expect(mutate).toHaveBeenCalledExactlyOnceWith([{ op: 'set', path: ['textbooks', 'jevBaseUrl'], value: 'https://review.example' }], 7)
  rerender(<JevSettings {...props} form={{ ...props.form, state: { ...props.form.state, writable: false } }} />)
  expect(url.disabled).toBe(true)
  expect((screen.getByRole('button', { name: en.jevSave }) as HTMLButtonElement).disabled).toBe(true)
})

it('retains failed drafts without exposing server error details and drops them on close', async () => {
  const { mutate, notify, url, key, save, unmount, props } = fixture()
  mutate.mockRejectedValueOnce(new Error('secret-leak'))
  fireEvent.change(url, { target: { value: 'https://review.example' } })
  fireEvent.change(key, { target: { value: 'fixture-key' } })
  save()
  await waitFor(() => expect(notify).toHaveBeenCalledWith(false))
  expect(url.value).toBe('https://review.example')
  expect(key.value).toBe('fixture-key')
  expect(screen.queryByText('secret-leak')).toBeNull()
  unmount()
  render(<JevSettings {...props} />)
  expect((screen.getByLabelText(en.jevApiKey) as HTMLInputElement).value).toBe('')
})
