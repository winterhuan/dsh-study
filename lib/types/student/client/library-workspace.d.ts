import type { StudentSessionId } from '../types.ts';
/** Select active non-subagent student workspace sessions from the client session store. */
export declare function selectStudentSessions<T extends {
    cwd?: string;
    parentId?: unknown;
    origin?: string;
    projectionValues?: {
        agentPreset?: unknown;
    };
}>(state: {
    ids: readonly string[];
    byId: Record<string, T | undefined>;
}): T[];
/** Reference-equality comparator for session list selectors. */
export declare function sameSessionList<T>(a: readonly T[], b: readonly T[]): boolean;
/** Select and track one main learning workspace session across background task updates. */
export declare function useLibraryWorkspace<T extends {
    id: StudentSessionId;
    cwd?: string | undefined;
}>(candidates: T[], source?: StudentSessionId): {
    session: T | undefined;
    workspaces: T[];
    selectWorkspace: (cwd: string) => void;
};
//# sourceMappingURL=library-workspace.d.ts.map