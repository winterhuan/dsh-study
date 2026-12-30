import type { BankCommand, BankQuestion, BankList } from '../../bank/schema.ts';
import { type ReadScan } from './materials.tsx';
type Subject = Exclude<BankQuestion['subject'], 'other'>;
type Send = (command: BankCommand) => void;
export declare function subjects(zh: boolean): {
    math: string;
    chinese: string;
    english: string;
};
export declare function AddQuestion({ zh, initial, variant, subject: initialSubject, cancel, run }: {
    zh: boolean;
    initial?: BankQuestion | undefined;
    variant: boolean;
    subject: Subject | undefined;
    cancel: () => void;
    run: Send;
}): import("react").JSX.Element;
type ReviewProps = {
    zh: boolean;
    items: BankQuestion[];
    points: BankList['points'];
    run: Send;
    cancel: () => void;
    read: ReadScan;
};
/** Every choice is local to one question. Skipping a row preserves its current review. */
export declare function SuggestedPoints({ zh, items, run, cancel, read }: ReviewProps): import("react").JSX.Element;
export declare function DecidePoints({ zh, items, points, run, cancel, read }: ReviewProps): import("react").JSX.Element;
export declare function QuestionCard({ zh, q, read, selected, toggle, review, edit, practice, onPoint, onMistake }: {
    zh: boolean;
    q: BankQuestion;
    read: ReadScan;
    selected: boolean;
    toggle: () => void;
    review: () => void;
    edit: (variant: boolean) => void;
    practice: (source: 'targeted' | 'redo' | 'correction' | 'variant', mistakeId?: string) => void;
    onPoint: (id: string) => void;
    onMistake: (id: string) => void;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=bank-question.d.ts.map