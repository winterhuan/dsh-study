import type { GraphCommand, BankCommand, StudentJsonValue, StudentSessionId } from '../../types.ts';
import { type LearningTarget } from '../knowledge-intent.ts';
export interface StudyActions {
    graph(session: StudentSessionId, command: GraphCommand): Promise<StudentJsonValue>;
    bank(session: StudentSessionId, command: BankCommand): Promise<StudentJsonValue>;
    workbookImage(session: StudentSessionId, pageId: string, photoId: string, signal: AbortSignal): Promise<{
        data: string;
        mediaType: string;
    }>;
    notify(message: string, success: boolean): void;
    openExamVersion(session: StudentSessionId, versionId: string): void;
}
/** Tie navigation to the active workspace. Each route validates its own reply in the on-demand module. */
export declare function StudyTools({ sessionId, actions, section, zh, target }: {
    sessionId: StudentSessionId;
    actions: StudyActions;
    section: 'graph' | 'bank';
    zh: boolean;
    target: LearningTarget | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=study-tools.d.ts.map