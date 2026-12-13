import type { AudioTranscript, TranscriptCommand } from '../knowledge/transcript.ts';
import type { LessonAudio, StudentSessionId } from '../types.ts';
import type { Translate } from './knowledge/copy.ts';
export declare function TranscriptEditor({ recording, sessionId, transcript, onChange, t, src, defaultOpen, focusSequence }: {
    focusSequence?: number | undefined;
    src?: string | undefined;
    recording: LessonAudio;
    sessionId: StudentSessionId;
    transcript(sessionId: StudentSessionId, command: TranscriptCommand, signal?: AbortSignal): Promise<AudioTranscript | null>;
    onChange(value: AudioTranscript | null): void;
    t: Translate;
    defaultOpen?: boolean | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=learning-transcript.d.ts.map