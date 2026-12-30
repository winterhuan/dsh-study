import type { DatabaseSync } from 'node:sqlite';
import { type GraphCommand, type GraphReply } from './graph-schema.ts';
/** The host derives owner from the authorized session, never from a wire field. */
export declare function graphCommand(db: DatabaseSync, owner: string, request: GraphCommand): GraphReply;
//# sourceMappingURL=graph-remote.d.ts.map