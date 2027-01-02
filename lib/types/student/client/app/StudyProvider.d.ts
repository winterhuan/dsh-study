/** Shared React context and toast overlay for the Study client application shell. */
import { type ReactNode } from 'react';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudyNavigator } from '../platform/navigation/navigator.ts';
import type { StudyToastController } from '../platform/toast/store.ts';
import type { StudyActions } from './actions.ts';
export interface StudyAppContextValue {
    readonly navigator: StudyNavigator;
    readonly toast: StudyToastController;
    readonly actions: StudyActions;
}
export interface StudyAppProviderProps {
    readonly value: StudyAppContextValue;
    readonly children?: ReactNode;
}
/** Provide shared Study navigation, toast, and RPC actions to descendant feature surfaces. */
export declare function StudyAppProvider({ value, children }: StudyAppProviderProps): import("react").JSX.Element;
/** Read the Study application context, returning null when mounted in isolated unit tests. */
export declare function useOptionalStudyApp(): StudyAppContextValue | null;
/** Read the Study application context, throwing when called outside `StudyAppProvider`. */
export declare function useStudyApp(): StudyAppContextValue;
export type StudyToastOverlayFace = {
    hooks: {
        notice: StudyToastController['store'];
    };
    dismiss: () => void;
};
/** Global toast overlay mounted in DSH `shell.overlay` and driven by `StudyToastController`. */
export declare function StudyToastOverlay({ useNotice, dismiss }: PropsRuntime<'shell.overlay'> & InjectFace<StudyToastOverlayFace>): import("react").JSX.Element | null;
//# sourceMappingURL=StudyProvider.d.ts.map