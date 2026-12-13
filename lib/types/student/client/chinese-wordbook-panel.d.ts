import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId, TutoringSelection } from '../types.ts';
import type { LearningStatus } from '../profile/schema.ts';
import type { ChineseWordbookActions } from './chinese-wordbook-actions.ts';
import type { Translate } from './locales.ts';
import { type SpeakText } from './english-speech.ts';
type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
    synthesizeSpeech?: SpeakText | undefined;
    states?: Record<string, LearningStatus> | undefined;
    learnerGrade?: string | undefined;
    active: boolean;
    actions: ChineseWordbookActions;
    startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>;
    openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void;
    openExams?(): void;
    notify(message: string, success: boolean): void;
    t: Translate;
};
/** List, extract, edit and review captured Chinese characters, words, polyphones and sentences. */
export declare function ChineseWordbookPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, openExams, notify, t, synthesizeSpeech, states, learnerGrade }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=chinese-wordbook-panel.d.ts.map