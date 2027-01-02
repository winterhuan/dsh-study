/**
 * dsh-openmaic browser half: registers keyed teaching toolviews and the
 * streaming widget preview dock.
 * @module @openmaic/dsh-openmaic/client
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-tool/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { NS } from '../student/client/locales.ts'
import * as StudyClient from '../student/client/app/register.tsx'
import '../student/client/design-system/tokens.css'
import '../student/client/design-system/reset.css'
import '../student/client/plugin.css'
import { TeachingAidToolView } from './TeachingAid.tsx'
import { StreamingWidgetPreview } from './StreamingWidgetPreview.tsx'

export const name = 'dsh-study'
export const inject = ['slots']

const TOOL_VIEW_KEYS = [
  'openmaic_render',
  'openmaic_widget',
  'openmaic_slide',
  'study_practice_pack',
  'study_explainer',
  'study_3d_lab',
] as const

/**
 * Register the keyed toolviews and the streaming dock preview.
 * @param ctx - client root context.
 */
export function apply(ctx: Context): void {
  ctx.plugin(StudyClient)
  for (const key of TOOL_VIEW_KEYS) {
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
      { name: 'tool.call.toolview', key, locale: NS },
      TeachingAidToolView,
    ))
  }
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register(
    { name: 'conversation.input.dock', id: 'openmaic-widget-stream', order: 30, locale: NS },
    StreamingWidgetPreview,
  ))
}
