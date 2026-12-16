/** A tutor may describe an actual answer, but cannot create response evidence. */
import { z } from 'zod'
import type { StudentJsonValue } from '../types.ts'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { assessmentSchema } from './schema.ts'
import { isStudentTaskSession } from '../task-session.ts'
import { selectedKnowledgeLesson } from '../knowledge/read.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { mistakeSchema } from '../mistakes/schema.ts'
import type { StudentRecordStore } from '../records/store.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'

/** Allowed concepts and per-item targets resolved from a bound tutoring material. */
export interface FeedbackScope {
  concepts: Array<{ id: string; name: string }>
  targets: Array<{ id: string; label: string }>
  submittedTargetId: string | null
}

/** Resolve allowed concept and target identities for an attempt so both inline admission and tool validation share one contract.
 * @param store - Workspace SQLite records store.
 * @param ownerKey - Serialized learner/term owner key.
 * @param selection - Bound tutoring selection.
 * @param books - Current knowledge catalog.
 * @param attemptTargetId - Optional targetId supplied by the learner submission.
 * @returns Validated concept list, target list and matched submittedTargetId.
 */
export function resolveFeedbackScope(
  store: StudentRecordStore,
  ownerKey: string,
  selection: TutoringSelection,
  books: KnowledgeBook[],
  attemptTargetId?: string,
): FeedbackScope {
  let concepts: Array<{ id: string; name: string }> = []
  if ('bookId' in selection && books.length) {
    try {
      const { lesson } = selectedKnowledgeLesson(books, { bookId: selection.bookId, lessonId: selection.lessonId, indexSha256: selection.indexSha256 }, { allowSupplemental: true })
      concepts = books.find(book => book.book.id === selection.bookId)!.index!.concepts.filter(item => item.sources.some(source => source.lessonId === lesson.id)).map(item => ({ id: item.id, name: item.name }))
    } catch {
      // Retain assessment capability even when the textbook index changed after the attempt was submitted.
      concepts = []
    }
  }
  const targets: Array<{ id: string; label: string }> = selection.kind === 'mistakes'
    ? selection.questions.map(item => {
      const row = store.mistakes.row('question/' + item.mistakeId)
      const parsed = row?.value ? mistakeSchema.safeParse(row.value).data : undefined
      return { id: item.mistakeId, label: parsed ? `${parsed.number || item.mistakeId}: ${parsed.stem.slice(0, 80)}` : item.mistakeId }
    })
    : selection.kind === 'vocabulary'
      ? store.vocabulary.byIds(ownerKey, selection.entryIds).map(entry => ({ id: entry.id, label: entry.term }))
      : selection.kind === 'chinese-wordbook'
        ? store.chineseWordbook.byIds(ownerKey, selection.entryIds).map(entry => ({ id: entry.id, label: entry.term }))
        : selection.kind === 'math-notebook'
          ? store.mathNotebook.byIds(ownerKey, selection.entryIds).map(entry => ({ id: entry.id, label: entry.title }))
          : []
  if ('entryIds' in selection) for (const id of selection.entryIds) {
    if (!targets.some(item => item.id === id)) targets.push({ id, label: id })
  }
  const submittedTargetId = targets.find(item => item.id === attemptTargetId)?.id ?? null
  return { concepts, targets, submittedTargetId }
}

/** Register the formative feedback tool for tutor assessments bound to native learner attempts.
 * @param ctx - Preset-scoped host services.
 */
export function registerLearningFeedback(ctx: Context): void {
  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'study_learning_feedback',
    description: 'Record a formative judgment for an actual submitted answer in this conversation. This is tutor feedback, not an official grade or a mastery claim. When the user message already includes allowed concepts/targets, record directly in ONE call with attemptId, outcome, hint, reason (plus conceptId/targetId when applicable). Only call with attemptId alone to inspect older messages that lack inline scope. For audio-only attempts (no text answer), outcome must be unknown; do not assess unheard audio.',
    parameters: {
      attemptId: { type: 'string', required: true, description: 'The answer identity supplied with the learner submission.' },
      outcome: { type: 'string', enum: ['correct', 'incorrect', 'unknown'], description: 'Omit only when inspecting an older message without inline scope. Use unknown if the question or response cannot be assessed (required for audio-only attempts).' },
      hint: { type: 'string', enum: ['independent', 'assisted', 'unknown'], description: 'Independent only when the observed conversation shows no help or answer exposure before this attempt. Unknown when not established.' },
      reason: { type: 'string', description: 'Brief explanation tied to the original question and actual answer, up to 2000 characters.' },
      conceptId: { type: 'string', description: 'Optional exact concept ID from the inline scope or inspection. Omit when evidence supports only the lesson.' },
      targetId: { type: 'string', description: 'Optional exact target ID (mistakeId or notebook entryId) from the inline scope or inspection for grouped mistakes or batch notebook reviews.' },
    },
    output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.parentSession || agent.session.header.origin === 'subagent' || isStudentTaskSession(agent.session.id) || !agent.session.header.cwd) throw new Error('Use the original main learning conversation.')
      const records = agent.ctx.get('studentRecords')!
      return records.run(agent.session.header.cwd, async (): Promise<StudentJsonValue> => {
        const store = records.ensure(exec), owner = store.courseOwner(), ownerKey = JSON.stringify(owner)
        const attempt = agent.ctx.get('studentRecent')!.attempts(agent.session).find(row => row.id === args.attemptId)
        if (!attempt?.material || JSON.stringify(attempt.material.owner) !== ownerKey) throw new Error('No source-bound actual attempt for this learner and term.')
        const selection = attempt.material.selection
        const catalog = await agent.ctx.get('student')!.knowledge(agent.session.id, { kind: 'catalog' }, exec.signal)
        const books = catalog.kind === 'catalog' ? catalog.books : []
        const { concepts, targets, submittedTargetId } = resolveFeedbackScope(store, ownerKey, selection, books, attempt.targetId)
        if (!args.outcome) return z.json().parse({ question: attempt.question, answer: attempt.answer, recording: attempt.recording, audioOnly: Boolean(attempt.recording && !attempt.answer), concepts, targets, submittedTargetId, existing: store.learningProfile.assessment(ownerKey, agent.session.id, attempt.id) ?? null })
        const assessment = assessmentSchema.parse(args)
        if (assessment.conceptId && !concepts.some(item => item.id === assessment.conceptId)) throw new Error('Choose a concept from the inspected lesson.')
        if (assessment.targetId && !targets.some(item => item.id === assessment.targetId)) throw new Error('Choose a targetId from the inspected selection.')
        if (submittedTargetId && assessment.targetId && assessment.targetId !== submittedTargetId) throw new Error('Use the submittedTargetId for this answer.')
        if (attempt.recording && !attempt.answer && assessment.outcome !== 'unknown') throw new Error('Audio-only attempts retain an unknown outcome; do not infer pronunciation scores.')
        exec.signal.throwIfAborted()
        store.learningProfile.assess(ownerKey, agent.session.id, assessment)
        return { recorded: true, attemptId: attempt.id, source: 'tutor' }
      })
    },
  })), 'student: formative feedback')
}
