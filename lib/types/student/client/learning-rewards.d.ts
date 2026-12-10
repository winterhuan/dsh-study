import type { RewardCommand, RewardResult, RewardView } from '../rewards/schema.ts';
import type { Translate } from './locales.ts';
/** Compact entry preserves the three learning paths below it. */
export declare function RewardEntry({ data, open, t }: {
    data: RewardView;
    open(): void;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
/** Drafts survive navigation; failed mutations retain the reviewed answer and request identity. */
export declare function LearningRewards({ entry, data, available, command, evidence, home, refresh, page, setPage, notify, t }: {
    entry?: number;
    data: RewardView | undefined;
    available: boolean;
    command(input: RewardCommand): Promise<RewardResult>;
    evidence(id: string): void;
    home(): void;
    refresh(): void;
    page: number;
    setPage(value: number): void;
    notify(message: string, success: boolean): void;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=learning-rewards.d.ts.map