// @vitest-environment jsdom
/** UI tests for DOM-only practice play skins and their honest hint integration in PracticeRunner. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ChineseRadicalWorkshop,
  PhonicsTrackBuilder,
  canUsePhonicsTrack,
  canUseRadicalWorkshop,
} from '../src/student/client/practice-play-skins.tsx'
import { PracticeRunner, type PracticeActions } from '../src/student/client/practice-runner.tsx'
import { zh, type Translate } from '../src/student/client/locales.ts'
import { clearCompanionBus, setCompanionExamQuiet } from '../src/student/client/companion/companion-bus.ts'
import type { StudentSessionId } from '../src/student/types.ts'
import type { PracticePrepared, PracticeRecordInput } from '../src/student/practice/schema.ts'

const t: Translate = key => zh[key]
const s1 = 'session-1' as StudentSessionId

afterEach(() => {
  cleanup()
  clearCompanionBus()
  window.localStorage.clear()
})

function tileOrder(container: HTMLElement, attribute: string): string[] {
  return Array.from(container.querySelectorAll(`[${attribute}]`)).map(element => element.textContent ?? '')
}

function recordMock(prepared: PracticePrepared) {
  return vi.fn(async (_sessionId: StudentSessionId, input: PracticeRecordInput) => ({
    attempt: {
      id: input.requestId,
      sessionId: s1,
      at: Date.now(),
      title: prepared.title,
      question: prepared.items?.[0]?.prompt ?? '',
      answer: input.answer,
      recording: input.recording,
      outcome: 'correct' as const,
      hint: input.usedHint ? 'assisted' as const : 'independent' as const,
      feedback: '答对了！',
      selection: prepared.selection,
    },
    duplicated: false,
  }))
}

function makeActions(prepared: PracticePrepared, record: PracticeActions['record']): PracticeActions {
  return {
    prepare: vi.fn(async () => prepared),
    record,
    prefetchVariant: vi.fn(async () => ({ variant: null, cached: false })),
    checkReading: vi.fn(async () => ({ reference: '', text: '' })),
  }
}

describe('practice play skin availability helpers', () => {
  it('recognizes bounded English phonics phrases and supported Chinese compound characters', () => {
    expect(canUsePhonicsTrack('cat')).toBe(true)
    expect(canUsePhonicsTrack('good night')).toBe(true)
    expect(canUsePhonicsTrack('你好')).toBe(false)
    expect(canUsePhonicsTrack('')).toBe(false)
    expect(canUseRadicalWorkshop('清')).toBe(true)
    expect(canUseRadicalWorkshop('清澈')).toBe(true)
    expect(canUseRadicalWorkshop('abc')).toBe(false)
  })
})

describe('PhonicsTrackBuilder', () => {
  it('expands with a scaffold callback, assembles chunks, removes carriages, clears and shuffles deterministically', () => {
    const onUseScaffold = vi.fn()
    const onChangeDraft = vi.fn()
    const onSpeakChunk = vi.fn()
    const props = { itemId: 'item-1', term: 'cat', onUseScaffold, onChangeDraft, onSpeakChunk, t }
    const view = render(<PhonicsTrackBuilder {...props} />)

    expect(screen.queryByRole('group', { name: zh.phonicsTrackLabel })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: zh.phonicsTrackOpen }))
    expect(onUseScaffold).toHaveBeenCalledOnce()
    expect(screen.getByRole('group', { name: zh.phonicsTrackLabel })).toBeTruthy()

    const firstOrder = tileOrder(view.container, 'data-phonics-tile')
    expect(firstOrder).toHaveLength(5)
    view.unmount()
    const second = render(<PhonicsTrackBuilder {...props} />)
    fireEvent.click(screen.getByRole('button', { name: zh.phonicsTrackOpen }))
    expect(tileOrder(second.container, 'data-phonics-tile')).toEqual(firstOrder)

    fireEvent.click(screen.getByRole('button', { name: 'c' }))
    fireEvent.click(screen.getByRole('button', { name: 'a' }))
    fireEvent.click(screen.getByRole('button', { name: 't' }))
    expect(onChangeDraft).toHaveBeenLastCalledWith('cat')
    expect(onSpeakChunk.mock.calls.map(call => call[0])).toEqual(['c', 'a', 't'])

    fireEvent.click(screen.getByRole('button', { name: 'a' }))
    expect(onChangeDraft).toHaveBeenLastCalledWith('ct')

    fireEvent.click(screen.getByRole('button', { name: zh.phonicsTrackClear }))
    expect(onChangeDraft).toHaveBeenLastCalledWith('')
    expect(screen.getByText(zh.phonicsTrackEmpty)).toBeTruthy()
  })
})

describe('ChineseRadicalWorkshop', () => {
  it('snaps the correct two blocks, reports mismatches without filling the draft, and shuffles deterministically', () => {
    const onUseScaffold = vi.fn()
    const onChangeDraft = vi.fn()
    const props = { itemId: 'item-qing', term: '清', onUseScaffold, onChangeDraft, t }
    const view = render(<ChineseRadicalWorkshop {...props} />)

    expect(screen.queryByText(/三点水/u)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: zh.radicalWorkshopOpen }))
    expect(onUseScaffold).toHaveBeenCalledOnce()
    expect(screen.getByText(/三点水/u)).toBeTruthy()

    const firstOrder = tileOrder(view.container, 'data-radical-tile')
    expect(firstOrder).toHaveLength(4)
    view.unmount()
    const second = render(<ChineseRadicalWorkshop {...props} />)
    fireEvent.click(screen.getByRole('button', { name: zh.radicalWorkshopOpen }))
    expect(tileOrder(second.container, 'data-radical-tile')).toEqual(firstOrder)

    const wrongPart = Array.from(second.container.querySelectorAll<HTMLButtonElement>('[data-radical-tile]'))
      .map(button => button.textContent ?? '')
      .find(text => text !== '氵' && text !== '青')
    expect(wrongPart).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '氵' }))
    fireEvent.click(screen.getByRole('button', { name: wrongPart! }))
    expect(screen.getByText(zh.radicalWrong)).toBeTruthy()
    expect(onChangeDraft).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '氵' }))
    fireEvent.click(screen.getByRole('button', { name: '青' }))
    expect(onChangeDraft).toHaveBeenLastCalledWith('清')
    expect(screen.getByText(zh.radicalSnap.replace('{char}', '清'))).toBeTruthy()
    expect(second.container.querySelector('[data-radical-solved="清"]')?.textContent).toBe('清')
  })
})

describe('PracticeRunner play skin integration', () => {
  it('marks usedHint honestly when the English syllable track scaffold is expanded and syncs assembled text to the draft', async () => {
    const prepared: PracticePrepared = {
      kind: 'items',
      title: '英语拼写练习',
      subject: 'english',
      selection: { kind: 'mistake', mistakeId: 'm1', revision: 1 },
      items: [{
        id: 'eng-1',
        prompt: '根据意思拼写单词',
        checkKind: 'english-spell',
        acceptedAnswers: ['cat'],
        hints: [],
      }],
    }
    const record = recordMock(prepared)
    const actions = makeActions(prepared, record)
    render(<PracticeRunner
      sessionId={s1}
      selection={prepared.selection}
      actions={actions}
      escalateToTutor={async () => {}}
      onDone={() => {}}
      notify={() => {}}
      t={t}
    />)

    await screen.findByText('根据意思拼写单词')
    fireEvent.click(screen.getByRole('button', { name: zh.phonicsTrackOpen }))
    fireEvent.click(screen.getByRole('button', { name: 'c' }))
    fireEvent.click(screen.getByRole('button', { name: 'a' }))
    fireEvent.click(screen.getByRole('button', { name: 't' }))
    expect((screen.getByLabelText(zh.tutoringAnswer) as HTMLTextAreaElement).value).toBe('cat')

    fireEvent.click(screen.getByRole('button', { name: zh.packCheckAnswer }))
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
    expect(record.mock.calls[0]![1].usedHint).toBe(true)
    expect(record.mock.calls[0]![1].answer).toBe('cat')
  })

  it('marks usedHint honestly for the Chinese radical workshop and hides play skins during exam quiet', async () => {
    const prepared: PracticePrepared = {
      kind: 'items',
      title: '语文听写练习',
      subject: 'chinese',
      selection: { kind: 'mistake', mistakeId: 'm2', revision: 1 },
      items: [{
        id: 'zh-1',
        prompt: '看拼音写汉字',
        checkKind: 'chinese-dictate',
        acceptedAnswers: ['清'],
        hints: [],
      }],
    }
    const record = recordMock(prepared)
    const actions = makeActions(prepared, record)
    render(<PracticeRunner
      sessionId={s1}
      selection={prepared.selection}
      actions={actions}
      escalateToTutor={async () => {}}
      onDone={() => {}}
      notify={() => {}}
      t={t}
    />)

    await screen.findByText('看拼音写汉字')
    expect(screen.getByRole('button', { name: zh.radicalWorkshopOpen })).toBeTruthy()
    act(() => setCompanionExamQuiet(true))
    await waitFor(() => expect(screen.queryByRole('button', { name: zh.radicalWorkshopOpen })).toBeNull())
    act(() => setCompanionExamQuiet(false))

    fireEvent.click(screen.getByRole('button', { name: zh.radicalWorkshopOpen }))
    fireEvent.click(screen.getByRole('button', { name: '氵' }))
    fireEvent.click(screen.getByRole('button', { name: '青' }))
    expect((screen.getByLabelText(zh.tutoringAnswer) as HTMLTextAreaElement).value).toBe('清')

    fireEvent.click(screen.getByRole('button', { name: zh.packCheckAnswer }))
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
    expect(record.mock.calls[0]![1].usedHint).toBe(true)
  })
})
