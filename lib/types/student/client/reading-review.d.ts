import type { TutoringAnswer } from '../tutoring/answer.ts';
import type { Translate } from './locales.ts';
/** Local recognition callback accepts an exact listening source and cancellation. */
export type CheckReading = (answer: TutoringAnswer, signal: AbortSignal) => Promise<{
    reference: string;
    text: string;
}>;
/** Keep recognition local to this recording; unmount cancels work and discards its draft. */
export declare function ReadingReview({ input, check, confirm, checking, disabled, t }: {
    input: TutoringAnswer;
    check: CheckReading;
    confirm(value: TutoringAnswer['readingReview']): void;
    checking(value: boolean): void;
    disabled: boolean;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=reading-review.d.ts.map