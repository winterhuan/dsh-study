import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store';
import type { StudentSessionId } from '../types.ts';
import type { ChineseDictationPaperRequest, ChineseWordEntry, EnglishDictationPaperRequest, ExamCommand, ExamCommandResult, ExamGenerationRequest, ExamAttemptView, ExamVersionReceipt, RecitationSegment, TextbookPairing, VocabularyEntry, SchoolCommand, SchoolReply } from '../types.ts';
import { EXAM_NS } from './exams-copy.ts';
import type { AudioActions } from './knowledge/audio.tsx';
import type { SpeakEnglish } from './english-speech.ts';
export interface ExamActions {
    synthesizeSpeech?: SpeakEnglish;
    transcript?: AudioActions['transcript'];
    command(sessionId: StudentSessionId, request: ExamCommand): Promise<ExamCommandResult>;
    generate(sessionId: StudentSessionId, request: ExamGenerationRequest): Promise<ExamVersionReceipt>;
    createChineseSheet?(sessionId: StudentSessionId, request: ChineseDictationPaperRequest): Promise<ExamVersionReceipt>;
    listChineseWordbook?(sessionId: StudentSessionId, bookId: string): Promise<ChineseWordEntry[]>;
    listChinesePassages?(sessionId: StudentSessionId, bookId: string, lessonId: string): Promise<RecitationSegment[]>;
    listChineseMistakes?(sessionId: StudentSessionId): Promise<import('../types.ts').Mistake[]>;
    createEnglishSheet?(sessionId: StudentSessionId, request: EnglishDictationPaperRequest): Promise<ExamVersionReceipt>;
    listEnglishWordbook?(sessionId: StudentSessionId, bookId: string): Promise<VocabularyEntry[]>;
    listEnglishMistakes?(sessionId: StudentSessionId): Promise<import('../types.ts').Mistake[]>;
    pair(sessionId: StudentSessionId): Promise<TextbookPairing>;
    image(sessionId: StudentSessionId, attemptId: string, photoId: string): Promise<{
        data: string;
        mediaType: string;
    }>;
    recognize(sessionId: StudentSessionId, attemptId: string, requestId: string, revision: number, allowRetry: boolean): Promise<ExamAttemptView>;
    workbookImage?(sessionId: StudentSessionId, pageId: string, photoId: string): Promise<{
        data: string;
        mediaType: string;
    }>;
    schoolPapers?(sessionId: StudentSessionId, request: SchoolCommand): Promise<SchoolReply>;
}
type ExamNavigation = {
    sequence: number;
    sessionId?: StudentSessionId;
    attemptId?: string;
    versionId?: string;
};
type ExamNavigationFace = {
    hooks: {
        navigation: SnapshotStore<ExamNavigation>;
    };
};
type Props = PropsRuntime<'main'> & PropsLocale<typeof EXAM_NS> & InjectFace<ExamNavigationFace> & {
    examActions: ExamActions;
    initialAttemptId?: string;
    notify?: (message: string, success: boolean) => void;
    onProfile(sessionId: StudentSessionId): Promise<void> | void;
    onMistakes(): void;
    onManageBooks?: () => void;
};
/** Select one workspace Session and keep it stable while exam records refresh. */
export declare function ExamsPage(props: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=exams-view.d.ts.map