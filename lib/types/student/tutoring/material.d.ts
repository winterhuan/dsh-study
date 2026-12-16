import type { AttachmentStore, AttachmentAdmissionPart } from '@deepseek-ai/dsh-attachment';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { StudentRecordStore } from '../records/store.ts';
import type { TutoringSelection } from './schema.ts';
/** Read the selected revision and supply its source as one native tutoring prompt. */
export declare function tutoringMaterial(exec: Pick<ToolExecution, 'agent' | 'signal'>, store: StudentRecordStore, attachments: AttachmentStore, selection: TutoringSelection, books: KnowledgeBook[], includeBackground?: boolean, includeImages?: boolean): Promise<AttachmentAdmissionPart[]>;
//# sourceMappingURL=material.d.ts.map