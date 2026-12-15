import { type ReactNode } from 'react';
import type { TutoringAnswer } from '../tutoring/answer.ts';
import type { Translate } from './locales.ts';
/** Authorized admission supplied by the slot registration. */
export type SubmitTutoringAnswer = (answer: TutoringAnswer, requestId: string) => Promise<void>;
/** Keep the draft on failure and reuse the request identity for unchanged retries.
 * @param props - Teaching source, localized labels and native admission callback.
 * @returns An answer form beside its teaching aid.
 */
export declare function TutoringAnswerForm({ sessionId, draftHint, callId, sourceKind, initialQuestion, children, submit, t, defaultCollapsed, autoSubmitFromFrame }: {
    sessionId?: string;
    draftHint?: ((prompt: string) => void) | undefined;
    callId: string;
    sourceKind?: 'aid' | 'turn';
    initialQuestion?: string;
    children?: ReactNode;
    submit?: SubmitTutoringAnswer;
    t: Translate;
    defaultCollapsed?: boolean;
    autoSubmitFromFrame?: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=tutoring-answer.d.ts.map