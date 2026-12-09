import { type SubmitTutoringAnswer } from './tutoring-answer.tsx';
/** Present persisted teaching aids directly beneath the Student reply. */
import type { Context } from '@deepseek-ai/cordis';
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import { NS } from './locales.ts';
type Props = PropsRuntime<'conversation.chat.turnTail'> & PropsLocale<typeof NS> & {
    submit?: (sessionId: PropsRuntime<'conversation.chat.turnTail'>['sessionId'], ...args: Parameters<SubmitTutoringAnswer>) => Promise<void>;
};
/**
 * Find a Turn's official teaching results and render their retained content.
 * @param props - native Session hooks, Turn identity and locale.
 * @returns no contribution for other presets or Turns without teaching aids.
 */
export declare function TeachingAids({ turn, useSessions, sessionId, useChat, t, submit }: Props): import("react/jsx-runtime").JSX.Element | null;
/**
 * Register discovery in the existing completed-reply surface.
 * @param context - native conversation and slot services.
 */
export declare function registerTeachingAids(context: Context): void;
export {};
//# sourceMappingURL=teaching-aids.d.ts.map