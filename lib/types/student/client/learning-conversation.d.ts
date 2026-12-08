/** Register learning at existing message and reply extension points. */
import type { Context } from '@deepseek-ai/cordis';
import type { UserTextRule } from '@deepseek-ai/dsh-client-ui-conversation/client';
import type { LearningActions } from './learning-actions.ts';
/** Compact generated activity messages while retaining their original copyable text. */
export declare const learningMessageRule: UserTextRule;
export declare function registerLearningConversation(ctx: Context, api: LearningActions): void;
//# sourceMappingURL=learning-conversation.d.ts.map