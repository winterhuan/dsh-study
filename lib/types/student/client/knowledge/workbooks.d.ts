import { type ReactNode } from 'react';
import type { StudentSessionId, WorkbookCommand, WorkbookReply } from '../../types.ts';
import type { KnowledgeBook } from '../../knowledge/schema.ts';
import type { Translate } from './copy.ts';
/** Session-scoped calls use the existing student remote boundary. */
export type WorkbookAction = (id: StudentSessionId, command: WorkbookCommand, signal: AbortSignal) => Promise<WorkbookReply>;
interface Props {
    books: KnowledgeBook[];
    sessionId: StudentSessionId;
    t: Translate;
    workbook: WorkbookAction;
    lessonId?: string;
    audio?: ReactNode;
    mistakes?: ReactNode;
    manage?: () => void;
    notify?: ((message: string, success: boolean) => void) | undefined;
    onRefresh?: () => void;
}
/** Keep each directory and draft bound to the workspace and selected lesson. */
export declare function Workbooks({ books, sessionId, t, workbook, lessonId, audio, mistakes, manage, notify, onRefresh }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=workbooks.d.ts.map