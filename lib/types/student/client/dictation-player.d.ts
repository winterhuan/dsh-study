import type { ExamQuestion, StudentSessionId } from '../types.ts';
import { type SpeakText } from './english-speech.ts';
import type { ExamTranslate } from './exams-copy.ts';
/**
 * Automatically read Chinese or English dictation prompts in sequence with configurable repeats and pause intervals.
 * Strictly hides target answers so learners can write independently on printed tianzi or four-line sheets.
 */
export declare function DictationPlayer({ questions, sessionId, synthesizeSpeech, learnerGrade, subject, t, }: {
    questions: readonly ExamQuestion[];
    sessionId: StudentSessionId;
    synthesizeSpeech?: SpeakText | undefined;
    learnerGrade?: string | undefined;
    subject?: 'chinese' | 'english';
    t: ExamTranslate;
}): import("react").JSX.Element | null;
//# sourceMappingURL=dictation-player.d.ts.map