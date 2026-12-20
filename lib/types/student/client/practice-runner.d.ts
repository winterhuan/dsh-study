import type { StudentSessionId } from '../types.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { RewardTheme } from '../rewards/schema.ts';
import type { PersistedPracticeAttempt, PracticePrepared, PracticeRecordInput, PrefetchedVariant } from '../practice/schema.ts';
import type { TtsReply, TtsRequest } from '../tts/config.ts';
import type { Translate } from './locales.ts';
/** Host RPC adapters injected into PracticeRunner. */
export interface PracticeActions {
    prepare(sessionId: StudentSessionId, selection: TutoringSelection, signal: AbortSignal): Promise<PracticePrepared>;
    record(sessionId: StudentSessionId, input: PracticeRecordInput, signal: AbortSignal): Promise<{
        attempt: PersistedPracticeAttempt;
        duplicated: boolean;
    }>;
    prefetchVariant(sessionId: StudentSessionId, mistakeId: string, revision: number, signal: AbortSignal): Promise<{
        variant: PrefetchedVariant | null;
        cached: boolean;
    }>;
    checkReading(sessionId: StudentSessionId, req: {
        selection: TutoringSelection;
        segmentId: string;
        contentSha256?: string;
        transcriptRevision?: number;
        recording: {
            mediaType: 'audio/webm' | 'audio/ogg' | 'audio/mp4' | 'audio/wav' | 'audio/mpeg';
            data: string;
        };
    }, signal: AbortSignal): Promise<{
        reference: string;
        text: string;
    }>;
    loadMistakeImage?(sessionId: StudentSessionId, batchId: string, pageId: string, signal: AbortSignal): Promise<{
        data: string;
        mediaType: string;
    }>;
}
/** Local zero-wait practice view hosted inside the learning workbench. */
export declare function PracticeRunner({ sessionId, workspace, selection, actions, escalateToTutor, synthesizeSpeech, openKnowledgeLesson, onDone, onRecorded, notify, rewardTheme, onOpenRewards, t, }: {
    sessionId: StudentSessionId;
    workspace?: string | undefined;
    selection: TutoringSelection;
    actions: PracticeActions;
    escalateToTutor(selection: TutoringSelection): Promise<void>;
    synthesizeSpeech?: ((sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    openKnowledgeLesson?: ((sessionId: StudentSessionId, bookId: string, lessonId: string) => void) | undefined;
    onDone(): void;
    onRecorded?: (() => void) | undefined;
    notify(message: string, success: boolean): void;
    rewardTheme?: RewardTheme | null | undefined;
    onOpenRewards?: (() => void) | undefined;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=practice-runner.d.ts.map