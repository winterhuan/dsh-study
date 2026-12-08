import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { MistakeCommand, MistakeReply, StudentSessionId } from '../types.ts';
import { NS } from './mistakes-copy.ts';
/** Mutations retain Host revision checks; notices live outside the notebook panel. */
export interface MistakeActions {
    practice?(id: string, revision: number, requestId: string): Promise<void>;
    openSession(id: string): Promise<void>;
    command(request: MistakeCommand): Promise<MistakeReply>;
    notify(message: string, success: boolean): void;
}
type Props = PropsRuntime<'student.mistakes'> & PropsLocale<typeof NS> & {
    active?: boolean;
    mistakeActions: (session: StudentSessionId) => MistakeActions;
};
/** Subject browsing remains mounted behind intake and question dialogs. */
export declare function MistakePanel(props: Props): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=mistakes-view.d.ts.map