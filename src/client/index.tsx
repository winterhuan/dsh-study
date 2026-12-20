/**
 * dsh-openmaic, browser half: registers the settled teaching card under the
 * `openmaic_render` key of the atomic toolview hole. Clients without this half
 * degrade to the tool's generic result text by the documented toolview
 * fallback, so TUI and headless surfaces keep working.
 *
 * @module @openmaic/dsh-openmaic/client
 */

import type { Context } from '@deepseek-ai/cordis'
// Type-only: pulls the `tool.call.toolview` and `conversation.input.dock` SlotMap declarations.
import type {} from '@deepseek-ai/dsh-client-ui-tool/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { NS } from '../student/client/locales.ts'
import * as StudyClient from '../student/client/sidebar.tsx'
import '../student/client/plugin.css'
import { TeachingAidToolView } from './TeachingAid.tsx'
import { StreamingWidgetPreview } from './StreamingWidgetPreview.tsx'

export const name = 'dsh-study'

export const inject = ['slots']

/**
 * Register the keyed toolviews and the streaming dock preview. Waiting on the
 * holes' declarations mirrors the official registrants: entry application
 * order is loader-driven, and a direct register racing the declaration fails
 * boot.
 * @param ctx - client root context.
 */
export function apply(ctx: Context): void {
  ctx.plugin(StudyClient)
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
    { name: 'tool.call.toolview', key: 'openmaic_render', locale: NS },
    TeachingAidToolView,
  ))
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
    { name: 'tool.call.toolview', key: 'openmaic_widget', locale: NS },
    TeachingAidToolView,
  ))
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
    { name: 'tool.call.toolview', key: 'openmaic_slide', locale: NS },
    TeachingAidToolView,
  ))
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
    { name: 'tool.call.toolview', key: 'study_practice_pack', locale: NS },
    TeachingAidToolView,
  ))
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
    { name: 'tool.call.toolview', key: 'study_explainer', locale: NS },
    TeachingAidToolView,
  ))
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
    { name: 'tool.call.toolview', key: 'study_3d_lab', locale: NS },
    TeachingAidToolView,
  ))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register(
    { name: 'conversation.input.dock', id: 'openmaic-widget-stream', order: 30, locale: NS },
    StreamingWidgetPreview,
  ))
}
