/** Lightweight reactive bridge feeding session replies, recording state, dock preferences and live context to the companion. */
import type { TtsReply, TtsRequest } from '../../tts/config.ts';
import type { RewardTheme } from '../../rewards/schema.ts';
import type { CompanionCharacter, CompanionMood } from './avatar-renderer.ts';
import type { CompanionActionKind } from './companion-guide.ts';
/** Where the learning companion docks in the viewport. */
export type CompanionPlacement = 'auto' | 'bottom-right' | 'bottom-left' | 'sidebar';
/** Persisted user preferences shared between the floating overlay and sidebar stage. */
export interface CompanionPrefs {
    character?: CompanionCharacter | undefined;
    collapsed: boolean;
    autoSpeak: boolean;
    rate: number;
    renderMode: '3d' | '2d';
    placement: CompanionPlacement;
    offsetX: number;
    offsetY: number;
}
/** Latest settled assistant reply cached for companion speech playback. */
export interface CompanionReply {
    turn: number;
    text: string;
    at: number;
}
/** Brief encouragement or celebration mood pulse triggered by a learning milestone. */
export interface CompanionSignal {
    at: number;
    mood: Extract<CompanionMood, 'encouraging' | 'celebrating'>;
    sequence: number;
}
/** Per-session reactive companion state stored on the bus. */
export interface CompanionBusState {
    exercise?: {
        owner: object;
        hint?: string;
        ask?: () => void;
    } | undefined;
    reply?: CompanionReply;
    listening: boolean;
    signal?: CompanionSignal;
}
/** Live learning session context published by the active Student workbench for the global floating companion. */
export interface CompanionLiveContext {
    embedded?: boolean | undefined;
    busy?: boolean | undefined;
    resumeTitle?: string | undefined;
    targetKey?: string | undefined;
    sessionId: string;
    visible: boolean;
    working: boolean;
    rewardTheme?: RewardTheme | null | undefined;
    pendingRewards: number;
    showOnboarding: boolean;
    inProgressExamTitle?: string | undefined;
    resumeListeningSentence?: number | undefined;
    resumeRecitationSentence?: number | undefined;
    recommendedTopicTitle?: string | undefined;
    readyCourseTitle?: string | undefined;
    synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    onAction(kind: CompanionActionKind, targetKey?: string): void;
}
/** Stop pending synthesis synchronously before a recorder or another voice takes over. */
export declare function onCompanionInterrupt(stop: () => void): () => void;
/** A release affects only its owner, even when playback overlaps a recording. */
export declare function setStudyAudio(owner: object, active: boolean, recording?: boolean): void;
/** Which higher-priority activity currently owns the audio output. */
export declare function companionAudioState(): 'recording' | 'playback' | 'free';
/** Keep only the most recently activated exercise, never a previous card's answer. */
export declare function setCompanionExercise(sessionId: string, owner: object, exercise?: {
    hint?: string;
    ask?: () => void;
}): void;
/** Read current companion preferences, preserving existing manual placement. */
export declare function readCompanionPrefs(): CompanionPrefs;
/** Update and persist companion preferences, notifying both sidebar and floating overlay surfaces. */
export declare function updateCompanionPrefs(patch: Partial<CompanionPrefs>): CompanionPrefs;
/** Publish the active Student workbench context so the floating overlay stays synchronized. */
export declare function publishCompanionContext(next: CompanionLiveContext): void;
/** Clear published context when a Student session unmounts. */
export declare function clearCompanionContext(sessionId: string): void;
/** Read the currently published Student learning context, if any. */
export declare function readCompanionContext(): CompanionLiveContext | undefined;
/** Suppress the floating companion during formal exam attempts so prompts never distract the learner. */
export declare function setCompanionExamQuiet(quiet: boolean): void;
/** Whether a formal exam attempt is currently suppressing the floating companion. */
export declare function isCompanionExamQuiet(): boolean;
/** Read current companion signals for one session. */
export declare function readCompanionBus(sessionId: string): CompanionBusState;
/** Record the latest settled assistant reply text for a session so the companion can summarize or speak it. */
export declare function reportAssistantReply(sessionId: string, turn: number, text: string, completedAt?: number): void;
/** Update whether the learner is actively recording audio in this session. */
export declare function reportCompanionListening(sessionId: string, listening: boolean): void;
/** Trigger a brief encouragement or celebration pulse after a real submission or reward claim. */
export declare function reportCompanionSignal(sessionId: string, mood: CompanionSignal['mood']): void;
/** Subscribe to companion bus updates across the conversation, workbench and floating overlay slots. */
export declare function subscribeCompanionBus(listener: () => void): () => void;
/** Read the last assistant turn automatically spoken for this session across dock switches. */
export declare function getCompanionLastSpokenTurn(sessionId: string): number;
/** Record the last assistant turn automatically spoken for this session. */
export declare function setCompanionLastSpokenTurn(sessionId: string, turn: number): void;
/** Clear all stored companion signals, context and cached preferences (used by tests). */
export declare function clearCompanionBus(): void;
//# sourceMappingURL=companion-bus.d.ts.map