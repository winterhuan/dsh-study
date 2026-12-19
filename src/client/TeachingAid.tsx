import { lazy, Suspense } from 'react'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS } from '../student/client/locales.ts'
import { OpenmaicCard } from './OpenmaicCard.tsx'
import { WidgetCard } from './WidgetCard.tsx'
import { SlideCard } from './SlideCard.tsx'
import type { PracticePackHandlers } from './PracticePackCard.tsx'
import type { ExplainerHandlers } from './ExplainerCard.tsx'

const LazyPracticePackCard = lazy(() => import('./PracticePackCard.tsx').then(mod => ({ default: mod.PracticePackCard })))
const LazyExplainerCard = lazy(() => import('./ExplainerCard.tsx').then(mod => ({ default: mod.ExplainerCard })))

type Props = Pick<ToolCallViewProps, 'toolName' | 'callId' | 'block'> & PropsLocale<typeof NS> & PracticePackHandlers & ExplainerHandlers

/** Render the persisted teaching result in either the transcript or the Student reply. */
export function TeachingAid(props: Props) {
  switch (props.toolName) {
    case 'openmaic_render': return <OpenmaicCard {...props} />
    case 'openmaic_widget': return <WidgetCard {...props} />
    case 'openmaic_slide': return <SlideCard {...props} />
    case 'study_practice_pack': return <Suspense fallback={null}><LazyPracticePackCard {...props} /></Suspense>
    case 'study_explainer': return <Suspense fallback={null}><LazyExplainerCard {...props} /></Suspense>
    default: return null
  }
}

/** Keep a single interactive instance beneath Student replies; other presets retain their toolviews. */
export function TeachingAidToolView(props: ToolCallViewProps & PropsLocale<typeof NS>) {
  const preset = props.useSessions(state => state.byId[props.sessionId]?.projectionValues?.agentPreset)
  if (preset === 'student' && 'kind' in props.block && !props.block.isError) return <p>{props.t('teachingAidBelow')}</p>
  return <TeachingAid {...props} />
}
