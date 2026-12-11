import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import type { Capture, Mistake, StudentSessionId } from '../types.ts'
import { mistakeAddress, type MistakeResource } from './mistakes-resource.ts'
import type { Translate } from './mistakes-copy.ts'
import css from './mistakes.module.css'

/** Resource hook shared by the full source viewer and lazy previews. */
export type UseMistakes = (address: string) => ResourceSnapshot<MistakeResource>
type ImageSourceProps = { session: StudentSessionId; useResource: UseMistakes; active: boolean; t: Translate }
type SourceProps = ImageSourceProps & { batch: Capture }

/** Fetch a shared bounded preview only while the question is near the viewport. */
export function MistakePreview({ session, batch, q, useResource, active, t }: SourceProps & { q: Mistake }) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const region = q.regions[0], page = batch.pages.find(p => p.id === region?.pageId)
  useEffect(() => {
    if (!active) return
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return }
    const observer = new IntersectionObserver(entries => setNear(entries.some(entry => entry.isIntersecting)), { rootMargin: '200px' })
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [active])
  const image = useResource(active && near && page ? mistakeAddress(session, 0, { batchId: batch.id, pageId: page.id, preview: page.sha256 }) : '')
  if (q.examSource) return <div className={css.preview}><span className={css.notice}>{t('examQuestionSource')}</span>{q.examSource.photos[0] && <ExamSourcePhoto session={session} attemptId={q.examSource.attemptId} photoId={q.examSource.photos[0]} useResource={useResource} active={active} t={t} />}</div>
  return <div ref={ref} className={css.preview}>
    {image.value?.image && page && region ? <svg role="img" aria-label={`${t('original')} · ${batch.title} · ${q.number || t('noNumber')}`} viewBox={`${region.x * page.width} ${region.y * page.height} ${region.width * page.width} ${region.height * page.height}`}>
      <image href={`data:${image.value.image.mediaType};base64,${image.value.image.data}`} width={page.width} height={page.height} />
    </svg> : <span className={image.failure || !page ? css.notice : css.skeleton}>{image.failure || !page ? t('previewUnavailable') : ''}</span>}
  </div>
}

/** Read each stored region in its original orientation without rewriting source bytes. */
export function MistakeSources({ session, batch, regions, examSource, onRegion, useResource, active, t }: SourceProps & { regions: Mistake['regions']; examSource?: Mistake['examSource']; onRegion?: ((index: number, region: Mistake['regions'][number]) => void) | undefined }) {
  const [index, setIndex] = useState(0), [full, setFull] = useState(!!onRegion), [zoom, setZoom] = useState(1), [retry, setRetry] = useState(0)
  const selected = Math.min(index, Math.max(0, regions.length - 1)), region = regions[selected]
  const page = batch.pages.find(p => p.id === region?.pageId)
  const image = useResource(active && region ? mistakeAddress(session, retry, { batchId: batch.id, pageId: region.pageId }) : '')
  const anchor = useRef<{ x: number; y: number } | undefined>(undefined)
  const [drag, setDrag] = useState<Mistake['regions'][number] | undefined>(undefined)
  if (!regions.length) return <section className={css.sources} aria-label={t('original')}><p className={css.notice}>{t('examQuestionSource')}</p>{examSource?.photos.map(photoId => <ExamSourcePhoto key={photoId} session={session} attemptId={examSource.attemptId} photoId={photoId} useResource={useResource} active={active} t={t} />)}</section>
  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)), y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) }
  }
  const current = drag ?? region
  return <section className={css.sources} aria-label={t('original')}>
    <div className={css.toolbar}>
      <Button variant="outline" size="sm" onClick={() => { setFull(!full); setZoom(1) }}>{t(full ? 'selectedRegion' : 'fullOriginal')}</Button>
      <Button variant="outline" size="sm" onClick={() => setZoom(zoom === 1 ? 1.5 : 1)}>{t(zoom === 1 ? 'zoom' : 'fit')}</Button>
    </div>
    <div className={css.sourceTabs}>{regions.map((source, n) => <Button key={`${source.pageId}:${n}`} size="sm" variant={selected === n ? 'primary' : 'outline'} aria-pressed={selected === n} onClick={() => { setIndex(n); setZoom(1); setDrag(undefined) }}>{t('sourceRegion')} {n + 1}</Button>)}</div>
    {onRegion && full && <p className={css.notice}>{t('crop')}</p>}
    {image.value?.image && region ? <div className={css.imageViewport}>
      <div className={css.image} style={{ width: `${zoom * 100}%`, ...(onRegion && full ? { touchAction: 'none', cursor: 'crosshair' } : {}) }}
        onPointerDown={event => { if (onRegion && full) { anchor.current = point(event); event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault() } }}
        onPointerMove={event => { if (anchor.current) { const end = point(event), start = anchor.current; setDrag({ pageId: region.pageId, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y) }) } }}
        onPointerUp={() => { if (drag && drag.width >= .01 && drag.height >= .01) onRegion?.(selected, drag); anchor.current = undefined; setDrag(undefined) }}
        onPointerCancel={() => { anchor.current = undefined; setDrag(undefined) }}>
        {full || !page ? <><img draggable={false} alt={`${t('original')} · ${batch.title}`} src={`data:${image.value.image.mediaType};base64,${image.value.image.data}`} />
          {current && <div className={css.region} style={{ left: `${current.x * 100}%`, top: `${current.y * 100}%`, width: `${current.width * 100}%`, height: `${current.height * 100}%` }} />}</> : <svg role="img" aria-label={`${t('sourceRegion')} ${selected + 1}`} viewBox={`${region.x * page.width} ${region.y * page.height} ${region.width * page.width} ${region.height * page.height}`}>
          <image href={`data:${image.value.image.mediaType};base64,${image.value.image.data}`} width={page.width} height={page.height} />
        </svg>}
      </div>
    </div> : <div className={css.sourceState} role={image.failure ? 'alert' : 'status'}>{image.failure?.message ?? t(regions.length ? 'loading' : 'selectSource')}{image.failure && <Button size="sm" variant="outline" onClick={() => setRetry(n => n + 1)}>{t('refresh')}</Button>}</div>}
    {onRegion && region && <Button variant="outline" size="sm" onClick={() => onRegion(selected, { pageId: region.pageId, x: 0, y: 0, width: 1, height: 1 })}>{t('wholePhoto')}</Button>}
  </section>
}

function ExamSourcePhoto({ session, attemptId, photoId, useResource, active, t }: ImageSourceProps & { attemptId: string; photoId: string }) {
  const image = useResource(active ? mistakeAddress(session, 0, { examAttemptId: attemptId, photoId }) : '')
  return image.value?.image ? <img className={css.sourceImage} alt={`${t('original')} · ${photoId}`} src={`data:${image.value.image.mediaType};base64,${image.value.image.data}`} /> : <span className={css.notice}>{image.failure?.message ?? t('loading')}</span>
}
