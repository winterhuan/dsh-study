import type { Study3dLabMeta } from '../../../lab3d-meta.ts';
import type { TtsReply, TtsRequest } from '../../tts/config.ts';
import type { Translate } from '../locales.ts';
type Spec = Extract<Study3dLabMeta['spec'], {
    engine: 'scene-diorama';
}>;
interface Props {
    spec: Spec;
    mode: 'demo' | 'challenge';
    active3d: boolean;
    selectedIds: string[];
    locked: boolean;
    correct: boolean;
    onChangeSelection: (ids: string[]) => void;
    synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    onCaptureSnapshot: (capture: (() => string | undefined) | undefined) => void;
    onContextLost: () => void;
    t: Translate;
}
/**
 * Render a procedural scene with public clues and cancellable, priority-aware read-aloud.
 * @param props - Public scene, retained selection, speech callback and shared stage lifecycle.
 * @returns A toy scene and equivalent accessible object buttons; never computes correctness locally.
 */
export declare function SceneDioramaLab(props: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=SceneDioramaLab.d.ts.map