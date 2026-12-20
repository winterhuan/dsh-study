import { lazy, Suspense } from 'react'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS } from '../student/client/locales.ts'
import { OpenmaicCard } from './OpenmaicCard.tsx'
import { WidgetCard } from './WidgetCard.tsx'
import { SlideCard } from './SlideCard.tsx'
import type { PracticePackHandlers } from './PracticePackCard.tsx'
import type { ExplainerHandlers } from './ExplainerCard.tsx'
import type { Lab3dHandlers } from './Lab3dCard.tsx'

const LazyPracticePackCard = lazy(() => import('./PracticePackCard.tsx').then(mod => ({ default: mod.PracticePackCard })))
const LazyExplainerCard = lazy(() => import('./ExplainerCard.tsx').then(mod => ({ default: mod.ExplainerCard })))
const LazyLab3dCard = lazy(() => import('./Lab3dCard.tsx').then(mod => ({ default: mod.Lab3dCard })))

type Props = Pick<ToolCallViewProps, 'toolName' | 'callId' | 'block'> & PropsLocale<typeof NS> & PracticePackHandlers & ExplainerHandlers & Lab3dHandlers

/**
 * Render a persisted teaching result without eagerly loading interactive scene engines.
 * @param props - Result identity, locale and optional session-bound practice, speech and tutoring callbacks.
 * @returns The tool's teaching card, or nothing for unsupported tools.
 */
export function TeachingAid(props: Props) {
  switch (props.toolName) {
    case 'openmaic_render': return <OpenmaicCard {...props} />
    case 'openmaic_widget': return <WidgetCard {...props} />
    case 'openmaic_slide': return <SlideCard {...props} />
    case 'study_practice_pack': return <Suspense fallback={null}><LazyPracticePackCard {...props} /></Suspense>
    case 'study_explainer': return <Suspense fallback={null}><LazyExplainerCard {...props} /></Suspense>
    case 'study_3d_lab': return <Suspense fallback={null}><LazyLab3dCard {...props} /></Suspense>
    default: return null
  }
}

/** Keep a single interactive instance beneath Student replies; other presets retain their toolviews. */
export function TeachingAidToolView(props: ToolCallViewProps & PropsLocale<typeof NS>) {
  const preset = props.useSessions(state => state.byId[props.sessionId]?.projectionValues?.agentPreset)
  if (preset === 'student' && 'kind' in props.block && !props.block.isError) return <p>{props.t('teachingAidBelow')}</p>
  return <TeachingAid {...props} />
}
