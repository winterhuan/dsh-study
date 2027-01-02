/** Unified subject notebooks container inside the right-hand Study Workbench. */
import { type ReactNode } from 'react';
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId } from '../../types.ts';
import type { LearningProfileView } from '../../profile/schema.ts';
import type { TutoringSelection } from '../../tutoring/schema.ts';
import type { TtsReply, TtsRequest } from '../../tts/config.ts';
import type { VocabularyActions } from '../vocabulary-actions.ts';
import type { ChineseWordbookActions } from '../chinese-wordbook-actions.ts';
import type { MathNotebookActions } from '../math-notebook-actions.ts';
import type { WordbookTab } from '../workbench-nav.ts';
import type { Translate } from '../locales.ts';
export interface NotebooksViewProps {
    sessionId: StudentSessionId;
    visible: boolean;
    isNotebooks: boolean;
    useResource: PropsRuntime<'student.desk'>['useResource'];
    wordbookTab: WordbookTab;
    onSelectWordbookTab: (tab: WordbookTab) => void;
    profile: LearningProfileView | undefined;
    vocabulary?: VocabularyActions | undefined;
    chineseWordbook?: ChineseWordbookActions | undefined;
    mathNotebook?: MathNotebookActions | undefined;
    canStartTutoring: boolean;
    launchSelection: (sid: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>;
    openKnowledgeLesson?: ((sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => void) | undefined;
    openExams?: (() => void) | undefined;
    synthesizeSpeech?: ((sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    loadingFallback: ReactNode;
    notify: (message: string, success: boolean) => void;
    t: Translate;
}
/** Lazy-loaded English, Chinese, and Math subject notebook tabs. */
export declare function NotebooksView({ sessionId, visible, isNotebooks, useResource, wordbookTab, onSelectWordbookTab, profile, vocabulary, chineseWordbook, mathNotebook, canStartTutoring, launchSelection, openKnowledgeLesson, openExams, synthesizeSpeech, loadingFallback, notify, t, }: NotebooksViewProps): import("react").JSX.Element;
//# sourceMappingURL=NotebooksView.d.ts.map