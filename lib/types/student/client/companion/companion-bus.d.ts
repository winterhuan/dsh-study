/** Lightweight reactive bridge feeding session replies, recording state and encouragement pulses to the companion. */
import type { CompanionMood } from './avatar-renderer.ts';
export interface CompanionReply {
    turn: number;
    text: string;
    at: number;
}
export interface CompanionSignal {
    mood: Extract<CompanionMood, 'encouraging' | 'celebrating'>;
    sequence: number;
}
export interface CompanionBusState {
    reply?: CompanionReply;
    listening: boolean;
    signal?: CompanionSignal;
}
/** Read current companion signals for one session. */
export declare function readCompanionBus(sessionId: string): CompanionBusState;
/** Record the latest settled assistant reply text for a session so the companion can summarize or speak it. */
export declare function reportAssistantReply(sessionId: string, turn: number, text: string): void;
/** Update whether the learner is actively recording audio in this session. */
export declare function reportCompanionListening(sessionId: string, listening: boolean): void;
/** Trigger a brief encouragement or celebration pulse after a real submission or reward claim. */
export declare function reportCompanionSignal(sessionId: string, mood: CompanionSignal['mood']): void;
/** Subscribe to companion bus updates across the conversation and workbench slots. */
export declare function subscribeCompanionBus(listener: () => void): () => void;
/** Clear all stored companion signals (used by tests). */
export declare function clearCompanionBus(): void;
//# sourceMappingURL=companion-bus.d.ts.map