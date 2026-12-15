/** Hands-free sequential dictation broadcaster for Chinese and English paper/online dictation sheets. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ExamQuestion, StudentSessionId } from '../types.ts'
import { chineseGradeDefaults } from '../chinese-wordbook/grade-band.ts'
import { englishGradeDefaults } from '../vocabulary/grade-band.ts'
import { useTextSpeaker, type SpeakText } from './english-speech.ts'
import type { ExamTranslate } from './exams-copy.ts'
import css from './exams.module.css'
import { setStudyAudio } from './companion/companion-bus.ts'

/**
 * Automatically read Chinese or English dictation prompts in sequence with configurable repeats and pause intervals.
 * Strictly hides target answers so learners can write independently on printed tianzi or four-line sheets.
 */
export function DictationPlayer({
  questions,
  sessionId,
  synthesizeSpeech,
  learnerGrade,
  subject = 'chinese',
  t,
}: {
  questions: readonly ExamQuestion[]
  sessionId: StudentSessionId
  synthesizeSpeech?: SpeakText | undefined
  learnerGrade?: string | undefined
  subject?: 'chinese' | 'english'
  t: ExamTranslate
}) {
  const isEnglish = subject === 'english'
  const playable = questions
    .map((question, number) => ({ question, number: number + 1, text: question.audioPrompt?.kind === 'tts' ? question.audioPrompt.text : undefined }))
    .filter((item): item is { question: ExamQuestion; number: number; text: string } => Boolean(item.text))

  const defaults = isEnglish ? englishGradeDefaults(learnerGrade) : chineseGradeDefaults(learnerGrade)
  const [repeats, setRepeats] = useState<1 | 2 | 3>(defaults.dictationRepeats)
  const [pauseSeconds, setPauseSeconds] = useState<5 | 8 | 10 | 15>(defaults.dictationPauseSeconds)
  const [slow, setSlow] = useState<boolean>(defaults.dictationSlowSpeed)
  const [index, setIndex] = useState(0)
  const [running, setRunning] = useState(false)
  const [repeatRound, setRepeatRound] = useState(1)
  const [countdown, setCountdown] = useState(0)

  const speaker = useTextSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined)
  const activeRef = useRef(false)
  const runIdRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const timerResolveRef = useRef<(() => void) | undefined>(undefined)

  useEffect(() => {
    setRepeats(defaults.dictationRepeats)
    setPauseSeconds(defaults.dictationPauseSeconds)
    setSlow(defaults.dictationSlowSpeed)
  }, [defaults.band])

  function stopPlayback() {
    setStudyAudio(activeRef, false)
    activeRef.current = false
    runIdRef.current += 1
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = undefined }
    const pendingResolve = timerResolveRef.current
    timerResolveRef.current = undefined
    pendingResolve?.()
    speaker.stop()
    setRunning(false)
    setCountdown(0)
  }

  useEffect(() => () => stopPlayback(), [])

  async function waitSeconds(seconds: number, runId: number): Promise<boolean> {
    for (let left = seconds; left > 0; left -= 1) {
      if (!activeRef.current || runIdRef.current !== runId) return false
      setCountdown(left)
      await new Promise<void>(resolve => {
        timerResolveRef.current = resolve
        timerRef.current = setTimeout(() => {
          timerRef.current = undefined
          if (timerResolveRef.current === resolve) timerResolveRef.current = undefined
          resolve()
        }, 1000)
      })
    }
    setCountdown(0)
    return activeRef.current && runIdRef.current === runId
  }

  async function runFrom(startIndex: number) {
    stopPlayback()
    if (!playable.length) return
    const runId = ++runIdRef.current
    activeRef.current = true
    setStudyAudio(activeRef, true)
    setRunning(true)

    for (let i = startIndex; i < playable.length; i += 1) {
      if (!activeRef.current || runIdRef.current !== runId) break
      setIndex(i)
      const item = playable[i]!
      for (let rep = 1; rep <= repeats; rep += 1) {
        if (!activeRef.current || runIdRef.current !== runId) break
        setRepeatRound(rep)
        const spoken = isEnglish ? `Number ${item.number}. ${item.text}` : `第${item.number}题。${item.text}`
        await speaker.speak(`dictation:${item.question.id}:${rep}:${runId}`, spoken, { slow, language: isEnglish ? 'en' : 'zh', waitForEnd: true })
        if (!activeRef.current || runIdRef.current !== runId) break
        if (rep < repeats) {
          const ok = await waitSeconds(2, runId)
          if (!ok) break
        }
      }
      if (!activeRef.current || runIdRef.current !== runId) break
      if (i < playable.length - 1) {
        const ok = await waitSeconds(pauseSeconds, runId)
        if (!ok) break
      }
    }
    if (runIdRef.current === runId) {
      setStudyAudio(activeRef, false)
      activeRef.current = false
      setRunning(false)
      setCountdown(0)
    }
  }

  if (!playable.length) return null
  const current = playable[Math.min(index, playable.length - 1)]!

  return <section className={`${css.section} ${css.screenOnly}`} aria-label={t('dictationPlayerTitle')}>
    <div className={css.between}>
      <div>
        <h3>{t('dictationPlayerTitle')}</h3>
        <p className={css.note}>{t(isEnglish ? 'dictationPlayerEnglishHelp' : 'dictationPlayerHelp')}</p>
      </div>
      <span className={css.state}>
        {t('dictationPlayerProgress')
          .replace('{n}', String(current.number))
          .replace('{total}', String(playable.length))
          .replace('{rep}', String(repeatRound))
          .replace('{maxRep}', String(repeats))}
        {countdown > 0 ? ` · ${t('dictationPlayerPauseLeft').replace('{s}', String(countdown))}` : ''}
      </span>
    </div>
    <div className={css.choice}>
      <label style={{ whiteSpace: 'nowrap' }}>{t('dictationPlayerRepeats')}
        <select disabled={running} value={repeats} onChange={event => setRepeats(Number(event.target.value) as 1 | 2 | 3)}>
          {([1, 2, 3] as const).map(n => <option key={n} value={n}>{t('dictationPlayerTimes').replace('{n}', String(n))}</option>)}
        </select>
      </label>
      <label style={{ whiteSpace: 'nowrap' }}>{t('dictationPlayerPause')}
        <select disabled={running} value={pauseSeconds} onChange={event => setPauseSeconds(Number(event.target.value) as 5 | 8 | 10 | 15)}>
          {([5, 8, 10, 15] as const).map(s => <option key={s} value={s}>{s}s</option>)}
        </select>
      </label>
      <label style={{ whiteSpace: 'nowrap' }}><input type="checkbox" disabled={running} checked={slow} onChange={event => setSlow(event.target.checked)} />{t('listeningSlow')}</label>
    </div>
    <div className={css.actions}>
      <Button size="sm" variant="primary" onClick={() => { if (running) stopPlayback(); else void runFrom(index) }}>{t(running ? 'dictationPlayerStop' : 'dictationPlayerStart')}</Button>
      <Button size="sm" variant="outline" disabled={index <= 0} onClick={() => { const next = Math.max(0, index - 1); setIndex(next); if (running) void runFrom(next) }}>{t('dictationPlayerPrev')}</Button>
      <Button size="sm" variant="outline" onClick={() => void runFrom(index)}>{t('dictationPlayerRepeat')}</Button>
      <Button size="sm" variant="outline" disabled={index >= playable.length - 1} onClick={() => { const next = Math.min(playable.length - 1, index + 1); setIndex(next); if (running) void runFrom(next) }}>{t('dictationPlayerNext')}</Button>
    </div>
    {speaker.error && <p className={css.error} role="alert">{speaker.error}</p>}
  </section>
}
