/** Client Remote contract for the learner's protected math formula and method notebook. */
import type { MathNotebookCommand, MathNotebookReply, StudentSessionId } from '../types.ts';
/** Authorized host mutations and reads for the math formula/method notebook. */
export interface MathNotebookActions {
    command(sessionId: StudentSessionId, request: MathNotebookCommand): Promise<MathNotebookReply>;
}
//# sourceMappingURL=math-notebook-actions.d.ts.map