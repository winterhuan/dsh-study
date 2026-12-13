/** Photo transcription is evidence for review; matching a transcript never confirms a result. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { AttachmentAdmissionPart } from '@deepseek-ai/dsh-attachment'
import { z } from 'zod'
import sharp from 'sharp'
import { assist } from '../tutoring/assist.ts'
import { examPageRanges, type ExamPhoto, type ExamVersion, type ReviewedAnswer } from './schema.ts'
import { scoreExamAnswer } from './scoring.ts'

const transcriptionSchema = z.object({ answers: z.array(z.object({ questionId: z.string(), response: z.string().max(8000), visibility: z.enum(['readable', 'blank', 'unreadable']), reason: z.string().max(2000) }).strict()).min(1).max(100) }).strict()
/** Reject missing/foreign items and keep illegible or ambiguous responses unscored. */
export function parseExamTranscription(value: unknown, version: ExamVersion): ReviewedAnswer[] {
  const { answers } = transcriptionSchema.parse(value)
  if (answers.length !== version.questions.length || new Set(answers.map(answer => answer.questionId)).size !== answers.length || answers.some(answer => !version.questions.some(question => question.id === answer.questionId))) throw new Error('识别未覆盖全部题目，请重试或手动核验')
  return version.questions.map(question => {
    const answer = answers.find(item => item.questionId === question.id)!
    if (answer.visibility === 'unreadable' || answer.visibility === 'readable' && !answer.response.trim() || answer.visibility === 'blank' && answer.response.trim()) return { questionId: question.id, response: answer.response, status: 'unreadable', score: null, reason: answer.reason || '请对照原图核验' }
    return { ...scoreExamAnswer(question, answer.response), reason: answer.reason || question.rubric }
  })
}
/** Transcribe selected pages through a restricted native session without showing accepted answers to the model. */
export async function recognizeExam(ctx: Context, agent: Agent, version: ExamVersion, photos: { metadata: ExamPhoto; bytes: Buffer }[], timeoutMs: number, signal: AbortSignal): Promise<ReviewedAnswer[]> {
  const ranges = examPageRanges(version)
  const parts: AttachmentAdmissionPart[] = [{ type: 'text', text: JSON.stringify({ title: version.title, subject: version.subject, pages: photos.map(({ metadata }) => {
    const range = ranges[metadata.pageNumber - 1]
    const slice = range ? version.questions.slice(range.start, range.end) : []
    return { photoId: metadata.id, page: metadata.pageNumber, questions: slice.map(question => ({ id: question.id, kind: question.kind, prompt: question.prompt, options: question.options })) }
  }) }) }]
  for (const { metadata, bytes } of photos) {
    signal.throwIfAborted()
    const image = await sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().resize({ width: 2400, height: 3200, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer()
    parts.push({ type: 'text', text: `Page ${metadata.pageNumber}; photoId ${metadata.id}` }, { type: 'image', mediaType: 'image/jpeg', data: image.toString('base64'), name: `exam-${metadata.pageNumber}.jpg` })
  }
  const subjectGuidance = version.subject === 'math'
    ? ' For math papers, NEVER auto-correct mathematically wrong handwritten steps or final digits into a correct value; transcribe intermediate equations/column work and the final answer verbatim as written, preserving omitted units and marking illegible digits as unreadable.'
    : version.subject === 'chinese'
      ? ' For Chinese dictation and recitation papers, transcribe every handwritten character stroke-faithfully and NEVER auto-correct miswritten, look-alike, missing-stroke or extra-stroke characters into standard correct words based on context; mark clearly malformed or non-standard strokes as [疑似错字] and note the stroke difference briefly in reason for parent visual inspection.'
      : version.subject === 'english'
        ? ' For English papers and dictation sheets, transcribe the learner’s handwritten letters, capitalization, spacing, apostrophes and word endings (-s, -es, -ed, -ing) verbatim and NEVER auto-correct misspelled words, swapped letters, wrong capitalization or grammatical errors into standard English based on context; mark illegible letters as unreadable and note the visual ambiguity briefly in reason for parent inspection.'
        : ''
  return assist(ctx, agent, { title: `试卷转写 · ${version.title}`, timeoutMs,
    instructions: 'Transcribe the learner response for every supplied question ID from the selected paper photos. Do not solve questions or infer answers. Locate the printed question number and its answer area. Return JSON {answers:[{questionId,response,visibility,reason}]}, exactly one item per question. visibility is readable, blank or unreadable. Blank requires the whole answer area to be clearly visible and empty; a missing, cropped, covered, uncertain or illegible area is unreadable. For a clearly marked choice, transcribe the selected option text. Keep the actual response even if incorrect.' + subjectGuidance + ' No scores or judgments. Explain uncertain visibility briefly.',
    content: parts, parse: value => parseExamTranscription(value, version),
  }, signal)
}
