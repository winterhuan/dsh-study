import type { DatabaseSync } from 'node:sqlite';
import type { GraphCommand } from './graph-schema.ts';
type Edit = Extract<GraphCommand, {
    action: 'edit';
}>;
export declare function editPoint(db: DatabaseSync, owner: string, { pointId, details }: Edit): void;
/** The graph command owns the encompassing transaction, including validation of its reply. */
export declare function mergePoint(db: DatabaseSync, owner: string, keep: string, alias: string): void;
export {};
//# sourceMappingURL=graph-edit.d.ts.map