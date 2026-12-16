import { lazy, useMemo } from 'react'
import type { Slide } from '@openmaic/dsl'
import { sanitizeSlideForRendering } from './slide-security.ts'

const SlideCanvas = lazy(() => import('@openmaic/renderer').then(mod => ({ default: mod.SlideCanvas })))

export default function SafeSlideCanvas({ slide }: { slide: Slide }) {
  const safeSlide = useMemo(() => sanitizeSlideForRendering(slide), [slide])
  return <SlideCanvas slide={safeSlide} />
}
