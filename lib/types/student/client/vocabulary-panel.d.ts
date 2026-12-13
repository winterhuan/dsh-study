import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId, TutoringSelection } from '../types.ts';
import type { LearningStatus } from '../profile/schema.ts';
import type { VocabularyActions } from './vocabulary-actions.ts';
import type { Translate } from './locales.ts';
import { type SpeakEnglish } from './english-speech.ts';
type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
    synthesizeSpeech?: SpeakEnglish | undefined;
    states?: Record<string, LearningStatus> | undefined;
    learnerGrade?: string | undefined;
    active: boolean;
    actions: VocabularyActions;
    startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>;
    openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void;
    notify(message: string, success: boolean): void;
    t: Translate;
};
/** List, edit and review captured terms; only an actual tutor answer becomes evidence. */
export declare function VocabularyPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t, synthesizeSpeech, states, learnerGrade }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=vocabulary-panel.d.ts.map