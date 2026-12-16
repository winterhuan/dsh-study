/** Pure zero-dependency routing predicate deciding whether a learning selection runs in the zero-wait local PracticeRunner. */
import type { TutoringSelection } from '../tutoring/schema.ts';
/** Whether a selection can be served directly by the zero-wait local PracticeRunner without degrading quality.
 * Open-ended modes (English context sentences, Chinese sentence writing, math flaw/apply) stay conversational.
 * @param selection - Learner material selection.
 * @returns True when zero-LLM local practice preserves full pedagogical quality.
 */
export declare function supportsLocalPractice(selection: TutoringSelection): boolean;
//# sourceMappingURL=eligibility.d.ts.map