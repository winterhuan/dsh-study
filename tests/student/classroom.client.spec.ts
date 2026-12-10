// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { openClassroom } from '../../src/student/client/classroom.ts'
import { en } from '../../src/student/client/locales.ts'
import type { OpenmaicPlaybackResult } from '../../src/student/openmaic/playback.ts'

afterEach(() => vi.restoreAllMocks())
const t = (key: keyof typeof en) => en[key]
function popup() {
  const tab = { opener: window, closed: false, location: { replace: vi.fn() }, close: vi.fn() }
  vi.spyOn(window, 'open').mockReturnValue(tab as Window)
  return tab
}
it('reserves a normal tab before waiting for the link and removes its opener', async () => {
  const tab = popup(), link = Promise.withResolvers<OpenmaicPlaybackResult>()
  const opening = openClassroom(() => link.promise, t)
  expect(window.open).toHaveBeenCalledWith('about:blank', '_blank')
  expect(tab.opener).toBeNull()
  expect(tab.location.replace).not.toHaveBeenCalled()
  link.resolve({ status: 'opened', classroomUrl: 'https://open.maic.chat/classroom/original' })
  await opening
  expect(tab.location.replace).toHaveBeenCalledWith('https://open.maic.chat/classroom/original')
  expect(tab.close).not.toHaveBeenCalled()
})
it('does not request continuation when popups are blocked', async () => {
  vi.spyOn(window, 'open').mockReturnValue(null)
  const lookup = vi.fn()
  await expect(openClassroom(lookup, t)).rejects.toThrow(en.classroomPopupBlocked)
  expect(lookup).not.toHaveBeenCalled()
})
it('closes the reserved tab on rejected ownership or transport failure', async () => {
  const tab = popup()
  await expect(openClassroom(async () => ({ status: 'ownership-unresolved', reason: 'Different term' }), t)).resolves.toMatchObject({ status: 'ownership-unresolved' })
  expect(tab.close).toHaveBeenCalledOnce()
  await expect(openClassroom(async () => { throw new Error('Offline') }, t)).rejects.toThrow('Offline')
  expect(tab.close).toHaveBeenCalledTimes(2)
  expect(tab.location.replace).not.toHaveBeenCalled()
})
it('does not reopen a tab the user closed during the lookup', async () => {
  const tab = popup(), link = Promise.withResolvers<OpenmaicPlaybackResult>()
  const opening = openClassroom(() => link.promise, t)
  tab.closed = true
  link.resolve({ status: 'opened', classroomUrl: 'https://open.maic.chat/classroom/original' })
  await expect(opening).rejects.toThrow(en.classroomTabClosed)
  expect(tab.location.replace).not.toHaveBeenCalled()
  expect(window.open).toHaveBeenCalledOnce()
})
