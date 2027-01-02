/**
 * Unified cross-panel navigation service consolidating workbench routes, local practice launches,
 * knowledge library sections/lessons, and exam attempt/version navigation.
 */
import type { StudentSessionId } from '../../../types.ts'
import type { TutoringSelection } from '../../../tutoring/schema.ts'
import { createIntentChannel } from '../../client-utils.tsx'
import {
  clearKnowledgeIntent,
  clearKnowledgeSectionIntent,
  readKnowledgeIntent,
  readKnowledgeSectionIntent,
  requestKnowledgeLesson,
  requestKnowledgeSection,
  subscribeKnowledgeIntent,
  type KnowledgeIntent,
  type KnowledgeSection,
  type KnowledgeSectionIntent,
  type LearningTarget,
} from '../../knowledge-intent.ts'
import {
  clearWorkbenchRouteIntent,
  readWorkbenchRouteIntent,
  requestWorkbenchPractice,
  requestWorkbenchRoute,
  subscribeWorkbenchRouteIntent,
  type WorkbenchRouteIntent,
} from '../../workbench-intent.ts'

export type WorkbenchTopRoute = 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence'

export interface ExamNavigationTarget {
  readonly sessionId?: StudentSessionId | undefined
  readonly attemptId?: string | undefined
  readonly versionId?: string | undefined
}

export interface ExamNavigationIntent extends ExamNavigationTarget {
  readonly sequence: number
}

export interface StudyNavigatorHostHooks {
  /** Select the main Knowledge Library panel in DSH layout. */
  selectKnowledgePanel?: (() => void) | undefined
  /** Select the main Exams panel in DSH layout. */
  selectExamsPanel?: (() => void) | undefined
  /** Open the right-side student learning workbench tab. */
  openWorkbenchTab?: (() => void) | undefined
  /** Optional hook to open/unarchive a specific session before activating workbench routes. */
  openSession?: ((sessionId: StudentSessionId) => Promise<void> | void) | undefined
}

export interface StudyNavigator {
  openWorkbenchRoute(route: WorkbenchTopRoute, options?: { sessionId?: StudentSessionId | undefined } | undefined): Promise<void>
  openWorkbenchPractice(selection: TutoringSelection, options?: { sessionId?: StudentSessionId | undefined } | undefined): Promise<void>
  openKnowledgeSection(section: KnowledgeSection, target?: LearningTarget | undefined): void
  openKnowledgeLesson(
    sessionId: StudentSessionId,
    bookId: string,
    lessonId: string,
    options?: { audioId?: string | undefined; workbook?: boolean | undefined } | undefined,
  ): void
  openExam(target?: ExamNavigationTarget | undefined): void
  openExamAttempt(sessionId: StudentSessionId, attemptId: string): void
  openExamVersion(sessionId: StudentSessionId, versionId: string): void
  readWorkbenchIntent(): WorkbenchRouteIntent | undefined
  consumeWorkbenchIntent(intent: WorkbenchRouteIntent): void
  subscribeWorkbenchIntent(listener: () => void): () => void
  readKnowledgeLessonIntent(): KnowledgeIntent | undefined
  consumeKnowledgeLessonIntent(intent: KnowledgeIntent): void
  readKnowledgeSectionIntent(): KnowledgeSectionIntent | undefined
  consumeKnowledgeSectionIntent(intent: KnowledgeSectionIntent): void
  subscribeKnowledgeIntent(listener: () => void): () => void
  readExamIntent(): ExamNavigationIntent | undefined
  consumeExamIntent(intent: ExamNavigationIntent): void
  subscribeExamIntent(listener: () => void): () => void
}

const examChannel = createIntentChannel<ExamNavigationTarget>()

/** Publish a one-shot exam navigation intent (attemptId or versionId). */
export function requestExamNavigation(target: ExamNavigationTarget): number {
  return examChannel.publish(target)
}

/** Read the pending exam navigation intent, if any. */
export function readExamNavigation(): ExamNavigationIntent | undefined {
  return examChannel.read()
}

/** Consume a handled exam navigation intent. */
export function clearExamNavigation(intent: ExamNavigationIntent): void {
  examChannel.consume(intent.sequence)
}

/** Subscribe to cross-panel exam navigation intents. */
export function subscribeExamNavigation(listener: () => void): () => void {
  return examChannel.subscribe(listener)
}

/**
 * Create a unified `StudyNavigator` bridging DSH layout panel switching with one-shot
 * workbench, knowledge-library, and exam routing intents.
 */
export function createStudyNavigator(hooks: StudyNavigatorHostHooks = {}): StudyNavigator {
  return {
    async openWorkbenchRoute(route, options) {
      if (options?.sessionId && hooks.openSession) {
        await hooks.openSession(options.sessionId)
      }
      requestWorkbenchRoute(route)
      hooks.openWorkbenchTab?.()
    },
    async openWorkbenchPractice(selection, options) {
      if (options?.sessionId && hooks.openSession) {
        await hooks.openSession(options.sessionId)
      }
      hooks.openWorkbenchTab?.()
      requestWorkbenchPractice(selection)
    },
    openKnowledgeSection(section, target) {
      requestKnowledgeSection(section, target)
      hooks.selectKnowledgePanel?.()
    },
    openKnowledgeLesson(sessionId, bookId, lessonId, options) {
      requestKnowledgeLesson(sessionId, bookId, lessonId, options?.audioId, options?.workbook ?? false)
      hooks.selectKnowledgePanel?.()
    },
    openExam(target) {
      if (target) requestExamNavigation(target)
      hooks.selectExamsPanel?.()
    },
    openExamAttempt(sessionId, attemptId) {
      requestExamNavigation({ sessionId, attemptId })
      hooks.selectExamsPanel?.()
    },
    openExamVersion(sessionId, versionId) {
      requestExamNavigation({ sessionId, versionId })
      hooks.selectExamsPanel?.()
    },
    readWorkbenchIntent: readWorkbenchRouteIntent,
    consumeWorkbenchIntent: clearWorkbenchRouteIntent,
    subscribeWorkbenchIntent: subscribeWorkbenchRouteIntent,
    readKnowledgeLessonIntent: readKnowledgeIntent,
    consumeKnowledgeLessonIntent: clearKnowledgeIntent,
    readKnowledgeSectionIntent: readKnowledgeSectionIntent,
    consumeKnowledgeSectionIntent: clearKnowledgeSectionIntent,
    subscribeKnowledgeIntent,
    readExamIntent: readExamNavigation,
    consumeExamIntent: clearExamNavigation,
    subscribeExamIntent: subscribeExamNavigation,
  }
}

export type { KnowledgeIntent, KnowledgeSection, KnowledgeSectionIntent, LearningTarget, WorkbenchRouteIntent }
