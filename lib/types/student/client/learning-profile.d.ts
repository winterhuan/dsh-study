import type { PersonalProfile, ProfileCommand, LearningProfileView, LearningTopic, LearningStatus } from '../profile/schema.ts';
import type { StudentSessionId } from '../types.ts';
import type { Translate } from './locales.ts';
export interface ProfileActions {
    update(sessionId: StudentSessionId, command: ProfileCommand): Promise<PersonalProfile>;
    openSession(sessionId: StudentSessionId): Promise<void>;
}
export declare function statusLabel(status: LearningStatus, t: Translate): string;
export declare function LearningProfile({ sessionId, data, available, actions, topicId, courseId, evidenceId, selectTopic, page, setPage, practice, openCourse, openExamAttempt, notify, t }: {
    sessionId: StudentSessionId;
    data: LearningProfileView | undefined;
    available: boolean;
    actions: ProfileActions;
    topicId: string;
    courseId?: string;
    evidenceId?: string;
    selectTopic(id: string): void;
    page: number;
    setPage(page: number): void;
    practice(topic: LearningTopic): Promise<void>;
    openCourse(id: string): void;
    openExamAttempt?(sessionId: StudentSessionId, attemptId: string): void;
    notify(message: string, success: boolean): void;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=learning-profile.d.ts.map