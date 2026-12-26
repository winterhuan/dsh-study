/** Build math/English mistake redo drafts (zero-LLM) and variant consolidation drafts from confirmed mistakes. */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Mistake } from '../mistakes/schema.ts';
import { type ExamConcept, type ExamVersion, type MistakeExamRequest } from './schema.ts';
/** One confirmed mistake paired with its resolved current textbook concept reference. */
export interface MistakePaperItem {
    revision?: number;
    mistake: Mistake;
    concept?: ExamConcept;
    /** Active subject book used as the paper context when the mistake has no reliable concept link. */
    bookId?: string;
    sourceTitle: string;
}
/** Build a zero-LLM redo paper draft directly from confirmed math or English mistakes while hiding prior wrong answers.
 * @param request - Validated mistake exam request (`mode: 'redo'`).
 * @param items - Confirmed mistakes with resolved textbook concepts from the same active book.
 * @param subject - Subject of the mistake set (`'math'` by default for backward compatibility).
 * @returns Validated ExamVersion draft ready for parent review and sealing.
 */
export declare function buildMistakeRedoDraft(request: MistakeExamRequest, items: readonly MistakePaperItem[], subject?: 'math' | 'english'): ExamVersion;
/** Generate a transfer-variant consolidation draft from confirmed math or English mistakes through a restricted native session. */
export declare function generateMistakeVariantDraft(ctx: Context, agent: Agent, request: MistakeExamRequest, items: readonly MistakePaperItem[], timeoutMs: number, signal: AbortSignal, subject?: 'math' | 'english'): Promise<ExamVersion>;
//# sourceMappingURL=mistake-paper.d.ts.map