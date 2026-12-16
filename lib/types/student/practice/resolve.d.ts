/** Resolve learner practice submissions against current Host-owned materials. */
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import { attemptMaterialSchema } from '../profile/schema.ts';
import type { StudentRecordStore } from '../records/store.ts';
import type { z } from 'zod';
import type { PracticeVariantPrefetcher } from './prefetch.ts';
import { type PracticeRecordInput, type VerifiedPracticeRecordInput } from './schema.ts';
type AttemptMaterial = z.infer<typeof attemptMaterialSchema>;
/** Reconstruct one record from the current material before it reaches persistent evidence. */
export declare function resolvePracticeRecord(agent: Agent, store: StudentRecordStore, workspace: string, books: KnowledgeBook[], variants: PracticeVariantPrefetcher, input: PracticeRecordInput, signal: AbortSignal, packMaterial?: AttemptMaterial): Promise<VerifiedPracticeRecordInput>;
export {};
//# sourceMappingURL=resolve.d.ts.map