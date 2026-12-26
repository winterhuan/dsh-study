import type { StudentSessionId } from '../types.ts';
import type { ExamActions } from './exams-view.tsx';
import type { ExamTranslate } from './exams-copy.ts';
export declare function SchoolPaperManager({ sessionId, actions, t, run, busy }: {
    sessionId: StudentSessionId;
    actions: ExamActions;
    t: ExamTranslate;
    run(action: () => Promise<unknown>): Promise<boolean>;
    busy: boolean;
}): import("react").JSX.Element | null;
//# sourceMappingURL=school-papers-view.d.ts.map