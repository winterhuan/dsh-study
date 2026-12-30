import type { PersonalProfile, ProfileCommand, LearningProfileView, LearningTopic, LearningStatus, LearningActivityKind } from '../profile/schema.ts';
import type { StudentSessionId } from '../types.ts';
import type { Translate } from './locales.ts';
/** Authorized profile mutations and session navigation supplied by the workbench. */
export interface ProfileActions {
    recoverAssessment?(sessionId: StudentSessionId, prompt: string): Promise<void>;
    update(sessionId: StudentSessionId, command: ProfileCommand): Promise<PersonalProfile>;
    openSession(sessionId: StudentSessionId): Promise<void>;
}
/** Map a descriptive learning status to its localized label. */
export declare function statusLabel(status: LearningStatus, t: Translate): string;
/** Map a specialized activity stream kind to its localized badge label. */
export declare function activityLabel(kind: LearningActivityKind, t: Translate): string;
/** Parent-facing learning profile dossier showing knowledge mastery, evidence records, weekly review, and basic info. */
export declare function LearningProfile({ sessionId, data, available, actions, topicId, courseId, evidenceId, selectTopic, page, setPage, setFilters, recordsEntry, practice, openCourse, openExamAttempt, openExams, openMistakes, openManageBooks, openBank, openKnowledgeLesson, openRewards, synthesizeSpeech, exportExplainerMp4, notify, t }: {
    openBank?(target: {
        questionIds?: string[];
        pointId?: string;
    }): void;
    recordsEntry?: number;
    setFilters?(filters: Pick<import('../profile/service.ts').ProfileQuery, 'source' | 'outcome' | 'unassessedOnly' | 'scope'>): void;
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
    openExams?(): void;
    openMistakes?(): void;
    openManageBooks?(): void;
    openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string): void;
    openRewards?(): void;
    synthesizeSpeech?: ((sessionId: StudentSessionId, request: import('../tts/config.ts').TtsRequest, signal: AbortSignal) => Promise<import('../tts/config.ts').TtsReply>) | undefined;
    exportExplainerMp4?: ((sessionId: StudentSessionId, request: import('../video/schema.ts').RenderExplainerMp4Request, signal: AbortSignal) => Promise<import('../video/schema.ts').RenderExplainerMp4Reply>) | undefined;
    notify(message: string, success: boolean): void;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=learning-profile.d.ts.map