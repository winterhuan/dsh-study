/**
 * Live streaming code preview docked under the composer: while the model is
 * still generating an `openmaic_widget` call, the accumulated `html` argument
 * stream is decoded and shown as monospace code in a card. Once the call
 * settles, this unmounts and the transcript's WidgetCard renders the document.
 *
 * @module @openmaic/dsh-openmaic/client/StreamingWidgetPreview
 */

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react'
import type { PropsRuntime, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: pulls the `conversation.input.dock` SlotMap declaration.
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ToolChatData } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { NS, Translate } from '../student/client/locales.ts'
import { OPENMAIC_WIDGET_TOOL_NAME } from '../widget-meta.ts'

type StreamingWidgetPreviewProps = PropsRuntime<'conversation.input.dock'> & PropsLocale<typeof NS>

const EMPTY_TOOLS: readonly ToolChatData[] = []
const emptyTools = () => EMPTY_TOOLS
const noSubscription = () => () => {}

const wrapStyle: CSSProperties = { margin: '6px auto 2px', maxWidth: 760, width: '100%' }

const labelStyle: CSSProperties = {
  fontSize: 'var(--study-text-xs, 12px)',
  color: 'var(--study-ink-secondary, var(--dsw-alias-label-secondary))',
  margin: '0 0 4px',
}

const codeStyle: CSSProperties = {
  margin: 0,
  padding: '8px 10px',
  maxHeight: 200,
  overflow: 'auto',
  borderRadius: 'var(--study-radius-md, 10px)',
  border: '1px solid var(--study-border, var(--dsw-alias-border-l2, rgba(0 0 0 / 10%)))',
  background: 'var(--study-paper-bg, var(--dsw-alias-bg-layer-1, transparent))',
  color: 'var(--study-ink, var(--dsw-alias-label-primary, inherit))',
  font: '11px/1.5 var(--study-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
}

/**
 * Dock entry: mounts exactly while the streaming partial carries an
 * `openmaic_widget` tool-call block, and shows the widget HTML as it streams.
 */
export function StreamingWidgetPreview({ useConversation, t }: StreamingWidgetPreviewProps) {
  const source = useConversation(value => {
    const chat = value.views.get('chat')
    const turn = chat?.timeline.turnOrder.at(-1)
    return turn === undefined ? undefined : chat?.nodes.turnDataSource(turn, 'tool-call')
  })
  const tools = useSyncExternalStore(source?.subscribe ?? noSubscription, source?.getSnapshot ?? emptyTools)
  let html: string | undefined
  for (const { root } of tools) {
    if ('phase' in root && root.phase === 'preparing' && root.name === OPENMAIC_WIDGET_TOOL_NAME) html = root.args.text('html')
  }
  if (html === undefined || html.trim() === '') return null

  return <Preview html={html} t={t} />
}

function Preview({ html, t }: { html: string; t: Translate }) {
  const preRef = useRef<HTMLPreElement | null>(null)
  useEffect(() => {
    const el = preRef.current
    if (el !== null) el.scrollTop = el.scrollHeight
  }, [html])
  return (
    <div style={wrapStyle} className="study-surface">
      <div style={labelStyle}>{t('openmaicGeneratingWidget')}</div>
      <pre ref={preRef} style={codeStyle}>{html}</pre>
    </div>
  )
}
