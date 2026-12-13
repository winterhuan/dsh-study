/** Authenticated Chinese wordbook mutations supplied by the Study client registration. */
import type { ChineseWordCommand, ChineseWordReply, StudentSessionId } from '../types.ts';
/** Client bridge invoking the Host Chinese wordbook remote method. */
export interface ChineseWordbookActions {
    command(sessionId: StudentSessionId, request: ChineseWordCommand): Promise<ChineseWordReply>;
}
//# sourceMappingURL=chinese-wordbook-actions.d.ts.map