import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { PersistedPracticeAttempt, PracticeRecordInput } from '../student/practice/schema.ts';
import type { NS } from '../student/client/locales.ts';
import type { SubmitTutoringAnswer } from '../student/client/tutoring-answer.tsx';
import type { TtsReply, TtsRequest } from '../student/tts/config.ts';
/** Student-session callbacks for persistent 3D practice and main-conversation tutoring. */
export interface Lab3dHandlers {
    /** Session-bound cancellable TTS; browsers provide read-aloud when absent or delegated. */
    synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    /** Submit the retained exercise and learner answer to the tutor. */
    submitToTutor?: SubmitTutoringAnswer;
    /** Record and deterministically check a source-bound submission on the Host. */
    recordPractice?: (input: PracticeRecordInput) => Promise<PersistedPracticeAttempt>;
    /** Notify the existing reward flow after the Host confirms a correct attempt. */
    onLocalCorrect?: () => void;
}
/**
 * Render a persisted 3D lab result without creating a WebGL context until explicitly activated.
 * @param props - Tool result identity, locale and optional Student practice/tutoring callbacks.
 * @returns A keyed interactive lab, or a localized unavailable/loading state for invalid results.
 */
export declare function Lab3dCard({ callId, block, t, ...handlers }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS> & Lab3dHandlers): import("react").JSX.Element;
//# sourceMappingURL=Lab3dCard.d.ts.map