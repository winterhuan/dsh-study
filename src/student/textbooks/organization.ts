/** Source-bound page selection and ordering; excluded originals remain recoverable. */
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { textbookId, TextbookError, type Textbook, type TextbookPage } from './schema.ts'

export const organizationPlanSchema = z.object({
  pages: z.array(z.object({ id: textbookId, printedPage: z.string().max(40), action: z.enum(['keep', 'duplicate', 'blank', 'foreign', 'uncertain']), replacementId: textbookId.nullable(), reason: z.string().trim().min(8).max(1000) }).strict()).min(1).max(2000),
  issues: z.array(z.string().trim().min(1).max(500)).max(100),
}).strict()
export type OrganizationPlan = z.infer<typeof organizationPlanSchema>
export interface OrganizationInput { book: Textbook; pages: TextbookPage[] }

/** Ignore transcription repairs and review progress while detecting new photos and manual selections. */
export function organizationKey({ book, pages }: OrganizationInput): string {
  return createHash('sha256').update(JSON.stringify({ title: book.title, subject: book.subject, pages: [...pages].sort((a, b) => a.id.localeCompare(b.id)).map(page => [page.id, page.sha256, page.position, page.printedPage, !!page.excluded, page.duplicateOf, page.selection?.source, page.content?.source]) })).digest('hex')
}

/** Reject missing pages, invalid replacements and automatic removal of a human-selected page. */
export function validateOrganization(value: unknown, input: OrganizationInput): OrganizationPlan {
  const plan = organizationPlanSchema.parse(value), active = input.pages.filter(page => !page.excluded)
  const ids = new Set(plan.pages.map(page => page.id)), source = new Map(active.map(page => [page.id, page]))
  if (ids.size !== plan.pages.length || ids.size !== active.length || [...ids].some(id => !source.has(id))) throw new TextbookError('invalid', '整理结果必须包含每张有效照片一次')
  const kept = plan.pages.filter(page => page.action === 'keep' || page.action === 'uncertain')
  if (!kept.length) throw new TextbookError('invalid', '没有找到可保留的教材页面，请核对照片')
  let previous = 0
  for (const item of plan.pages) {
    const page = source.get(item.id)!
    if (!kept.includes(item) && (page.status === 'confirmed' || page.content?.source === 'manual' || page.selection?.source === 'manual' || page.duplicateOf)) throw new TextbookError('invalid', '人工确认或保留的页面不能自动排除')
    if (page.duplicateOf && !kept.some(other => other.id === page.duplicateOf)) throw new TextbookError('invalid', '请保留人工指定重复页对应的原页')
    if (item.action === 'duplicate') {
      const replacement = kept.find(other => other.id === item.replacementId && other.action === 'keep')
      if (!replacement || replacement.id === item.id) throw new TextbookError('invalid', '重复照片必须指向本次保留的完整页面')
      if (/^\d+$/u.test(item.printedPage) && /^\d+$/u.test(replacement.printedPage) && Number(item.printedPage) !== Number(replacement.printedPage)) throw new TextbookError('invalid', '不同印刷页码不能当作重复页排除')
    } else if (item.replacementId !== null) throw new TextbookError('invalid', '只有重复照片可以指定替代页')
    if (item.action === 'keep' && !page.duplicateOf && /^\d+$/u.test(item.printedPage)) {
      const number = Number(item.printedPage)
      if (number <= previous) throw new TextbookError('invalid', '保留的正文页必须按印刷页码递增排列')
      previous = number
    }
  }
  return plan
}

/** Build contiguous reading positions without changing original files or transcriptions. */
export function organizedPages(input: OrganizationInput, value: unknown): TextbookPage[] {
  const plan = validateOrganization(value, input), byId = new Map(input.pages.map(page => [page.id, page]))
  let position = 0
  const ordered = [...plan.pages.filter(page => ['keep', 'uncertain'].includes(page.action)), ...plan.pages.filter(page => !['keep', 'uncertain'].includes(page.action))]
  return [...ordered.map(item => {
    const page = byId.get(item.id)!, excluded = !['keep', 'uncertain'].includes(item.action)
    return { ...page, position: ++position, printedPage: item.printedPage, excluded, duplicateOf: page.duplicateOf, selection: page.selection?.source === 'manual' ? page.selection : { source: 'automatic' as const, reason: item.reason, ...(item.replacementId ? { replacementId: item.replacementId } : {}) } }
  }), ...input.pages.filter(page => page.excluded).map(page => ({ ...page, position: ++position }))]
}
