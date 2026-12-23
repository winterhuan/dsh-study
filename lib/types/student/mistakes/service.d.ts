import { Service, type Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type MistakeCommand, type MistakeLink, type MistakeReply } from './schema.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentMistakes: StudentMistakes;
    }
}
export declare class StudentMistakes extends Service {
    static inject: string[];
    private readonly jobs;
    private readonly recoveredWorkspaces;
    private readonly shutdown;
    constructor(ctx: Context);
    private store;
    private reply;
    /** Reviewed catalogue entries are suggestions; only a human save attaches them. */
    private subjectConcepts;
    links(agent: Agent): Promise<MistakeLink[]>;
    command(agent: Agent, input: MistakeCommand): Promise<MistakeReply>;
    private parse;
    upload(agent: Agent, batchId: string, pageId: string, bytes: Buffer): Promise<{
        saved: import("./schema.ts").MistakeRow;
        workspaceId: string;
        rows: import("./schema.ts").MistakeRow[];
        cursor: number;
        more: boolean;
        links?: MistakeLink[];
        linksCursor?: number;
        linksMore?: boolean;
    }>;
    image(agent: Agent, batchId: string, pageId: string): {
        bytes: Buffer<ArrayBufferLike>;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
    };
    /** Asynchronously read an intake photo without blocking the event loop. */
    imageAsync(agent: Agent, batchId: string, pageId: string): Promise<{
        bytes: Buffer<ArrayBufferLike>;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
    }>;
    /** Read a bounded preview through the same workspace and source checks as originals.
     * @param agent - Session authorizing workspace access.
     * @param batchId - Owning intake identity.
     * @param pageId - Retained source identity.
     * @param sha256 - Source digest observed by the reader.
     * @returns An orientation-correct WebP preview.
     */
    preview(agent: Agent, batchId: string, pageId: string, sha256: string): Promise<Buffer<ArrayBufferLike>>;
}
//# sourceMappingURL=service.d.ts.map