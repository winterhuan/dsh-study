/** Global shell.overlay companion dock so the 3D companion can stay visible at bottom-right or bottom-left across views. */
import { useEffect, useState } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS } from '../locales.ts'
import { CompanionStage } from './CompanionStage.tsx'
import {
  isCompanionExamQuiet,
  readCompanionContext,
  readCompanionPrefs,
  subscribeCompanionBus,
} from './companion-bus.ts'
import css from './companion.module.css'

/** Render the floating 3D companion at bottom-right or bottom-left whenever a Student session is active and not docked in the sidebar.
 * @param props - Shell overlay runtime and studentDesk locale helper.
 * @returns Floating dock container or null when docked inside the sidebar or silenced during formal exams.
 */
export function CompanionOverlay({ t }: PropsRuntime<'shell.overlay'> & PropsLocale<typeof NS>) {
  const [snapshot, setSnapshot] = useState(() => ({
    prefs: readCompanionPrefs(),
    context: readCompanionContext(),
    examQuiet: isCompanionExamQuiet(),
  }))

  useEffect(() => {
    const sync = () => setSnapshot({
      prefs: readCompanionPrefs(),
      context: readCompanionContext(),
      examQuiet: isCompanionExamQuiet(),
    })
    sync()
    return subscribeCompanionBus(sync)
  }, [])

  const { prefs, context, examQuiet } = snapshot
  if (!context || prefs.placement === 'sidebar' || examQuiet) return null

  const positionClass = prefs.placement === 'bottom-left' ? css.dockBottomLeft : css.dockBottomRight
  return <div className={css.floatingDock + ' ' + positionClass} data-companion-dock={prefs.placement}>
    <CompanionStage
      floating
      sessionId={context.sessionId}
      visible
      working={context.working}
      rewardTheme={context.rewardTheme}
      pendingRewards={context.pendingRewards}
      showOnboarding={context.showOnboarding}
      inProgressExamTitle={context.inProgressExamTitle}
      resumeListeningSentence={context.resumeListeningSentence}
      resumeRecitationSentence={context.resumeRecitationSentence}
      recommendedTopicTitle={context.recommendedTopicTitle}
      readyCourseTitle={context.readyCourseTitle}
      synthesize={context.synthesize}
      onAction={context.onAction}
      t={t}
    />
  </div>
}
