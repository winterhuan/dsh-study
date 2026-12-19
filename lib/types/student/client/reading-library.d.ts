import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { ChineseReadingPassage, ChineseReadingSummary, ReadingCommand, ReadingReply, StudentSessionId } from '../types.ts';
import { type SpeakEnglish } from './english-speech.ts';
import { READING_NS, type ReadingTranslate } from './reading-copy.ts';
/** Remote bridge for reading shelf and private passage mutations. */
export interface ReadingActions {
    command(sessionId: StudentSessionId, request: ReadingCommand): Promise<ReadingReply>;
    logWorkbookPassage?(sessionId: StudentSessionId, passage: ChineseReadingPassage, date: string): Promise<void>;
}
interface ReadingLibraryProps {
    sessionId: StudentSessionId;
    active?: boolean;
    learnerGrade?: string | undefined;
    chineseSummary?: ChineseReadingSummary | undefined;
    readingActions: ReadingActions;
    synthesizeSpeech?: SpeakEnglish;
    draftTutoring?: (sessionId: StudentSessionId, prompt: string) => void;
    notify?: (message: string, success: boolean) => void;
    t?: ReadingTranslate;
}
/** Main extracurricular Chinese reading library tab inside the Knowledge Library. */
export declare function ReadingLibrary(props: ReadingLibraryProps & Partial<PropsLocale<typeof READING_NS>>): import("react").JSX.Element;
export {};
//# sourceMappingURL=reading-library.d.ts.map