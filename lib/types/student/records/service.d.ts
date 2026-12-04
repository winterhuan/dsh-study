/** Host-owned relational records; source materials remain workspace files. */
import { Service, type Context } from '@deepseek-ai/cordis';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import { StudentRecordStore, type RecordChange } from './store.ts';
type Execution = Pick<ToolExecution, 'agent' | 'signal'>;
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentRecords: StudentRecords;
    }
}
/** One database per canonical workspace; disposal closes every connection. */
export declare class StudentRecords extends Service {
    private readonly stores;
    private readonly operations;
    private stopping;
    private readonly lifetime;
    readonly root: string;
    constructor(ctx: Context, config?: {
        root?: string;
    });
    /** Serialize workspace business operations and finish admitted work before closing SQLite. */
    run<T>(workspace: string, operation: () => Promise<T>): Promise<T>;
    /** Existing stores are read without importing or creating business records. */
    current(workspace: string): StudentRecordStore;
    /** Reject normal learning writes when the database is inside an agent-writable root. */
    assertProtected(exec: Execution): string;
    /** Application records are written only through the protected Host. */
    assertLegacyWrite(_workspace: string): never;
    /** Create a fresh schema without importing workspace JSON or prior databases. */
    ensure(exec: Execution): StudentRecordStore;
    /** Commit textbook metadata; retired learning documents cannot be written. */
    commit(store: StudentRecordStore, changes: readonly RecordChange[], signal: AbortSignal): Promise<void>;
}
export {};
//# sourceMappingURL=service.d.ts.map