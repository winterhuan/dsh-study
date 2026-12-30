import type { BankCommand, BankReply } from '../../bank/schema.ts';
import type { LearningTarget } from '../knowledge-intent.ts';
import type { ReadScan } from './materials.tsx';
type Props = {
    zh: boolean;
    read: ReadScan;
    target?: LearningTarget | undefined;
    request: (command: BankCommand) => Promise<BankReply>;
    onPoint: (id: string) => void;
    onMistake: (id: string) => void;
    openVersion: (id: string) => void;
};
/** One screen for reviewing assignments and running independent, resumable practice. */
export declare function Bank({ zh, read, target, request, onPoint, onMistake, openVersion }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=bank.d.ts.map