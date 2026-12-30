import type { HistoryScope } from '../profile/history.ts';
import type { LearningProfileView, LearningTopic } from '../profile/schema.ts';
import type { Translate } from './locales.ts';
export declare function HistoryFilters({ lessons, topics, scope, select, t }: {
    lessons: LearningTopic[];
    topics: LearningTopic[];
    scope: HistoryScope;
    select(scope: HistoryScope): void;
    t: Translate;
}): import("react").JSX.Element;
export declare function HistoryStats({ data, t }: {
    data: NonNullable<LearningProfileView['history']>;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=history.d.ts.map