import type { BankActivity, BankCommand } from '../../bank/schema.ts';
import { type ReadScan } from './materials.tsx';
type Props = {
    zh: boolean;
    read: ReadScan;
    value: BankActivity;
    busy: boolean;
    run: (command: BankCommand, close?: boolean) => void;
    back: () => void;
    onMistake: (id: string) => void;
};
export declare const labels: Record<string, [string, string]>;
export declare function label(key: string, zh: boolean): string;
/** Responses are editable until submission. Later changes are grades and feedback only. */
export declare function BankActivityView({ value, read, zh, busy, run, back, onMistake }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=bank-activity.d.ts.map