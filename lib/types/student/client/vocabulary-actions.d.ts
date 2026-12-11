/** Authenticated vocabulary mutations supplied by the Study client registration. */
import type { StudentSessionId, VocabularyCommand, VocabularyReply } from '../types.ts';
export interface VocabularyActions {
    command(sessionId: StudentSessionId, request: VocabularyCommand): Promise<VocabularyReply>;
}
//# sourceMappingURL=vocabulary-actions.d.ts.map