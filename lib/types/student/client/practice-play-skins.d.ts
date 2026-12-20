import type { Translate } from './locales.ts';
/** Props for the English phonics syllable-track builder. */
export interface PhonicsTrackBuilderProps {
    /** Stable practice item identity used to seed deterministic tile ordering. */
    itemId: string;
    /** Target English word or short phrase to assemble from phonics chunks. */
    term: string;
    /** Called when the learner expands the scaffold, so the runner can mark the attempt as assisted. */
    onUseScaffold(): void;
    /** Receives the currently assembled syllable text after every tile change. */
    onChangeDraft(value: string): void;
    /** Optional lightweight pronunciation hook for a clicked chunk. */
    onSpeakChunk?(text: string): void;
    /** Localized copy lookup. */
    t: Translate;
}
/**
 * Determine whether an English spelling target can be scaffolded with the syllable track.
 * @param term - Candidate target word or phrase.
 * @returns True when the term is a bounded English phonics phrase with at least one letter chunk.
 */
export declare function canUsePhonicsTrack(term: string): boolean;
/**
 * Render a collapsed-by-default phonics syllable track where learners assemble chunks into train carriages.
 * @param props - Target term, deterministic item id, scaffold/draft callbacks and localized copy.
 * @returns Accessible DOM-only play skin with no Three.js dependency.
 */
export declare function PhonicsTrackBuilder({ itemId, term, onUseScaffold, onChangeDraft, onSpeakChunk, t }: PhonicsTrackBuilderProps): import("react").JSX.Element;
/** Props for the Chinese radical wooden-block assembly workshop. */
export interface ChineseRadicalWorkshopProps {
    /** Stable practice item identity used to seed deterministic block ordering. */
    itemId: string;
    /** Target Chinese word or phrase containing at least one decomposable character. */
    term: string;
    /** Called when the learner expands the scaffold, so the runner can mark the attempt as assisted. */
    onUseScaffold(): void;
    /** Receives the currently assembled answer draft after each solved character. */
    onChangeDraft(value: string): void;
    /** Localized copy lookup. */
    t: Translate;
}
/**
 * Determine whether a Chinese dictation target contains at least one supported compound character.
 * @param term - Candidate Chinese word or phrase.
 * @returns True when at least one character exists in the built-in radical decomposition table.
 */
export declare function canUseRadicalWorkshop(term: string): boolean;
/**
 * Render a collapsed-by-default wooden-block workshop that snaps radicals into real characters.
 * @param props - Target term, deterministic item id, scaffold/draft callbacks and localized copy.
 * @returns Accessible DOM-only play skin with no Three.js dependency.
 */
export declare function ChineseRadicalWorkshop({ itemId, term, onUseScaffold, onChangeDraft, t }: ChineseRadicalWorkshopProps): import("react").JSX.Element;
//# sourceMappingURL=practice-play-skins.d.ts.map