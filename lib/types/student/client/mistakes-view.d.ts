import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { MistakeCommand, MistakeReply, StudentSessionId } from '../types.ts';
import { NS } from './mistakes-copy.ts';
export interface MistakeActions {
    openSession(id: string): Promise<void>;
    command(request: MistakeCommand): Promise<MistakeReply>;
}
export declare function MistakePanel({ active, sessionId, bookId, pageIds, useResource, t, mistakeActions }: PropsRuntime<'student.mistakes'> & PropsLocale<typeof NS> & {
    active?: boolean;
    mistakeActions: (session: StudentSessionId) => MistakeActions;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=mistakes-view.d.ts.map