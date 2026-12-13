import type { StudentSessionId, WritingPortfolioEntry } from '../types.ts';
import type { Translate } from './locales.ts';
/** Render first-draft vs latest-revision diffs for Chinese or English writing guidance submissions. */
export declare function WritingPortfolio({ entries, openSession, subject, t, }: {
    entries: readonly WritingPortfolioEntry[];
    openSession(sessionId: StudentSessionId): void;
    subject?: 'chinese' | 'english';
    t: Translate;
}): import("react").JSX.Element | null;
//# sourceMappingURL=writing-portfolio.d.ts.map