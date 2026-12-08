import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import type { StudentRecordStore } from '../records/store.ts';
import { type ActivitySelection, type ActivitySource } from './activity-schema.ts';
import { type LearningAsset } from './activity-store.ts';
type Execution = Pick<ToolExecution, 'agent' | 'signal'>;
export declare function snapshotActivitySource(exec: Execution, store: StudentRecordStore, selection: ActivitySelection): Promise<{
    source: ActivitySource;
    assets: LearningAsset[];
}>;
/** Compare navigation metadata without requiring retained source bytes to remain in the library. */
export declare function activitySourceState(exec: Execution, store: StudentRecordStore, source: ActivitySource): Promise<'current' | 'changed' | 'missing'>;
export {};
//# sourceMappingURL=activity-source.d.ts.map