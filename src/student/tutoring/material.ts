import { createHash } from 'node:crypto'
import type { AttachmentStore, AttachmentAdmissionPart } from '@deepseek-ai/dsh-attachment'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import sharp, { type Sharp } from 'sharp'
import { workspaceStudyFiles } from '../files/application.ts'
import { audioBelongsToLesson } from '../knowledge/audio-schema.ts'
import { selectedKnowledgeLesson } from '../knowledge/read.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { mistakeSchema } from '../mistakes/schema.ts'
import type { StudentRecordStore } from '../records/store.ts'
import { TextbookStore } from '../textbooks/store.ts'
import type { TutoringSelection } from './schema.ts'

const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const chapterLimit = 16000
const excerpt = (text: string) => text.length <= chapterLimit ? text : text.slice(0, chapterLimit) + '\n（后续内容省略，请在需要时请学习者提供）'

/** Read the selected revision and supply its source as one native tutoring prompt. */
export async function tutoringMaterial(
  exec: Pick<ToolExecution, 'agent' | 'signal'>,
  store: StudentRecordStore,
  attachments: AttachmentStore,
  selection: TutoringSelection,
  books: KnowledgeBook[],
): Promise<AttachmentAdmissionPart[]> {
  const { signal } = exec
  const limits = attachments.imageLimits
  const images: AttachmentAdmissionPart[] = []
  let imageBytes = 0
  let omittedImages = false
  async function addImage(name: string, source: Sharp) {
    signal.throwIfAborted()
    if (images.length >= Math.min(8, limits.maxImagesPerMessage)) { omittedImages = true; return }
    const edge = Math.min(1600, limits.maxImageDimension, Math.floor(Math.sqrt(limits.maxImagePixels)))
    const bytes = await source.resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()
    if (bytes.length > limits.maxImageBytes || imageBytes + bytes.length > limits.maxMessageImageBytes) { omittedImages = true; return }
    imageBytes += bytes.length
    images.push({ type: 'image', mediaType: 'image/jpeg', data: bytes.toString('base64'), name })
  }
  const text = (body: string): AttachmentAdmissionPart => ({
    type: 'text',
    text: '请加载 openmaic-teach，在当前对话中辅导我。将附带材料作为参考内容。每次问一个小问题。' +
      (omittedImages ? '部分原图超出附件限制，需要时请我补充。' : '') + '\n\n' + body,
  })
  if (selection.kind === 'mistake') {
    const row = store.mistakes.row('question/' + selection.mistakeId)
    if (row?.revision !== selection.revision) throw new Error('原题已更新，请刷新后重新选择')
    const question = mistakeSchema.parse(row.value)
    if (!question.confirmed) throw new Error('请先核对原题再开始练习')
    const batch = store.mistakes.batch(question.batchId)
    for (const [index, region] of question.regions.entries()) {
      if (images.length >= Math.min(8, limits.maxImagesPerMessage)) { omittedImages = true; break }
      const photo = store.mistakes.image(batch.id, region.pageId)
      const page = batch.pages.find(item => item.id === region.pageId)!
      const left = Math.min(page.width - 1, Math.floor(region.x * page.width))
      const top = Math.min(page.height - 1, Math.floor(region.y * page.height))
      const right = Math.min(page.width, Math.ceil((region.x + region.width) * page.width))
      const bottom = Math.min(page.height, Math.ceil((region.y + region.height) * page.height))
      const crop = sharp(photo.bytes, { limitInputPixels: 60_000_000 }).rotate()
        .extract({ left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) })
      await addImage(`question-${index + 1}.jpg`, crop)
    }
    if (store.mistakes.row(row.key)?.revision !== row.revision) throw new Error('原题已更新，请刷新后重新选择')
    return [text(`请让我先独立重做，再根据我的回答讲解。先展示核对后的题干，需要时按附图重现题图，等我作答后再解释。照片可能带有原作答和批改，请省略这些内容。\n\n来源：${batch.title} · ${question.number || '选中的题目'}\n\n${question.stem}`), ...images]
  }
  const { book, lesson, pages } = selectedKnowledgeLesson(books, selection)
  if (book.enabled === false) throw new Error('这本课本已停用，请选择当前课本')
  if (pages.length > 20) throw new Error('一次学习最多使用 20 页，请选择更短的课文')
  const files = workspaceStudyFiles(exec)
  const textbooks = new TextbookStore(store.workspace, store.files(files))
  const markdown: string[] = []
  for (const expected of pages) {
    const page = await textbooks.page(book.id, expected.id)
    if (page.status !== 'confirmed' || page.content?.path !== expected.contentPath || page.sha256 !== expected.sha256) throw new Error('课文已更新，请刷新后重新选择')
    const bytes = await files.read(expected.contentPath, signal, 49152)
    if (digest(bytes) !== expected.contentSha256) throw new Error('课文已更新，请刷新后重新选择')
    markdown.push(`### 第 ${page.printedPage || page.position} 页\n\n${Buffer.from(bytes).toString('utf8')}`)
    if (selection.kind === 'passage' && page.content.assets.length) {
      const original = await files.read(page.original, signal, 20 * 1024 * 1024)
      if (digest(original) !== page.sha256) throw new Error('课文原图已更新，请刷新后重新选择')
      await addImage(`page-${page.position}.jpg`, sharp(original, { limitInputPixels: 60_000_000 }).rotate())
    }
  }
  const body = `# ${book.title} · ${lesson.title}\n\n${excerpt(markdown.join('\n\n'))}`
  if (selection.kind === 'passage') return [text(`请带我学这篇课文。\n\n${body}`), ...images]

  const audio = store.audio.list(book.id).find(item => item.id === selection.audioId && item.sha256 === selection.sha256 && audioBelongsToLesson(item, lesson))
  if (!audio) throw new Error('音频已更新或移除，请刷新后重新选择')
  const transcript = store.audio.transcript(audio.id, audio.sha256)
  const sentences = transcript?.state === 'reviewed'
    ? excerpt(transcript.segments.map(segment => `${segment.start}–${segment.end}s ${segment.text}`).join('\n'))
    : ''
  const original = await attachments.saveFile({ data: store.audio.bytes(audio), name: audio.filename })
  return [text(`请用这份示范录音带我听读。请让我播放附件、逐步听辨和跟读，再听我在对话中描述结果。时间只引用下方已经核对的句子。\n\n示范录音：${audio.title}（${audio.duration.toFixed(1)} 秒）\n${audio.description}${sentences ? '\n\n已核对的录音文本与时间\n' + sentences : ''}\n\n${body}`), { type: 'file', attachment: original }]
}
