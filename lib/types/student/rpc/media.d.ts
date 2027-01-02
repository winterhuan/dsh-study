import type { TtsReply, TtsRequest } from '../tts/config.ts';
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../video/schema.ts';
import { type AudioTranscript, type TranscriptCommand } from '../knowledge/transcript.ts';
import type { StudentSessionId } from '../types.ts';
import { type StudentRpcContext } from './context.ts';
export declare function handleSynthesizeSpeech(rpc: StudentRpcContext, sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal): Promise<TtsReply>;
export declare function handleRenderExplainerMp4(rpc: StudentRpcContext, sessionId: StudentSessionId, request: RenderExplainerMp4Request, signal: AbortSignal): Promise<RenderExplainerMp4Reply>;
export declare function handleLearningTranscript(rpc: StudentRpcContext, sessionId: StudentSessionId, command: TranscriptCommand, signal: AbortSignal): Promise<AudioTranscript | null>;
//# sourceMappingURL=media.d.ts.map