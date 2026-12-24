/** Zero-LLM deterministic preparation of local practice items, listening audio and recitation segments. */
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { StudentRecordStore } from '../records/store.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
import { supportsLocalPractice, type PracticePrepared } from './schema.ts';
export { supportsLocalPractice };
/** Deterministically validate sources and build a zero-wait local practice payload.
 * @param exec - Authorized agent and cancellation signal.
 * @param store - Workspace SQLite store.
 * @param selection - Validated material selection.
 * @param books - Current knowledge catalog.
 * @returns Prepared local practice items, audio or recitation segments.
 */
export declare function prepareLocalPractice(exec: {
    agent: Agent;
    signal: AbortSignal;
}, store: StudentRecordStore, selection: TutoringSelection, books: KnowledgeBook[]): Promise<PracticePrepared>;
//# sourceMappingURL=prepare.d.ts.map