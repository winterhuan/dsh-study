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

import { useEffect, useMemo, useState } from 'react'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS, Translate } from '../student/client/locales.ts'
import { openmaicMetaFrom, type OpenmaicMeta } from '../fragment.ts'
import { cardFrameStyle, cardHeaderStyle, firstResultLine, useFrameHeight } from './card-frame.ts'
import { buildFrameDoc } from './shell.ts'
import { resolveTheme } from './theme.ts'

/** Iframe height bounds; content beyond the cap scrolls inside the frame. */
const MIN_HEIGHT = 48
const HEIGHT_CAP = 800

/** The settled, well-formed card: header line plus the sandboxed frame. */
function Frame({ meta, callId, t }: { t: Translate; meta: OpenmaicMeta; callId: string }) {
  const [theme, setTheme] = useState(() => resolveTheme())
  const height = useFrameHeight(callId, MIN_HEIGHT, HEIGHT_CAP)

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

  const doc = useMemo(() => buildFrameDoc({
    fragment: meta.fragment,
    title: meta.title,
    themeVars: theme.themeVars,
    colorScheme: theme.colorScheme,
    reportToken: callId,
  }), [meta, callId, theme])

  return (
    <div>
      <div style={cardHeaderStyle}>
        <span style={{ fontWeight: 500 }}>{meta.title}</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('openmaicBrand')}</span>
      </div>
      <iframe
        data-openmaic-call={callId}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        title={meta.title}
        srcDoc={doc}
        style={{ ...cardFrameStyle, height }}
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
    return <div style={cardHeaderStyle}>{t('openmaicRendering')}</div>
  }
  if (block.isError) {
    return <div style={cardHeaderStyle}>{t('openmaicBrand')} · {firstResultLine(block.content, t('openmaicRenderFailed'))}</div>
  }
  const meta = openmaicMetaFrom(block.meta)
  if (meta === undefined) {
    return <div style={cardHeaderStyle}>{firstResultLine(block.content, t('openmaicRenderFailed'))}</div>
  }
  return <Frame meta={meta} callId={callId} t={t} />
}
