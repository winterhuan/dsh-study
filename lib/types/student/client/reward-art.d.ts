/** Decorative artwork from the approved adventure prototype; contains no user content. */
import type { RewardTheme } from '../rewards/schema.ts';
declare const drawings: {
    otter: string;
    turtle: string;
    whale: string;
    shell: string;
    fox: string;
    sprout: string;
    rocket: string;
    planet: string;
};
export declare function rewardArt(theme: RewardTheme, character?: keyof typeof drawings | '', scene?: boolean): string;
export {};
//# sourceMappingURL=reward-art.d.ts.map