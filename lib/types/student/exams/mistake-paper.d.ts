/** Build math mistake redo drafts (zero-LLM) and variant consolidation drafts from confirmed math mistakes. */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Mistake } from '../mistakes/schema.ts';
import { type ExamConcept, type ExamVersion, type MistakeExamRequest } from './schema.ts';
/** One confirmed math mistake paired with its resolved current textbook concept reference. */
export interface MistakePaperItem {
    mistake: Mistake;
    concept: ExamConcept;
    sourceTitle: string;
}
/** Build a zero-LLM redo paper draft directly from confirmed math mistakes while hiding prior wrong answers.
 * @param request - Validated mistake exam request (`mode: 'redo'`).
 * @param items - Confirmed math mistakes with resolved textbook concepts from the same active math book.
 * @returns Validated ExamVersion draft ready for parent review and sealing.
 */
export declare function buildMistakeRedoDraft(request: MistakeExamRequest, items: readonly MistakePaperItem[]): ExamVersion;
/** Generate a transfer-variant consolidation draft from confirmed math mistakes through a restricted native session. */
export declare function generateMistakeVariantDraft(ctx: Context, agent: Agent, request: MistakeExamRequest, items: readonly MistakePaperItem[], timeoutMs: number, signal: AbortSignal): Promise<ExamVersion>;
//# sourceMappingURL=mistake-paper.d.ts.map