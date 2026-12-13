import type { StudentSessionId, WritingPortfolioEntry } from '../types.ts';
import type { Translate } from './locales.ts';
/** Render first-draft vs latest-revision character diffs for Chinese writing guidance submissions. */
export declare function WritingPortfolio({ entries, openSession, t, }: {
    entries: readonly WritingPortfolioEntry[];
    openSession(sessionId: StudentSessionId): void;
    t: Translate;
}): import("react").JSX.Element | null;
//# sourceMappingURL=writing-portfolio.d.ts.map