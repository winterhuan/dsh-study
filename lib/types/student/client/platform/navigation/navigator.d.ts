/**
 * Unified cross-panel navigation service consolidating workbench routes, local practice launches,
 * knowledge library sections/lessons, and exam attempt/version navigation.
 */
import type { StudentSessionId } from '../../../types.ts';
import type { TutoringSelection } from '../../../tutoring/schema.ts';
import { type KnowledgeIntent, type KnowledgeSection, type KnowledgeSectionIntent, type LearningTarget } from '../../knowledge-intent.ts';
import { type WorkbenchRouteIntent } from '../../workbench-intent.ts';
export type WorkbenchTopRoute = 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence';
export interface ExamNavigationTarget {
    readonly sessionId?: StudentSessionId | undefined;
    readonly attemptId?: string | undefined;
    readonly versionId?: string | undefined;
}
export interface ExamNavigationIntent extends ExamNavigationTarget {
    readonly sequence: number;
}
export interface StudyNavigatorHostHooks {
    /** Select the main Knowledge Library panel in DSH layout. */
    selectKnowledgePanel?: (() => void) | undefined;
    /** Select the main Exams panel in DSH layout. */
    selectExamsPanel?: (() => void) | undefined;
    /** Open the right-side student learning workbench tab. */
    openWorkbenchTab?: (() => void) | undefined;
    /** Optional hook to open/unarchive a specific session before activating workbench routes. */
    openSession?: ((sessionId: StudentSessionId) => Promise<void> | void) | undefined;
}
export interface StudyNavigator {
    openWorkbenchRoute(route: WorkbenchTopRoute, options?: {
        sessionId?: StudentSessionId | undefined;
    } | undefined): Promise<void>;
    openWorkbenchPractice(selection: TutoringSelection, options?: {
        sessionId?: StudentSessionId | undefined;
    } | undefined): Promise<void>;
    openKnowledgeSection(section: KnowledgeSection, target?: LearningTarget | undefined): void;
    openKnowledgeLesson(sessionId: StudentSessionId, bookId: string, lessonId: string, options?: {
        audioId?: string | undefined;
        workbook?: boolean | undefined;
    } | undefined): void;
    openExam(target?: ExamNavigationTarget | undefined): void;
    openExamAttempt(sessionId: StudentSessionId, attemptId: string): void;
    openExamVersion(sessionId: StudentSessionId, versionId: string): void;
    readWorkbenchIntent(): WorkbenchRouteIntent | undefined;
    consumeWorkbenchIntent(intent: WorkbenchRouteIntent): void;
    subscribeWorkbenchIntent(listener: () => void): () => void;
    readKnowledgeLessonIntent(): KnowledgeIntent | undefined;
    consumeKnowledgeLessonIntent(intent: KnowledgeIntent): void;
    readKnowledgeSectionIntent(): KnowledgeSectionIntent | undefined;
    consumeKnowledgeSectionIntent(intent: KnowledgeSectionIntent): void;
    subscribeKnowledgeIntent(listener: () => void): () => void;
    readExamIntent(): ExamNavigationIntent | undefined;
    consumeExamIntent(intent: ExamNavigationIntent): void;
    subscribeExamIntent(listener: () => void): () => void;
}
/** Publish a one-shot exam navigation intent (attemptId or versionId). */
export declare function requestExamNavigation(target: ExamNavigationTarget): number;
/** Read the pending exam navigation intent, if any. */
export declare function readExamNavigation(): ExamNavigationIntent | undefined;
/** Consume a handled exam navigation intent. */
export declare function clearExamNavigation(intent: ExamNavigationIntent): void;
/** Subscribe to cross-panel exam navigation intents. */
export declare function subscribeExamNavigation(listener: () => void): () => void;
/**
 * Create a unified `StudyNavigator` bridging DSH layout panel switching with one-shot
 * workbench, knowledge-library, and exam routing intents.
 */
export declare function createStudyNavigator(hooks?: StudyNavigatorHostHooks): StudyNavigator;
export type { KnowledgeIntent, KnowledgeSection, KnowledgeSectionIntent, LearningTarget, WorkbenchRouteIntent };
//# sourceMappingURL=navigator.d.ts.map