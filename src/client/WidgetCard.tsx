/**
 * Keyed toolview for `openmaic_widget`: renders a complete OpenMAIC widget
 * document inside `<iframe sandbox="allow-scripts">` with an expand modal.
 * @module @openmaic/dsh-openmaic/client/WidgetCard
 */

import { useMemo, useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './teaching-card.module.css'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS, Translate } from '../student/client/locales.ts'
import { widgetMetaFrom, type WidgetMeta } from '../widget-meta.ts'
import { cardFrameStyle, cardHeaderStyle, resolveToolCard, useFrameHeight } from './card-frame.ts'
import { buildWidgetDoc } from './shell.ts'

const MIN_HEIGHT = 280
const HEIGHT_CAP = 1600

function WidgetFrame({ meta, callId, reportToken = callId, height }: { meta: WidgetMeta; callId: string; reportToken?: string; height?: number | string }) {
  const doc = useMemo(() => buildWidgetDoc(meta.html, callId, reportToken), [meta.html, callId, reportToken])
  return (
    <iframe
      data-openmaic-call={callId}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      title={meta.title}
      srcDoc={doc}
      style={{ ...cardFrameStyle, ...(height !== undefined ? { height } : {}) }}
    />
  )
}

function Frame({ meta, callId, t }: { t: Translate; meta: WidgetMeta; callId: string }) {
  const height = useFrameHeight(callId, MIN_HEIGHT, HEIGHT_CAP)
  const [expanded, setExpanded] = useState(false)
  return (
    <div className="study-surface">
      <div style={cardHeaderStyle}>
        <span style={{ fontWeight: 500 }}>{meta.title}</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('openmaicBrand')} · {meta.widgetType}</span>
        <Button type="button" size="sm" variant="outline" style={{ marginLeft: 'auto' }} onClick={() => setExpanded(true)}>{t('openmaicExpand')}</Button>
      </div>
      <WidgetFrame meta={meta} callId={callId} height={height} />
      <Modal open={expanded} onClose={() => setExpanded(false)} title={meta.title} closeLabel={t('openmaicClose')} className={css.modal}>
        <div className={`${css.content} study-surface`}><WidgetFrame meta={meta} callId={callId} reportToken={`${callId}:modal`} height="100%" /></div>
      </Modal>
    </div>
  )
}

/**
 * Keyed toolview for the `openmaic_widget` tool.
 * @param props - Tool call identity, block state, and locale translator.
 * @returns The sandboxed widget card or a single-line status/error header.
 */
export function WidgetCard({ callId, block, t }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS>) {
  const resolved = resolveToolCard(block, widgetMetaFrom, {
    loading: t('openmaicGeneratingWidget'),
    failed: t('openmaicWidgetFailed'),
    brand: t('openmaicBrand'),
  })
  return resolved.ok ? <Frame meta={resolved.meta} callId={callId} t={t} /> : <div style={cardHeaderStyle}>{resolved.text}</div>
}
