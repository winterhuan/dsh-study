/** A mounted history card is not the current exercise until the learner interacts with it. */
export declare function useActiveExercise(sessionId: string | undefined, enabled: boolean, hint?: string, ask?: () => void): {
    onPointerDownCapture: (event: {
        currentTarget: HTMLElement;
    }) => void;
    onFocusCapture: (event: {
        currentTarget: HTMLElement;
    }) => void;
};
//# sourceMappingURL=active-exercise.d.ts.map