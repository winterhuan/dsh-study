/**
 * The `openmaic_render` toolview: renders the persisted fragment from the
 * call's durable meta inside `<iframe sandbox="allow-scripts">` with the
 * frame's own CSP. Replay-stable by construction: everything drawn derives
 * from the logged call slice, never from a fragment file.
 *
 * Theme bridge and height sizing mirror dsh-visualize: the card resolves the
 * host `--dsw-alias-*` tokens at render time, and the frame posts its scroll
 * height back so the card sizes the iframe to its content.
 *
 * @module @openmaic/dsh-openmaic/client/OpenmaicCard
 */

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS, Translate } from '../student/client/locales.ts'
import { openmaicMetaFrom, type OpenmaicMeta } from '../fragment.ts'
import { buildFrameDoc, HEIGHT_EVENT_TYPE } from './shell.ts'
import { resolveTheme } from './theme.ts'

/** Iframe height bounds; content beyond the cap scrolls inside the frame. */
const MIN_HEIGHT = 48
const HEIGHT_CAP = 800

const headerStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 12,
  color: 'var(--dsw-alias-label-secondary)',
  margin: '2px 0 6px',
  overflow: 'hidden',
  whiteSpace: 'nowrap',
}

const frameStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  border: 0,
  background: 'transparent',
  colorScheme: 'normal',
}

/** First text line of the durable result content, for the error row. */
function firstResultLine(content: readonly { type: string; text?: string }[], fallback: string): string {
  for (const block of content) {
    if (block.type === 'text' && typeof block.text === 'string' && block.text.length > 0) {
      const newline = block.text.indexOf('\n')
      return newline === -1 ? block.text : block.text.slice(0, newline)
    }
  }
  return fallback
}

/** The settled, well-formed card: header line plus the sandboxed frame. */
function Frame({ meta, callId, t }: { t: Translate; meta: OpenmaicMeta; callId: string }) {
  const [theme, setTheme] = useState(() => resolveTheme())
  const [height, setHeight] = useState(MIN_HEIGHT)

  useEffect(() => {
    const sync = () => {
      const next = resolveTheme()
      setTheme(current => JSON.stringify(current) === JSON.stringify(next) ? current : next)
    }
    const filter = ['class', 'data-theme', 'data-color-scheme', 'style']
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: filter })
    observer.observe(document.body, { attributes: true, attributeFilter: filter })
    const media = matchMedia('(prefers-color-scheme: dark)')
    media.addEventListener('change', sync)
    return () => {
      observer.disconnect()
      media.removeEventListener('change', sync)
    }
  }, [])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data: unknown = event.data
      if (typeof data !== 'object' || data === null) return
      const report = data as { type?: unknown; token?: unknown; height?: unknown }
      if (report.type !== HEIGHT_EVENT_TYPE || report.token !== callId) return
      if (typeof report.height !== 'number' || !Number.isFinite(report.height)) return
      setHeight(Math.max(MIN_HEIGHT, Math.min(Math.ceil(report.height), HEIGHT_CAP)))
    }
    addEventListener('message', onMessage)
    return () => removeEventListener('message', onMessage)
  }, [callId])

  const doc = useMemo(() => buildFrameDoc({
    fragment: meta.fragment,
    title: meta.title,
    themeVars: theme.themeVars,
    colorScheme: theme.colorScheme,
    reportToken: callId,
  }), [meta, callId, theme])

  return (
    <div>
      <div style={headerStyle}>
        <span style={{ fontWeight: 500 }}>{meta.title}</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('openmaicBrand')}</span>
      </div>
      <iframe
        data-openmaic-call={callId}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        title={meta.title}
        srcDoc={doc}
        style={{ ...frameStyle, height }}
      />
    </div>
  )
}

/**
 * Keyed toolview for the `openmaic_render` tool. Running calls and malformed
 * or failed results stay quiet single lines; only a well-formed persisted meta
 * mounts the frame.
 */
export function OpenmaicCard({ callId, block, t }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS>) {
  if (!('kind' in block)) {
    return <div style={headerStyle}>{t('openmaicRendering')}</div>
  }
  if (block.isError) {
    return <div style={headerStyle}>{t('openmaicBrand')} · {firstResultLine(block.content, t('openmaicRenderFailed'))}</div>
  }
  const meta = openmaicMetaFrom(block.meta)
  if (meta === undefined) {
    return <div style={headerStyle}>{firstResultLine(block.content, t('openmaicRenderFailed'))}</div>
  }
  return <Frame meta={meta} callId={callId} t={t} />
}
