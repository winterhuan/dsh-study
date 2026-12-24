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
import { cardHeaderStyle, firstResultLine } from './card-frame.ts'

const LazySlideCanvas = lazy(() => import('./SafeSlideCanvas.tsx'))

class SlideChunkBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  override render(): ReactNode { return this.state.failed ? this.props.fallback : this.props.children }
}

const SLIDE_HEIGHT = 480

const canvasWrapStyle: CSSProperties = {
  width: '100%',
  height: SLIDE_HEIGHT,
  overflow: 'hidden',
  borderRadius: 8,
  border: '1px solid var(--dsw-alias-border-l2, rgba(0 0 0 / 10%))',
  background: 'var(--dsw-alias-bg-layer-1, transparent)',
}

function Frame({ slide, title, t }: { t: Translate; slide: Slide; title: string }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div>
      <div style={cardHeaderStyle}>
        <span style={{ fontWeight: 500 }}>{title}</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('openmaicSlideLabel')}</span>
        <Button type="button" size="sm" variant="outline" style={{ marginLeft: 'auto' }} onClick={() => setExpanded(true)}>{t('openmaicExpand')}</Button>
      </div>
      <div style={canvasWrapStyle}>
        <SlideChunkBoundary fallback={<div style={cardHeaderStyle}>{t('openmaicSlideFailed')}</div>}>
          <Suspense fallback={<div style={cardHeaderStyle}>{t('openmaicRenderingSlide')}</div>}>
            <LazySlideCanvas slide={slide} />
          </Suspense>
        </SlideChunkBoundary>
      </div>
      <Modal open={expanded} onClose={() => setExpanded(false)} title={title} closeLabel={t('openmaicClose')} className={css.modal}>
        <div className={css.content}>
          <SlideChunkBoundary fallback={<div style={cardHeaderStyle}>{t('openmaicSlideFailed')}</div>}>
            <Suspense fallback={<div style={cardHeaderStyle}>{t('openmaicRenderingSlide')}</div>}>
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
    return <div style={cardHeaderStyle}>{t('openmaicRenderingSlide')}</div>
  }
  if (block.isError) {
    return <div style={cardHeaderStyle}>{t('openmaicBrand')} · {firstResultLine(block.content, t('openmaicSlideFailed'))}</div>
  }
  const meta = slideMetaFrom(block.meta)
  if (meta === undefined) {
    return <div style={cardHeaderStyle}>{firstResultLine(block.content, t('openmaicSlideFailed'))}</div>
  }
  return <Frame slide={meta.slide as Slide} title={meta.title} t={t} />
}
