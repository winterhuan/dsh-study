import { type Mistake, type MistakeLink } from '../mistakes/schema.ts';
import type { LinkSuggestion } from '../mistakes/suggestions.ts';
import type { Translate } from './mistakes-copy.ts';
/** Display bounded, cancellable suggestions beside the current association editor.
 * @param props - Unsaved question, source reader, choice callback and locale.
 * @returns Evidence excerpts and explicit selection controls.
 */
export declare function MistakeSuggestions({ question, revision, suggest, choose, preview, t }: {
    question: Mistake;
    revision: number;
    suggest(question: Mistake, revision: number, signal: AbortSignal): Promise<LinkSuggestion[]>;
    choose(link: MistakeLink): void;
    preview(link: MistakeLink): React.ReactNode;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=mistake-suggestions.d.ts.map