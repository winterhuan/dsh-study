import type { Context } from '@deepseek-ai/cordis';
import { type TextbookModel } from './schema.ts';
import { type OrganizationInput, type OrganizationPlan } from './organization.ts';
import type { TextbookStore } from './store.ts';
/** Inspect every active photo and submit one source-backed reading order and selection. */
export declare function organizeTextbook(ctx: Context, store: TextbookStore, route: TextbookModel, input: OrganizationInput, sessionId: string, timeoutMs: number, signal: AbortSignal): Promise<OrganizationPlan>;
//# sourceMappingURL=organizer.d.ts.map