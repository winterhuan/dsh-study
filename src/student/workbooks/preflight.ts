/** Zero-model pixel measurements and exact hashes never discard a source photograph. */
import sharp from 'sharp'
import type { WorkbookPage } from './schema.ts'
import type { WorkbookPreflight } from './intake-schema.ts'
import type { WorkbookStore } from './store.ts'

/** Measure upright grayscale previews; perceptual similarity is only an adjacent-photo warning. */
export async function workbookPreflight(store: WorkbookStore, page: WorkbookPage, previous: { page: WorkbookPage; result: WorkbookPreflight }[], canonical: Map<string, string>): Promise<WorkbookPreflight> {
  const { bytes } = await store.image(page, page.sourceId)
  const photo = page.photos.find(p => p.id === page.sourceId)!
  const data = await sharp(bytes).rotate().flatten({ background: '#fff' }).resize(32, 32, { fit: 'fill' }).greyscale().raw().toBuffer()
  const mean = data.reduce((a, b) => a + b, 0) / data.length
  const deviation = Math.sqrt(data.reduce((a, b) => a + (b - mean) ** 2, 0) / data.length)
  let edge = 0, bits = ''
  for (let y = 0; y < 32; y++) for (let x = 0; x < 31; x++) edge += Math.abs(data[y * 32 + x]! - data[y * 32 + x + 1]!)
  edge /= 32 * 31
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) bits += data[y * 64 + x * 2]! > mean ? '1' : '0'
  const signature = bits.match(/.{4}/gu)!.map(part => parseInt(part, 2).toString(16)).join('')
  const warnings: WorkbookPreflight['warnings'] = []
  if (Math.min(photo.width, photo.height) < 600) warnings.push('resolution')
  if (mean < 12 || mean > 249 && deviation < 4) warnings.push('exposure')
  if (deviation > 4 && edge < 0.6) warnings.push('blur')
  const similar = previous.slice(-3).find(item => {
    let distance = 0
    for (let i = 0; i < signature.length; i++) distance += (parseInt(signature[i]!, 16) ^ parseInt(item.result.signature[i]!, 16)).toString(2).replaceAll('0', '').length
    return distance <= 2 && Math.abs(item.result.mean - mean) < 2 && Math.abs(item.result.deviation - deviation) < 2
  })
  const duplicateOf = canonical.get(photo.sha256) ?? null
  if (!duplicateOf) canonical.set(photo.sha256, page.id)
  if (similar && !duplicateOf) warnings.push('similar')
  return { sha256: photo.sha256, width: photo.width, height: photo.height, signature, mean, deviation, edge, warnings, similarTo: similar?.page.id ?? null, duplicateOf }
}
