/** Parent configuration reads expose presence only; values stay in the credential provider. */
import type { Context } from '@deepseek-ai/cordis'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { Remote, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { z } from 'zod'
import type { StudentOpenmaicConfig } from './service.ts'
import { probeVideoEnvironment } from '../video/service.ts'
import type { VideoDoctorReport } from '../video/schema.ts'
import type { AvailableStudyModel } from '../fast-model/config.ts'
import { listPaseoStudyModels } from '../fast-model/paseo.ts'

const fieldSchema = z.enum(['account', 'password', 'accessCode'])
/** Credentials editable on Student's plugin page. */
export type OpenmaicCredentialField = z.infer<typeof fieldSchema>
/** Presence and destination, with no secret preview. */
export type OpenmaicCredentialSettings = Record<OpenmaicCredentialField, { ref: string; configured: boolean; writable: boolean }>
const writeSchema = z.object({ field: fieldSchema, ref: z.string(), value: z.string().min(1).max(16384) }).strict()
declare module '@deepseek-ai/cordis' {
  interface Context { studentOpenmaicSettings: StudentOpenmaicSettings }
}

/** Profile-level settings share the same provider and references as course generation. */
export class StudentOpenmaicSettings extends TypertRemoteService {
  static inject = ['credentials', 'typert']
  private readonly refs: Record<OpenmaicCredentialField, string>
  private readonly ffmpegPath: string
  constructor(ctx: Context, config: StudentOpenmaicConfig & { ffmpegPath?: string }) {
    super(ctx, 'studentOpenmaicSettings')
    this.refs = { account: config.accountRef, password: config.passwordRef, accessCode: config.accessCodeRef }
    this.ffmpegPath = config.ffmpegPath ?? 'ffmpeg'
  }

  /** Read configured state without returning saved values or masked fragments.
   * @param signal - Cancels the configuration read when its page closes.
   * @returns Presence and writability for the active Host references.
   */
  @Remote
  async describe(signal: AbortSignal): Promise<OpenmaicCredentialSettings> {
    signal.throwIfAborted()
    const describe = async (field: OpenmaicCredentialField) => {
      const ref = this.refs[field]
      const info = ref ? await this.ctx.credentials.describe(credentialRef(ref)) : undefined
      return { ref, configured: info?.configured ?? false, writable: info?.writable ?? false }
    }
    try {
      const [account, password, accessCode] = await Promise.all([describe('account'), describe('password'), describe('accessCode')])
      signal.throwIfAborted()
      return { account, password, accessCode }
    } catch {
      signal.throwIfAborted()
      throw new RemoteError('gateway/internal', 'Could not read OpenMAIC credential status.', {})
    }
  }

  /** Store one explicit edit under its original configured reference.
   * @param field - Credential selected on the plugin page.
   * @param ref - Reference observed when editing; changes require reloading.
   * @param value - Literal input, including any password whitespace.
   */
  @Remote
  async set(field: OpenmaicCredentialField, ref: string, value: string): Promise<void> {
    const parsed = writeSchema.safeParse({ field, ref, value })
    if (!parsed.success || !ref || this.refs[field] !== ref) throw new RemoteError('gateway/bad-request', 'Reload OpenMAIC settings before saving.', {})
    try { await this.ctx.credentials.set(credentialRef(ref), value) }
    catch { throw new RemoteError('gateway/internal', 'Could not save the OpenMAIC credential.', {}) }
  }

  /** Probe host browser, FFmpeg, and optional HyperFrames CLI readiness for local MP4 export.
   * @param signal - Cancels the environment check.
   * @returns Structured dependency status report.
   */
  @Remote
  async videoDoctor(signal: AbortSignal): Promise<VideoDoctorReport> {
    return probeVideoEnvironment({ ffmpegPath: this.ffmpegPath, signal })
  }

  /** List configured DSH providers and models so the settings UI offers direct per-category model pickers.
   * @param signal - Cancels model listing when the settings page closes.
   * @returns Flat list of configured provider/model pairs with image-input capability hints.
   */
  @Remote
  async listModels(signal: AbortSignal): Promise<AvailableStudyModel[]> {
    signal.throwIfAborted()
    const llm = this.ctx.get('llm')
    const nativePromise = llm
      ? Promise.all(llm.listProviders().map(async provider => {
          try {
            const models = await llm.listModels(provider.id)
            return models.map(item => ({
              provider: item.provider,
              providerName: provider.name || provider.id,
              model: item.id,
              modelName: item.name || item.id,
              supportsImage: !item.inputModalities || item.inputModalities.includes('image'),
            }))
          } catch {
            return [] as AvailableStudyModel[]
          }
        })).then(groups => groups.flat())
      : Promise.resolve([] as AvailableStudyModel[])
    const [nativeModels, paseoModels] = await Promise.all([nativePromise, listPaseoStudyModels(signal)])
    signal.throwIfAborted()
    return [...nativeModels, ...paseoModels]
  }
}
