import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { type ExamVersion } from './schema.ts';
type Row = Record<string, SQLOutputValue>;
export declare function clearDetails(db: DatabaseSync, item: number): void;
export declare function hasTable(db: DatabaseSync, name: string): boolean;
interface VersionMeta {
    id: string;
    owner: string;
    number: number;
    revision: number;
    createdAt: number;
    status: 'sealed' | 'draft';
    sealedAt?: number | null;
    from?: string | undefined;
}
export declare function writeVersion(db: DatabaseSync, v: ExamVersion, meta: VersionMeta): void;
export declare function readVersion(db: DatabaseSync, row: Row, attemptId?: string): ExamVersion;
export {};
//# sourceMappingURL=paper-versions.d.ts.map