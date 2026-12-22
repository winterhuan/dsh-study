import { describe, expect, it } from 'vitest'
import {
  createInitialWorkbenchNavState,
  currentOverlayFrame,
  isRewardsSurfaceActive,
  mapRouteIntentToAction,
  practiceSelectionKey,
  workbenchNavReducer,
} from '../../src/student/client/workbench-nav.ts'

const selA = { kind: 'passage' as const, bookId: 'b1', lessonId: 'l1', indexSha256: 'a'.repeat(64) }
const selB = { kind: 'passage' as const, bookId: 'b1', lessonId: 'l2', indexSha256: 'b'.repeat(64) }

describe('workbenchNavReducer', () => {
  it('starts on learner today tab with WebGL rewards inactive', () => {
    const s = createInitialWorkbenchNavState('english')
    expect(s.mode).toBe('learner')
    expect(s.learnerTab).toBe('today')
    expect(s.stack).toEqual([])
    expect(isRewardsSurfaceActive(s)).toBe(false)
  })

  it('activates WebGL rewards only when on learner rewards tab without overlays', () => {
    let s = createInitialWorkbenchNavState('english')
    s = workbenchNavReducer(s, { type: 'SWITCH_LEARNER_TAB', tab: 'rewards' })
    expect(isRewardsSurfaceActive(s)).toBe(true)
    expect(s.rewardEntry).toBe(1)

    s = workbenchNavReducer(s, { type: 'PUSH_OVERLAY', frame: { kind: 'courses' } })
    expect(isRewardsSurfaceActive(s)).toBe(false)

    s = workbenchNavReducer(s, { type: 'POP_BACK' })
    expect(isRewardsSurfaceActive(s)).toBe(true)

    s = workbenchNavReducer(s, { type: 'ENTER_PARENT' })
    expect(isRewardsSurfaceActive(s)).toBe(false)
  })

  it('preserves active practice across tab switches and guards replacement with confirmation', () => {
    let s = createInitialWorkbenchNavState('english')
    s = workbenchNavReducer(s, { type: 'OPEN_PRACTICE', selection: selA })
    expect(currentOverlayFrame(s)?.kind).toBe('practice')
    expect(s.activePractice?.selectionKey).toBe(practiceSelectionKey(selA))

    // Leaving practice to check notebooks preserves activePractice
    s = workbenchNavReducer(s, { type: 'SWITCH_LEARNER_TAB', tab: 'notebooks', wordbookTab: 'math' })
    expect(s.learnerTab).toBe('notebooks')
    expect(s.wordbookTab).toBe('math')
    expect(s.stack).toEqual([])
    expect(s.activePractice?.selectionKey).toBe(practiceSelectionKey(selA))

    // Reopening the same selection resumes without confirmation
    s = workbenchNavReducer(s, { type: 'OPEN_PRACTICE', selection: selA })
    expect(s.pendingPracticeSwitch).toBeNull()
    expect(currentOverlayFrame(s)?.kind).toBe('practice')

    // Opening a different selection while active triggers confirmation
    s = workbenchNavReducer(s, { type: 'OPEN_PRACTICE', selection: selB })
    expect(s.pendingPracticeSwitch?.selectionKey).toBe(practiceSelectionKey(selB))
    expect(s.activePractice?.selectionKey).toBe(practiceSelectionKey(selA))

    // Keeping current clears pending and retains selA
    s = workbenchNavReducer(s, { type: 'CONFIRM_PRACTICE_SWITCH', choice: 'keep' })
    expect(s.pendingPracticeSwitch).toBeNull()
    expect(s.activePractice?.selectionKey).toBe(practiceSelectionKey(selA))

    // Replacing swaps activePractice to selB cleanly
    s = workbenchNavReducer(s, { type: 'OPEN_PRACTICE', selection: selB })
    s = workbenchNavReducer(s, { type: 'CONFIRM_PRACTICE_SWITCH', choice: 'replace' })
    expect(s.activePractice?.selectionKey).toBe(practiceSelectionKey(selB))
    expect(currentOverlayFrame(s)).toEqual({ kind: 'practice', selectionKey: practiceSelectionKey(selB) })

    // Finishing clears activePractice and pops overlay
    s = workbenchNavReducer(s, { type: 'FINISH_PRACTICE' })
    expect(s.activePractice).toBeNull()
    expect(s.stack).toEqual([])
  })

  it('steps back through evidence scope before restoring learner return snapshot from parent mode', () => {
    let s = createInitialWorkbenchNavState('english')
    s = workbenchNavReducer(s, { type: 'PUSH_OVERLAY', frame: { kind: 'courses', courseId: 'c1' } })
    s = workbenchNavReducer(s, { type: 'ENTER_PARENT', scope: { kind: 'course', id: 'c1' } })
    expect(s.mode).toBe('parent')
    expect(s.evidenceScope).toEqual({ kind: 'course', id: 'c1' })

    // First POP_BACK clears scoped evidence inside parent mode
    s = workbenchNavReducer(s, { type: 'POP_BACK' })
    expect(s.mode).toBe('parent')
    expect(s.evidenceScope).toBeNull()

    // Second POP_BACK exits parent mode and restores learner overlay stack
    s = workbenchNavReducer(s, { type: 'POP_BACK' })
    expect(s.mode).toBe('learner')
    expect(currentOverlayFrame(s)).toEqual({ kind: 'courses', courseId: 'c1' })
  })

  it('maps external WorkbenchRouteIntent values cleanly', () => {
    expect(mapRouteIntentToAction({ route: 'home', sequence: 1 })).toEqual({ type: 'GO_TODAY' })
    expect(mapRouteIntentToAction({ route: 'words', sequence: 2 })).toEqual({ type: 'SWITCH_LEARNER_TAB', tab: 'notebooks' })
    expect(mapRouteIntentToAction({ route: 'rewards', sequence: 3 })).toEqual({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' })
    expect(mapRouteIntentToAction({ route: 'profile', sequence: 4 })).toEqual({ type: 'ENTER_PARENT', scope: null })
    expect(mapRouteIntentToAction({ route: 'cadence', sequence: 5 })).toEqual({ type: 'PUSH_OVERLAY', frame: { kind: 'cadence' } })
    expect(mapRouteIntentToAction({ route: 'practice', selection: selA, sequence: 6 })).toEqual({ type: 'OPEN_PRACTICE', selection: selA })
  })
})
