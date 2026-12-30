import type { Capture, MistakeCommand } from '../types.ts';
import type { Translate } from './mistakes-copy.ts';
type Intake = Extract<MistakeCommand, {
    action: 'record';
}>;
/** One deliberate submission creates a past answer. A retry keeps its operation ID. */
export declare function HistoricalMistake({ subject, busy, t, save }: {
    subject: Capture['subject'] | undefined;
    busy: boolean;
    t: Translate;
    save(command: Intake, done: () => void): void;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=mistake-intake.d.ts.map