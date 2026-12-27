import { Context, Service, type Volatile } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import s from '@deepseek-ai/schemastery';
import { type TextbookCommand, type TextbookReply } from './schema.ts';
import type { WorkbookPlan } from '../workbooks/intake-schema.ts';
/** LAN configuration is disabled until an explicit local interface (or `auto`) and TLS files are supplied. */
export interface TextbookConfig {
    host: string;
    port: number;
    certFile: string;
    keyFile: string;
    parseTimeoutMs: number;
    pollIntervalMs: number;
    reviewBudgetUsd?: number;
    autoProcess?: boolean;
    jevBaseUrl?: Volatile<string>;
    jevApiKey?: Volatile<string>;
    jevProxyUrl?: Volatile<string>;
}
export declare const textbookConfig: s<Schemastery.ObjectS<NoInfer<{
    host: s<string, string, "defined">;
    port: s<number, number, "defined">;
    certFile: s<string, string, "defined">;
    keyFile: s<string, string, "defined">;
    parseTimeoutMs: s<number, number, "defined">;
    pollIntervalMs: s<number, number, "defined">;
    reviewBudgetUsd: s<number, number, "defined">;
    autoProcess: s<boolean, boolean, "defined">;
    jevProxyUrl: s<string, string, "volatile-defined">;
    jevBaseUrl: s<string, string, "volatile-defined">;
    jevApiKey: s<string, string, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    host: s<string, string, "defined">;
    port: s<number, number, "defined">;
    certFile: s<string, string, "defined">;
    keyFile: s<string, string, "defined">;
    parseTimeoutMs: s<number, number, "defined">;
    pollIntervalMs: s<number, number, "defined">;
    reviewBudgetUsd: s<number, number, "defined">;
    autoProcess: s<boolean, boolean, "defined">;
    jevProxyUrl: s<string, string, "volatile-defined">;
    jevBaseUrl: s<string, string, "volatile-defined">;
    jevApiKey: s<string, string, "volatile-defined">;
}>>, "plain">;
/** One-time pairing information copied from the authenticated Mac UI. */
export interface TextbookPairing {
    version: 1;
    url: string;
    pin: string;
    code: string;
    expiresAt: number;
    workspaceId?: string;
    mistakes?: boolean;
    exams?: boolean;
}
/** Public device information; token hashes and Session identities stay on the Host. */
export interface TextbookDevice {
    id: string;
    name: string;
    createdAt: number;
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentTextbooks: StudentTextbooks;
    }
}
/** Shared Host service; the LAN listener exposes no general DSH API. */
export declare class StudentTextbooks extends Service {
    private readonly config;
    static inject: string[];
    private readonly shutdown;
    private readonly pairings;
    private readonly jobs;
    private readonly processingJobs;
    private readonly workbookControllers;
    private readonly pendingPages;
    private readonly pendingBooks;
    private readonly wakeups;
    private readonly operations;
    private server?;
    private certificate?;
    private boundHost?;
    private transportUnavailableReason?;
    private mdns?;
    private transportLock;
    constructor(ctx: Context, config: TextbookConfig);
    private get reviewApiKey();
    /** Report model calls and a conservative Jev reservation ceiling before paid work. */
    workbookPlan(agent: Agent, pageIds: string[], kind: 'organize' | 'transcribe'): WorkbookPlan;
    /** Cancel the current model call after a durable pause has been recorded. */
    pauseWorkbook(jobId: string): void;
    /** Wake durable jobs after their queue or resume command commits. */
    wakeWorkbooks(agent: Agent): void;
    [Service.init](): Promise<void>;
    private resolveTargetHost;
    private reconcilePhoneTransport;
    private stopPhoneTransport;
    private syncPhoneTransport;
    /** Resolve a previously authorized Session and reject moved workspaces. */
    private agent;
    private owner;
    private store;
    private serialize;
    /** Apply a desktop or device command with the same filesystem ownership and validation. */
    command(agent: Agent, input: TextbookCommand): Promise<TextbookReply>;
    /** Accept the original and optional parsing intent together, then let the Host finish independently. */
    upload(agent: Agent, input: unknown, bytes: Buffer): Promise<{
        format: 1;
        id: string;
        bookId: string;
        position: number;
        printedPage: string;
        sha256: string;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
        width: number;
        height: number;
        original: string;
        revision: number;
        status: "failed" | "received" | "queued" | "parsing" | "review" | "confirmed";
        updatedAt: number;
        excluded?: boolean | undefined;
        duplicateOf?: string | undefined;
        selection?: {
            source: "manual" | "automatic";
            reason: string;
            replacementId?: string | undefined;
        } | undefined;
        content?: {
            path: string;
            assets: {
                path: string;
                left: number;
                top: number;
                width: number;
                height: number;
            }[];
            issues: string[];
            source: "agent" | "manual";
        } | undefined;
        candidate?: {
            path: string;
            assets: {
                path: string;
                left: number;
                top: number;
                width: number;
                height: number;
            }[];
            issues: string[];
            source: "agent" | "manual";
        } | undefined;
        job?: {
            id: string;
            model: {
                provider: string;
                model: string;
            };
            sessionId?: string | undefined;
            startedAt?: number | undefined;
            attempts?: number | undefined;
            retryAt?: number | undefined;
            correction?: {
                attempt: number;
                feedback: string;
            } | undefined;
        } | undefined;
        error?: string | undefined;
    }>;
    /** Read only a file referenced by the selected page, never a caller-supplied path. */
    file(agent: Agent, bookId: string, pageId: string, kind: string, index: number, candidate: boolean, revision: number): Promise<{
        bytes: Buffer<ArrayBufferLike>;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
    }>;
    /** Issue a short-lived pairing grant from an authorized desktop Session. */
    pair(agent: Agent, grants?: {
        mistakes?: boolean;
        exams?: boolean;
    }): TextbookPairing;
    /** List or revoke devices belonging to the authorized workspace. */
    devices(agent: Agent, revoke?: string): Promise<TextbookDevice[]>;
    private wake;
    private wakeBooks;
    private recover;
    private drain;
    private processBooks;
    private processWorkbooks;
    private body;
    private authenticate;
    private http;
}
//# sourceMappingURL=service.d.ts.map