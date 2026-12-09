import { useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { z } from 'zod'
import { NS } from './locales.ts'
import { knowledgeAddress } from './resource.ts'
import css from './learning.module.css'

/** Play the selected library recording from its tutoring turn. */
function TutoringAudio({ source, sessionId, useResource, t }: PropsRuntime<'conversation.chat.user.before'> & PropsLocale<typeof NS>) {
  const [load, setLoad] = useState(0)
  const selection = audioSource.safeParse(source).data?.studentAudio
  const address = selection && load ? knowledgeAddress(sessionId, { kind: 'audio', bookId: selection.bookId, audioId: selection.audioId, sha256: selection.sha256 }, load) : ''
  const audio = useResource<'student-knowledge'>(address)
  if (!selection) return null
  if (audio.value?.kind === 'audio') return <audio className={css.tutoringAudio} controls preload="metadata" aria-label={t('learningRecording')} src={`data:${audio.value.mediaType};base64,${audio.value.data}`} />
  return <div className={css.actions}>
    <Button size="sm" variant="outline" disabled={!!load && !audio.failure} onClick={() => setLoad(value => value + 1)}>{t(load && !audio.failure ? 'learningLoadingRecording' : 'learningLoadRecording')}</Button>
    {audio.failure && <span role="alert">{audio.failure.message}</span>}
  </div>
}

const audioSource = z.object({ studentAudio: z.object({ bookId: z.string(), audioId: z.string(), sha256: z.string() }) })

/** Mount the recording player on user messages that carry verified listening material. */
export function registerTutoringAudio(context: Context): void {
  context.slots.inject('conversation.chat.user.before', () => context.slots.register({
    name: 'conversation.chat.user.before', registrant: 'student-tutoring-audio', priority: -10, locale: NS,
    select: ({ source }) => audioSource.safeParse(source).success ? {} : null,
  }, TutoringAudio))
}
