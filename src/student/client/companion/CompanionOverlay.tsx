/** Global shell.overlay companion dock so the 3D companion can stay visible at bottom-right or bottom-left across views. */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS } from '../locales.ts'
import { CompanionStage } from './CompanionStage.tsx'
import {
  isCompanionExamQuiet,
  readCompanionContext,
  readCompanionPrefs,
  subscribeCompanionBus,
} from './companion-bus.ts'
import { observeStudyMedia } from './audio-priority.ts'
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

  useEffect(observeStudyMedia, [])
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
  if (!context || prefs.placement === 'sidebar' || (prefs.placement === 'auto' && context.embedded) || examQuiet) return null

  // The shell overlay sits beneath the workbench tab's own stacking context.
  return createPortal(<div className={`${css.floatingDock} study-surface`} data-companion-dock={prefs.placement}>
    <CompanionStage key={context.sessionId} {...context} floating visible t={t} />
  </div>, document.body)
}
