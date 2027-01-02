import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId } from '../types.ts';
import { type Playback } from './learning-content.tsx';
import type { CadenceActions } from './cadence-panel.tsx';
import type { TtsReply, TtsRequest } from '../tts/config.ts';
import type { Translate } from './locales.ts';
export type WorkbenchProps = {
    openDesk?: () => void;
    t: Translate;
    openExams?: () => void;
    openReadingLibrary?: () => void;
    openExamAttempt?(sessionId: StudentSessionId, attemptId: string): void;
    cadenceActions?: CadenceActions | undefined;
    synthesizeSpeech?: (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>;
    exportExplainerMp4?: (sessionId: StudentSessionId, request: import('../video/schema.ts').RenderExplainerMp4Request, signal: AbortSignal) => Promise<import('../video/schema.ts').RenderExplainerMp4Reply>;
    rewardCommand(sessionId: StudentSessionId, command: import('../rewards/schema.ts').RewardCommand): Promise<import('../rewards/schema.ts').RewardResult>;
} & Playback & PropsRuntime<'student.desk'>;
/** Session identity resets local navigation and drafts before another learner is rendered. */
export declare function LearningSidebar(props: WorkbenchProps): import("react").JSX.Element;
//# sourceMappingURL=workbench.d.ts.map