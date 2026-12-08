/** Freeze selected material before admitting any learning or model turn. */
import { createHash } from 'node:crypto'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import { workspaceStudyFiles } from '../files/application.ts'
import { readKnowledge, selectedKnowledgeLesson } from '../knowledge/read.ts'
import { audioBelongsToLesson } from '../knowledge/audio-schema.ts'
import { TextbookStore } from '../textbooks/store.ts'
import { mistakeSchema } from '../mistakes/schema.ts'
import type { StudentRecordStore } from '../records/store.ts'
import { sourceSchema, type ActivitySelection, type ActivitySource } from './activity-schema.ts'
import { learningHash, type LearningAsset } from './activity-store.ts'

type Execution = Pick<ToolExecution, 'agent' | 'signal'>
const hashBytes = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
export async function snapshotActivitySource(exec: Execution, store: StudentRecordStore, selection: ActivitySelection): Promise<{ source: ActivitySource; assets: LearningAsset[] }> {
  const assets: LearningAsset[] = [], images: ActivitySource['images'] = []
  const addImage = (bytes: Uint8Array, mediaType: string, label: string) => {
    const hash = hashBytes(bytes)
    assets.push({ hash, bytes, mediaType }); images.push({ hash, label })
    if (assets.reduce((size, a) => size + a.bytes.length, 0) > 48 * 1024 * 1024) throw new Error('本次材料较大，请选择更短的课文')
  }
  if (selection.kind === 'mistake') {
    const row = store.mistakes.row('question/' + selection.mistakeId)
    if (row?.revision !== selection.revision) throw new Error('原题已更新，请刷新后重新选择')
    const q = mistakeSchema.parse(row.value)
    if (!q.confirmed) throw new Error('请先核对原题再开始练习')
    const batch = store.mistakes.batch(q.batchId)
    for (const pageId of new Set(q.regions.map(region => region.pageId))) {
      const image = store.mistakes.image(batch.id, pageId)
      addImage(image.bytes, image.mediaType, `${batch.title} · ${pageId}`)
    }
    const source = sourceSchema.parse({ title: `${batch.title} · ${q.number || q.stem.slice(0, 30)}`, subject: batch.subject, hash: learningHash([selection, q, images]), selection, text: q.stem, images, original: { answer: q.answer, reference: q.reference, note: q.note, grading: q.grading, judgment: q.judgment } })
    return { source, assets }
  }
  const workspace = exec.agent!.session.header.cwd!, files = workspaceStudyFiles(exec)
  const catalog = await readKnowledge(workspace, store.files(files), { kind: 'catalog' }, exec.signal)
  if (catalog.kind !== 'catalog') throw new Error('请先打开课本目录')
  const { lesson } = selectedKnowledgeLesson(catalog.books, selection)
  const book = catalog.books.find(b => b.book.id === selection.bookId)!
  if (book.book.enabled === false) throw new Error('这本课本已停用，请选择当前课本')
  if (lesson.pageIds.length > 20) throw new Error('一次学习最多选择 20 页，请选择较短的课文')
  const textbooks = new TextbookStore(workspace, store.files(files)), parts: string[] = []
  for (const pageId of lesson.pageIds) {
    const expected = book.index!.pages.find(p => p.id === pageId)!, page = await textbooks.page(book.book.id, pageId)
    if (!expected.contentPath || page.revision !== book.pages.find(p => p.id === pageId)?.revision) throw new Error('课本已更新，请重新选择课文')
    const bytes = await files.read(expected.contentPath, exec.signal, 49152)
    if (hashBytes(bytes) !== expected.contentSha256) throw new Error('课文已更新，请重新选择')
    const original = await files.read(page.original, exec.signal, 20 * 1024 * 1024)
    if (hashBytes(original) !== page.sha256 || page.sha256 !== expected.sha256) throw new Error('课本页图已更新，请重新选择')
    parts.push(`## ${page.printedPage || page.position}\n\n${Buffer.from(bytes).toString('utf8')}`)
    addImage(original, page.mediaType, `${book.book.title} · ${page.printedPage || page.position}`)
  }
  const audio = selection.kind === 'audio' ? store.audio.list(selection.bookId).find(a => a.id === selection.audioId && a.sha256 === selection.sha256 && audioBelongsToLesson(a, lesson)) : undefined
  if (selection.kind === 'audio' && !audio) throw new Error('音频已更新或移除，请重新选择')
  const transcript = audio ? store.learning.transcript(audio.id, audio.sha256) : undefined
  if (audio) assets.push({ hash: audio.sha256, bytes: store.audio.bytes(audio), mediaType: audio.mediaType })
  const source = sourceSchema.parse({ title: `${book.book.title} · ${lesson.title}`, subject: book.book.subject, selection, text: parts.join('\n\n'), images, ...(audio ? { audio } : {}), ...(transcript ? { transcript } : {}), hash: learningHash([selection, parts, images, audio?.sha256 ?? null, transcript ?? null]) })
  exec.signal.throwIfAborted()
  return { source, assets }
}

/** Compare navigation metadata without requiring retained source bytes to remain in the library. */
export async function activitySourceState(exec: Execution, store: StudentRecordStore, source: ActivitySource): Promise<'current' | 'changed' | 'missing'> {
  const selection = source.selection
  if (selection.kind === 'mistake') {
    const row = store.mistakes.row('question/' + selection.mistakeId)
    return !row?.value ? 'missing' : row.revision === selection.revision ? 'current' : 'changed'
  }
  const catalog = await readKnowledge(exec.agent!.session.header.cwd!, store.files(workspaceStudyFiles(exec)), { kind: 'catalog' }, exec.signal)
  if (catalog.kind !== 'catalog' || !catalog.books.some(b => b.book.id === selection.bookId && b.book.enabled !== false)) return 'missing'
  try { selectedKnowledgeLesson(catalog.books, selection) } catch { return 'changed' }
  if (selection.kind === 'audio') {
    const audio = store.audio.list(selection.bookId).find(a => a.id === selection.audioId)
    if (!audio) return 'missing'
    if (audio.sha256 !== selection.sha256 || store.learning.transcript(audio.id, audio.sha256)?.revision !== source.transcript?.revision) return 'changed'
  }
  return 'current'
}
