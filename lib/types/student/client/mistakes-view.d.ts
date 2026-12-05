import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { MistakeCommand, MistakeReply, TextbookPairing, StudentSessionId } from '../types.ts';
import { NS } from './mistakes-copy.ts';
export interface MistakeActions {
    command(request: MistakeCommand): Promise<MistakeReply>;
    pair(): Promise<TextbookPairing>;
}
export declare function MistakePanel({ sessionId, bookId, pageIds, onOpenChange, useResource, t, mistakeActions }: PropsRuntime<'student.mistakes'> & PropsLocale<typeof NS> & {
    mistakeActions: (session: StudentSessionId) => MistakeActions;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=mistakes-view.d.ts.map