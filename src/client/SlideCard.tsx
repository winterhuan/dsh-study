/**
 * The `openmaic_slide` toolview: renders one OpenMAIC slide with
 * `@openmaic/renderer`'s SlideCanvas (charts, formulas, code, images, shapes,
 * tables, and video all supported). The slide JSON comes from the persisted
 * meta; the canvas auto-fits a fixed-height container, and an expand button
 * opens a large overlay.
 *
 * @module @openmaic/dsh-openmaic/client/SlideCard
 */

import { Component, Suspense, lazy, useState, type CSSProperties, type ReactNode } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './teaching-card.module.css'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { NS, Translate } from '../student/client/locales.ts'
import type { Slide } from '@openmaic/dsl'
import { slideMetaFrom } from '../slide-meta.ts'

const LazySlideCanvas = lazy(() => import('@openmaic/renderer').then(mod => ({ default: mod.SlideCanvas })))

class SlideChunkBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  override render(): ReactNode { return this.state.failed ? this.props.fallback : this.props.children }
}

const SLIDE_HEIGHT = 480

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

const canvasWrapStyle: CSSProperties = {
  width: '100%',
  height: SLIDE_HEIGHT,
  overflow: 'hidden',
  borderRadius: 8,
  border: '1px solid var(--dsw-alias-border-l2, rgba(0 0 0 / 10%))',
  background: 'var(--dsw-alias-bg-layer-1, transparent)',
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

function Frame({ slide, title, t }: { t: Translate; slide: Slide; title: string }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div>
      <div style={headerStyle}>
        <span style={{ fontWeight: 500 }}>{title}</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('openmaicSlideLabel')}</span>
        <Button type="button" size="sm" variant="outline" style={{ marginLeft: 'auto' }} onClick={() => setExpanded(true)}>{t('openmaicExpand')}</Button>
      </div>
      <div style={canvasWrapStyle}>
        <SlideChunkBoundary fallback={<div style={headerStyle}>{t('openmaicSlideFailed')}</div>}>
          <Suspense fallback={<div style={headerStyle}>{t('openmaicRenderingSlide')}</div>}>
            <LazySlideCanvas slide={slide} />
          </Suspense>
        </SlideChunkBoundary>
      </div>
      <Modal open={expanded} onClose={() => setExpanded(false)} title={title} closeLabel={t('openmaicClose')} className={css.modal}>
        <div className={css.content}>
          <SlideChunkBoundary fallback={<div style={headerStyle}>{t('openmaicSlideFailed')}</div>}>
            <Suspense fallback={<div style={headerStyle}>{t('openmaicRenderingSlide')}</div>}>
              <LazySlideCanvas slide={slide} />
            </Suspense>
          </SlideChunkBoundary>
        </div>
      </Modal>
    </div>
  )
}

/**
 * Keyed toolview for the `openmaic_slide` tool. Running calls and malformed
 * or failed results stay quiet single lines; only a well-formed persisted meta
 * mounts the canvas.
 */
export function SlideCard({ block, t }: Pick<ToolCallViewProps, 'block'> & PropsLocale<typeof NS>) {
  if (!('kind' in block)) {
    return <div style={headerStyle}>{t('openmaicRenderingSlide')}</div>
  }
  if (block.isError) {
    return <div style={headerStyle}>{t('openmaicBrand')} · {firstResultLine(block.content, t('openmaicSlideFailed'))}</div>
  }
  const meta = slideMetaFrom(block.meta)
  if (meta === undefined) {
    return <div style={headerStyle}>{firstResultLine(block.content, t('openmaicSlideFailed'))}</div>
  }
  return <Frame slide={meta.slide as Slide} title={meta.title} t={t} />
}
