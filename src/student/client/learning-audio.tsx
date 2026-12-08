/** Sentence playback uses the reviewed version retained by the activity and never resumes automatically. */
import { useCallback, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ActivityCheckpoint, LearningActivity } from '../learning/activity-schema.ts'
import type { StudentSessionId } from '../types.ts'
import type { Translate } from './locales.ts'
import { learningAssetAddress } from './learning-asset.ts'
import css from './learning.module.css'

export function LearningAudio({ activity, checkpoint, sessionId, useResource, change, event, t }: Pick<PropsRuntime<'student.desk'>, 'useResource'> & { activity: LearningActivity; checkpoint: ActivityCheckpoint; sessionId: StudentSessionId; change(value: ActivityCheckpoint): void; event(kind: 'played' | 'read-aloud' | 'not-heard' | 'heard', segmentId?: string): void; t: Translate }) {
  const [opened, setOpened] = useState(false), [error, setError] = useState(''), [current, setCurrent] = useState<string>()
  const recording = activity.source.audio!, transcript = activity.source.transcript
  const player = useRef<HTMLAudioElement | null>(null), lastSaved = useRef(0), played = useRef(false)
  const bindPlayer = useCallback((node: HTMLAudioElement | null) => { player.current?.pause(); player.current = node }, [])
  const resource = useResource<'student-learning-asset'>(opened ? learningAssetAddress(sessionId, activity.id, recording.sha256) : '')
  const segments = transcript?.state === 'reviewed' ? transcript.segments : [], selected = segments.find(s => s.id === checkpoint.segmentId)
  const paused = activity.state !== 'active'
  function remember() { const audio = player.current; if (audio) { lastSaved.current = performance.now(); change({ ...checkpoint, audioPosition: Math.min(audio.currentTime, recording.duration) }) } }
  function select(id: string) {
    const segment = segments.find(s => s.id === id), position = segment?.start ?? 0
    if (player.current) { player.current.pause(); player.current.currentTime = position }
    change({ ...checkpoint, segmentId: segment?.id, audioPosition: position }); setCurrent(segment?.id)
  }
  return <section className={css.panel} aria-label={t('learningSentence')}>
    <h3>{recording.title}</h3>
    {!opened ? <Button variant="outline" onClick={() => setOpened(true)}>{t('learningPlay')}</Button> : resource.value ? <audio controls preload="metadata" aria-label={recording.title}
      ref={bindPlayer}
      src={`data:${resource.value.mediaType};base64,${resource.value.data}`}
      onLoadedMetadata={event => { event.currentTarget.currentTime = Math.min(checkpoint.audioPosition, recording.duration); event.currentTarget.playbackRate = checkpoint.speed }}
      onPlay={ev => { if (paused) { ev.currentTarget.pause(); return }; if (!played.current) { played.current = true; event('played') } }}
      onPause={remember} onSeeked={remember} onError={() => setError(t('learningAudioFailed'))}
      onTimeUpdate={ev => {
        const audio = ev.currentTarget
        setCurrent(segments.find(s => audio.currentTime >= s.start && audio.currentTime < s.end)?.id)
        if (paused) { audio.pause(); return }
        if (selected && audio.currentTime >= selected.end) { if (checkpoint.loop) audio.currentTime = selected.start; else { audio.pause(); audio.currentTime = selected.start } }
        if (performance.now() - lastSaved.current >= 4000) remember()
      }} onEnded={() => { if (checkpoint.loop && !selected && !paused && player.current) { player.current.currentTime = 0; void player.current.play().catch(() => setError(t('learningAudioFailed'))) } }} /> : <div className={css.loading} aria-busy="true"><span /></div>}
    {(error || resource.failure) && <p role="alert">{error || resource.failure?.message}</p>}
    <div className={css.actions}><label>{t('learningSpeed')} <select value={checkpoint.speed} disabled={paused} onChange={ev => { const speed = Number(ev.target.value); if (player.current) player.current.playbackRate = speed; change({ ...checkpoint, speed }) }}>{[0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label>
      <label><input type="checkbox" disabled={paused} checked={checkpoint.loop} onChange={e => change({ ...checkpoint, loop: e.target.checked })} />{t('learningLoop')}</label>
      {!!segments.length && <label><input type="checkbox" checked={checkpoint.hideText} onChange={e => change({ ...checkpoint, hideText: e.target.checked })} />{t('learningHide')}</label>}
    </div>
    {segments.length ? <><div className={css.sentences}><Button variant="ghost" onClick={() => select('')} disabled={paused}>{t('learningWhole')}</Button>{segments.map((s, i) => <Button key={s.id} variant={checkpoint.segmentId === s.id ? 'outline' : 'ghost'} className={current === s.id ? css.current : undefined} disabled={paused} onClick={() => select(s.id)}>{checkpoint.hideText ? `${i + 1} · ${s.start.toFixed(1)}–${s.end.toFixed(1)}` : s.text}</Button>)}</div>
      {selected && <div className={css.actions}><Button size="sm" disabled={paused} onClick={() => event('not-heard', selected.id)}>{t('learningNotHeard')}</Button><Button size="sm" variant="outline" disabled={paused} onClick={() => event('heard', selected.id)}>{t('learningHeard')}</Button></div>}</> : <p className={css.muted}>{t(transcript?.state === 'draft' ? 'learningTranscriptDraft' : transcript?.state === 'stale' ? 'learningTranscriptStale' : 'learningTranscriptMissing')}</p>}
    <div><Button size="sm" variant="outline" disabled={paused} onClick={() => event('read-aloud', selected?.id)}>{t('learningReadAloud')}</Button><p className={css.muted}>{t('learningReadHelp')}</p></div>
  </section>
}
