import type { StudentSessionId } from '../types.ts';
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