/** Photo transcription is evidence for review; matching a transcript never confirms a result. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { AttachmentAdmissionPart } from '@deepseek-ai/dsh-attachment'
import { z } from 'zod'
import sharp from 'sharp'
import { assist } from '../tutoring/assist.ts'
import { EXAM_PAPER_ANNOTATION_RULE, hasAmbiguousTranscriptionMarker, subjectHandwritingGuidance } from '../vision-rules.ts'
import { examPageRanges, type ExamPhoto, type ExamVersion, type ReviewedAnswer } from './schema.ts'
import { scoreExamAnswer } from './scoring.ts'
import { responseEvidenceSchema } from '../mistakes/schema.ts'

const transcriptionSchema = z.object({ answers: z.array(z.object({ questionId: z.string(), response: z.string().max(8000), visibility: z.enum(['readable', 'blank', 'unreadable']), responseEvidence: responseEvidenceSchema.optional(), reason: z.string().max(2000) }).strict()).min(1).max(100) }).strict()
/** Reject missing/foreign items and keep illegible or ambiguous responses unscored. */
export function parseExamTranscription(value: unknown, version: ExamVersion): ReviewedAnswer[] {
  const { answers } = transcriptionSchema.parse(value)
  if (answers.length !== version.questions.length || new Set(answers.map(answer => answer.questionId)).size !== answers.length || answers.some(answer => !version.questions.some(question => question.id === answer.questionId))) throw new Error('识别未覆盖全部题目，请重试或手动核验')
  return version.questions.map(question => {
    const answer = answers.find(item => item.questionId === question.id)!
    if (
      answer.responseEvidence?.marking === 'unclear'
      || (answer.responseEvidence?.correctedResponse && answer.responseEvidence.marking !== 'wrong')
      || answer.visibility === 'unreadable'
      || (answer.visibility === 'readable' && !answer.response.trim())
      || (answer.visibility === 'blank' && answer.response.trim())
      || hasAmbiguousTranscriptionMarker(answer.response)
    ) {
      return { questionId: question.id, response: answer.response, ...(answer.responseEvidence ? { responseEvidence: answer.responseEvidence } : {}), status: 'unreadable', score: null, reason: answer.reason || '请对照原图核验' }
    }
    if (answer.responseEvidence?.marking === 'wrong') {
      return {
        questionId: question.id, response: answer.response,
        ...(answer.responseEvidence ? { responseEvidence: answer.responseEvidence } : {}),
        status: 'pending', score: null,
        reason: answer.reason || '原卷批改痕迹表明该题曾判错，请核对后确认',
      }
    }
    const suggestion = scoreExamAnswer(question, answer.response)
    if (answer.responseEvidence?.marking === 'correct' && suggestion.status !== 'correct') {
      return { ...suggestion, responseEvidence: answer.responseEvidence, status: 'pending', score: null, reason: answer.reason || '批改与答案不一致，请核对' }
    }
    return { ...suggestion, ...(answer.responseEvidence ? { responseEvidence: answer.responseEvidence } : {}), reason: answer.reason || question.rubric }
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
  const subjectGuidance = subjectHandwritingGuidance(version.subject, 'exam')
  return assist(ctx, agent, { title: `试卷转写 · ${version.title}`, timeoutMs,
    instructions: 'Transcribe every supplied question from the selected paper photos. Do not solve questions or infer answers. Return JSON {answers:[{questionId,response,visibility,responseEvidence:{firstResponseStatus,firstResponse,correctedResponse,marking},reason}]}, exactly one item per question. response is the current learner answer, excluding teacher-written corrections. responseEvidence must distinguish a clearly visible original answer from a later correction. Set firstResponseStatus to visible only when the original answer itself can be read, not-recorded when a correction is visible but the original answer is absent, and unclear when the original cannot be determined. Set firstResponse to the exact original answer only for visible, otherwise null. Set correctedResponse only when a later learner correction is visible, otherwise null. Never infer an absent first answer from the corrected answer or marking. marking is wrong for evidence that the teacher marked this question originally wrong, correct for a clear first-pass correct mark, none when there is no teacher mark, and unclear when the mark or its relation to this question cannot be determined. visibility is readable, blank or unreadable. Blank requires the whole answer area to be clearly visible and empty; a missing, cropped, covered, uncertain or illegible area is unreadable. For a clearly marked choice, transcribe the selected option text. Keep the actual current learner response even if incorrect. ' + EXAM_PAPER_ANNOTATION_RULE + subjectGuidance + ' No scores or judgments. Explain uncertain visibility briefly.',
    content: parts, parse: value => parseExamTranscription(value, version),
  }, signal)
}
