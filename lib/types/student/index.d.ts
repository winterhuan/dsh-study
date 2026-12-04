import type { Context } from '@deepseek-ai/cordis';
import type { StudentTransportConfig } from './types.ts';
import type { StudentOpenmaicConfig } from './openmaic/service.ts';
import z from '@deepseek-ai/schemastery';
import { type TextbookConfig } from './textbooks/service.ts';
export * from './remote-service.ts';
export type * from './types.ts';
/** Independent student plugin identity. */
export declare const name = "student";
/** Host services mount independently from the optional browser client. */
export declare const inject: string[];
/** Validated Host refresh interval and serialized response cap. */
export interface StudentHostConfig extends StudentTransportConfig {
    openmaic: StudentOpenmaicConfig;
    textbooks: TextbookConfig;
}
export declare const Config: z<StudentHostConfig>;
/** Register Student reads, textbook management and course access for the Host lifetime. */
export declare function apply(context: Context, config: StudentHostConfig): Promise<void>;
//# sourceMappingURL=index.d.ts.map