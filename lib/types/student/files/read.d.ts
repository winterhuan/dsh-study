import type { FsInfo, FsTargetKey, FsVersion, FsWriteIntent } from '@deepseek-ai/dsh-fs';
/** Stable observation supplied by the execution-world filesystem. */
export interface FileObservation extends FsInfo {
    targetKey: FsTargetKey;
}
/** Narrow filesystem adapter. Read-only clients omit writes. */
export interface StudyFiles {
    stat(path: string, signal: AbortSignal): Promise<FileObservation | undefined>;
    list(path: string, signal: AbortSignal): Promise<{
        name: string;
        type: FsInfo['type'];
    }[]>;
    read(path: string, signal: AbortSignal, limit: number): Promise<Uint8Array>;
    write?(path: string, content: string, intent: FsWriteIntent, signal: AbortSignal): Promise<FsVersion>;
    remove?(path: string, version: FsVersion, signal: AbortSignal): Promise<void>;
}
//# sourceMappingURL=read.d.ts.map