import type { StudentSessionId } from '../types.ts';
interface Position {
    bookId: string;
    lessonId: string;
    index: number;
    title?: string | undefined;
    completed?: string[] | undefined;
    sessionId: StudentSessionId;
    workspace?: string | undefined;
    updatedAt: number;
    total?: number | undefined;
    completedCount?: number | undefined;
}
/** Refresh the desk and companion when either practice position changes. */
export declare function useResumeUpdates(): void;
/** Store one position per session and remove matching copies when practice finishes. */
export declare function resumeStorage<T extends Position>(key: string, same: (left: T, right: T) => boolean): {
    read: (sessionId: StudentSessionId, workspace?: string) => T | undefined;
    save: (value: T) => void;
    remove: (value: T) => void;
};
export {};
//# sourceMappingURL=resume-storage.d.ts.map