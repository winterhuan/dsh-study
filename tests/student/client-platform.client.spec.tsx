// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import {
  createAbortScope,
  createScopedSignal,
  createStudyNavigator,
  createStudyToastController,
  formatErrorMessage,
  isAbortError,
  unwrapRemote,
  useAsyncAction,
} from '../../src/student/client/platform/index.ts'

afterEach(cleanup)

describe('client platform infrastructure', () => {
  it('unwraps remote results and classifies abort errors', async () => {
    await expect(unwrapRemote(Promise.resolve({ ok: true, value: 42 }))).resolves.toBe(42)
    await expect(unwrapRemote(Promise.resolve({ ok: false, error: { message: 'boom' } }))).rejects.toThrow('boom')

    expect(isAbortError(new DOMException('aborted', 'AbortError'))).toBe(true)
    expect(isAbortError(new Error('other'))).toBe(false)
    expect(formatErrorMessage(new Error('failed'))).toBe('failed')
    expect(formatErrorMessage(null, 'fallback')).toBe('fallback')
  })

  it('aborts linked child signals on parent abort and AbortScope disposal', async () => {
    const parent = new AbortController()
    const scoped = createScopedSignal(parent.signal)
    expect(scoped.signal.aborted).toBe(false)
    parent.abort('stop')
    expect(scoped.signal.aborted).toBe(true)
    scoped.cleanup()

    const scope = createAbortScope()
    let capturedSignal: AbortSignal | undefined
    const pending = scope.run(signal => new Promise<string>((_resolve, reject) => {
      capturedSignal = signal
      signal.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')))
    }))

    expect(scope.activeCount).toBe(1)
    scope.dispose('teardown')
    expect(scope.disposed).toBe(true)
    expect(capturedSignal?.aborted).toBe(true)
    await expect(pending).rejects.toThrow('cancelled')
    expect(scope.activeCount).toBe(0)
    await expect(scope.run(async () => 'after-dispose')).rejects.toThrow('disposed')
  })

  it('manages single-flight locking, error capture, and unmount abort in useAsyncAction', async () => {
    const resolvers: Array<(value: string) => void> = []
    const signals: AbortSignal[] = []
    const onSuccess = vi.fn()

    const { result, unmount } = renderHook(() => useAsyncAction(
      (signal, label: string) => new Promise<string>(resolve => {
        signals.push(signal)
        resolvers.push(val => resolve(`${label}:${val}`))
      }),
      { concurrency: 'drop', onSuccess },
    ))

    let firstPromise!: Promise<string | undefined>
    let droppedPromise!: Promise<string | undefined>
    act(() => {
      firstPromise = result.current.run('A')
      droppedPromise = result.current.run('B')
    })

    expect(result.current.busy).toBe(true)
    expect(signals).toHaveLength(1)
    await expect(droppedPromise).resolves.toBeUndefined()

    await act(async () => {
      resolvers[0]?.('ok')
      await firstPromise
    })

    expect(result.current.busy).toBe(false)
    expect(onSuccess).toHaveBeenCalledWith('A:ok')

    // Start another call and unmount mid-flight: signal must abort cleanly
    act(() => {
      void result.current.run('C')
    })
    expect(signals[1]?.aborted).toBe(false)
    unmount()
    expect(signals[1]?.aborted).toBe(true)
  })

  it('supports latest-wins cancellation and non-abort error reporting in useAsyncAction', async () => {
    const signals: AbortSignal[] = []
    const onError = vi.fn()

    const { result } = renderHook(() => useAsyncAction(
      (signal, shouldFail: boolean) => new Promise<string>((resolve, reject) => {
        signals.push(signal)
        signal.addEventListener('abort', () => reject(new DOMException('superseded', 'AbortError')))
        if (shouldFail) queueMicrotask(() => reject(new Error('network error')))
        else queueMicrotask(() => resolve('done'))
      }),
      { concurrency: 'latest', onError },
    ))

    await act(async () => {
      const p1 = result.current.run(false)
      const p2 = result.current.run(true)
      await Promise.all([p1, p2])
    })

    expect(signals[0]?.aborted).toBe(true)
    await waitFor(() => expect(result.current.error).toBe('network error'))
    expect(onError).toHaveBeenCalledWith('network error', expect.any(Error))

    act(() => result.current.clearError())
    expect(result.current.error).toBe('')
  })

  it('unifies cross-panel navigation across workbench, knowledge, and exam intents', async () => {
    const selectKnowledgePanel = vi.fn()
    const selectExamsPanel = vi.fn()
    const openWorkbenchTab = vi.fn()
    const openSession = vi.fn(async () => {})
    const sessionId = SessionId('s1')

    const nav = createStudyNavigator({
      selectKnowledgePanel,
      selectExamsPanel,
      openWorkbenchTab,
      openSession,
    })

    await nav.openWorkbenchRoute('profile', { sessionId })
    expect(openSession).toHaveBeenCalledWith(sessionId)
    expect(openWorkbenchTab).toHaveBeenCalledOnce()
    const wbIntent = nav.readWorkbenchIntent()
    expect(wbIntent?.route).toBe('profile')
    if (wbIntent) nav.consumeWorkbenchIntent(wbIntent)
    expect(nav.readWorkbenchIntent()).toBeUndefined()

    nav.openKnowledgeLesson(sessionId, 'book-1', 'lesson-2', { audioId: 'a1' })
    expect(selectKnowledgePanel).toHaveBeenCalledOnce()
    const lessonIntent = nav.readKnowledgeLessonIntent()
    expect(lessonIntent).toMatchObject({ sessionId, bookId: 'book-1', lessonId: 'lesson-2', audioId: 'a1' })
    const sectionIntent = nav.readKnowledgeSectionIntent()
    expect(sectionIntent?.section).toBe('shelf')
    if (lessonIntent) nav.consumeKnowledgeLessonIntent(lessonIntent)
    if (sectionIntent) nav.consumeKnowledgeSectionIntent(sectionIntent)

    const examListener = vi.fn()
    const unsubscribe = nav.subscribeExamIntent(examListener)
    nav.openExamAttempt(sessionId, 'attempt-9')
    expect(selectExamsPanel).toHaveBeenCalledOnce()
    expect(examListener).toHaveBeenCalledOnce()
    const examIntent = nav.readExamIntent()
    expect(examIntent).toMatchObject({ sessionId, attemptId: 'attempt-9' })
    if (examIntent) nav.consumeExamIntent(examIntent)
    expect(nav.readExamIntent()).toBeUndefined()
    unsubscribe()
  })

  it('tracks toast notifications with tones and legacy boolean compatibility', () => {
    const toast = createStudyToastController()
    expect(toast.store.getSnapshot()).toBeUndefined()

    toast.notify('已保存', true)
    expect(toast.store.getSnapshot()).toMatchObject({ message: '已保存', tone: 'success', success: true })

    toast.notify('保存失败', false)
    expect(toast.store.getSnapshot()).toMatchObject({ message: '保存失败', tone: 'error', success: false })

    toast.notify('提示信息', 'info')
    expect(toast.store.getSnapshot()).toMatchObject({ message: '提示信息', tone: 'info', success: false })

    toast.dismiss()
    expect(toast.store.getSnapshot()).toBeUndefined()
  })
})
