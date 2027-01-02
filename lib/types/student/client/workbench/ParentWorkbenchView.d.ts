import type { StudentSessionId } from '../../types.ts';
import type { LearningProfileView, LearningTopic } from '../../profile/schema.ts';
import type { TtsReply, TtsRequest } from '../../tts/config.ts';
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../../video/schema.ts';
import { type ProfileActions } from '../learning-profile.tsx';
import type { WorkbenchNavAction, WorkbenchNavState } from '../workbench-nav.ts';
import type { Translate } from '../locales.ts';
export interface ParentWorkbenchViewProps {
    sessionId: StudentSessionId;
    nav: WorkbenchNavState;
    profile: LearningProfileView | undefined;
    profileAvailable: boolean;
    topicId: string;
    evidenceCourseId: string;
    evidenceId: string;
    profileActions: ProfileActions;
    openKnowledge: () => void;
    openKnowledgeLesson?: ((sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => void) | undefined;
    openExams?: (() => void) | undefined;
    openExamAttempt?: ((sessionId: StudentSessionId, attemptId: string) => void) | undefined;
    openMistakes: () => void;
    openManageBooks: () => void;
    synthesizeSpeech?: ((sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    exportExplainerMp4?: ((sessionId: StudentSessionId, request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<RenderExplainerMp4Reply>) | undefined;
    practice: (topic: LearningTopic) => Promise<void>;
    showCourse: (id: string) => void;
    notify: (message: string, success: boolean) => void;
    dispatch: (action: WorkbenchNavAction) => void;
    t: Translate;
}
/** Parent-mode dossier surface with warm amber visual separation and quick review queues. */
export declare function ParentWorkbenchView({ sessionId, nav, profile, profileAvailable, topicId, evidenceCourseId, evidenceId, profileActions, openKnowledge, openKnowledgeLesson, openExams, openExamAttempt, openMistakes, openManageBooks, synthesizeSpeech, exportExplainerMp4, practice, showCourse, notify, dispatch, t, }: ParentWorkbenchViewProps): import("react").JSX.Element;
//# sourceMappingURL=ParentWorkbenchView.d.ts.map