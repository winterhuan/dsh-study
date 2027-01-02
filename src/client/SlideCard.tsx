/**
 * Keyed toolview for `openmaic_slide`: renders one OpenMAIC slide with
 * `@openmaic/renderer`'s SlideCanvas and an expandable modal view.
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
import { cardHeaderStyle, resolveToolCard } from './card-frame.ts'

const LazySlideCanvas = lazy(() => import('./SafeSlideCanvas.tsx'))

class SlideChunkBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  override render(): ReactNode { return this.state.failed ? this.props.fallback : this.props.children }
}

const canvasWrapStyle: CSSProperties = {
  width: '100%',
  height: 480,
  overflow: 'hidden',
  borderRadius: 'var(--study-radius-lg, 14px)',
  border: '1px solid var(--study-border, var(--dsw-alias-border-l2, rgba(0 0 0 / 10%)))',
  background: 'var(--study-paper-bg, var(--dsw-alias-bg-layer-1, transparent))',
}

function Frame({ slide, title, t }: { t: Translate; slide: Slide; title: string }) {
  const [expanded, setExpanded] = useState(false)
  const renderCanvas = () => (
    <SlideChunkBoundary fallback={<div style={cardHeaderStyle}>{t('openmaicSlideFailed')}</div>}>
      <Suspense fallback={<div style={cardHeaderStyle}>{t('openmaicRenderingSlide')}</div>}>
        <LazySlideCanvas slide={slide} />
      </Suspense>
    </SlideChunkBoundary>
  )
  return (
    <div className="study-surface">
      <div style={cardHeaderStyle}>
        <span style={{ fontWeight: 500 }}>{title}</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('openmaicSlideLabel')}</span>
        <Button type="button" size="sm" variant="outline" style={{ marginLeft: 'auto' }} onClick={() => setExpanded(true)}>{t('openmaicExpand')}</Button>
      </div>
      <div style={canvasWrapStyle}>{renderCanvas()}</div>
      <Modal open={expanded} onClose={() => setExpanded(false)} title={title} closeLabel={t('openmaicClose')} className={css.modal}>
        <div className={`${css.content} study-surface`}>{renderCanvas()}</div>
      </Modal>
    </div>
  )
}

/**
 * Keyed toolview for the `openmaic_slide` tool.
 * @param props - Tool block state and locale translator.
 * @returns The slide canvas card or a single-line status/error header.
 */
export function SlideCard({ block, t }: Pick<ToolCallViewProps, 'block'> & PropsLocale<typeof NS>) {
  const resolved = resolveToolCard(block, slideMetaFrom, {
    loading: t('openmaicRenderingSlide'),
    failed: t('openmaicSlideFailed'),
    brand: t('openmaicBrand'),
  })
  return resolved.ok ? <Frame slide={resolved.meta.slide as Slide} title={resolved.meta.title} t={t} /> : <div style={cardHeaderStyle}>{resolved.text}</div>
}
