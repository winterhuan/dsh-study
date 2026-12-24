/** Resolve learner practice submissions against current Host-owned materials. */
import type { Agent } from '@deepseek-ai/dsh-agent'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { PRACTICE_PACK_TOOL_NAME, practicePackMetaFrom } from '../../practice-pack-meta.ts'
import { evaluateBalanceScaleChallenge, evaluateCubeNetChallenge, evaluateSceneDioramaChallenge, evaluateVolumeContainerChallenge, evaluateVoxelChallenge } from '../../lab3d-math.ts'
import { LAB3D_TOOL_NAME, lab3dSubmissionSchema, publicLab3dSpec, sceneDioramaSpecSchema, study3dLabMetaFrom } from '../../lab3d-meta.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { attemptMaterialSchema } from '../profile/schema.ts'
import { resolveFeedbackScope } from '../profile/tool.ts'
import type { StudentRecordStore } from '../records/store.ts'
import { z } from 'zod'
import { prepareLocalPractice } from './prepare.ts'
import type { PracticeVariantPrefetcher } from './prefetch.ts'
import { verifiedPracticeRecordInputSchema, type PracticeRecordInput, type VerifiedPracticeRecordInput } from './schema.ts'

type AttemptMaterial = z.infer<typeof attemptMaterialSchema>
type PracticeSessionEvents = Pick<Agent['session'], 'readEvents'>

function invalidSource(message: string): never { throw new RemoteError('gateway/bad-request', message, {}) }

function requireOwnedMaterial(raw: unknown, store: StudentRecordStore, message: string): AttemptMaterial {
  const material = attemptMaterialSchema.safeParse(raw).data
  const owner = store.courseOwner()
  if (!material || material.owner.learnerId !== owner.learnerId || material.owner.termId !== owner.termId) invalidSource(message)
  return material
}

async function findToolInvocation(session: PracticeSessionEvents, callId: string, toolName: string) {
  const events = await session.readEvents()
  const callIndex = events.findIndex(event => event.type === 'tool/call' && event.data.callId === callId && event.data.name === toolName)
  if (callIndex < 0) return undefined
  const call = events[callIndex]
  const result = events.slice(callIndex + 1).find(event => event.type === 'tool/result' && event.data.message.toolCallId === callId)
  if (call?.type !== 'tool/call' || result?.type !== 'tool/result' || result.data.message.isError) return undefined
  return { call, result }
}

function resolvedInput(input: PracticeRecordInput, data: Omit<VerifiedPracticeRecordInput, 'requestId' | 'source' | 'answer' | 'recording' | 'usedHint' | 'selfOutcome'>): VerifiedPracticeRecordInput {
  return verifiedPracticeRecordInputSchema.parse({
    requestId: input.requestId, source: input.source, answer: input.answer, recording: input.recording, usedHint: input.usedHint,
    ...(input.selfOutcome ? { selfOutcome: input.selfOutcome } : {}), ...data,
  })
}

const allowSelfOutcome = (input: PracticeRecordInput, objective: boolean) => { if (input.selfOutcome && objective) invalidSource('客观题不能使用自查结果代替判题') }

/** Reconstruct one record from the current material before it reaches persistent evidence. */
export async function resolvePracticeRecord(
  agent: Agent, store: StudentRecordStore, workspace: string, books: KnowledgeBook[],
  variants: PracticeVariantPrefetcher, input: PracticeRecordInput, signal: AbortSignal, packMaterial?: AttemptMaterial,
): Promise<VerifiedPracticeRecordInput> {
  const { source } = input
  if (source.kind === 'pack') {
    const invocation = await findToolInvocation(agent.session, source.callId, PRACTICE_PACK_TOOL_NAME)
    const meta = invocation ? practicePackMetaFrom(invocation.result.data.meta) : undefined
    const item = meta?.items.find(candidate => candidate.id === source.itemId)
    const material = requireOwnedMaterial(packMaterial, store, '练习题已失效或不属于当前学习档案，请重新打开')
    if (!meta || !item) invalidSource('练习题已失效或不属于当前学习档案，请重新打开')
    allowSelfOutcome(input, item.checkKind !== 'self-check' && Boolean(item.acceptedAnswers?.length))
    const scope = resolveFeedbackScope(store, JSON.stringify(store.courseOwner()), material.selection, books, item.targetId)
    const targetId = scope.submittedTargetId ?? (material.selection.kind === 'mistake' && item.targetId === material.selection.mistakeId ? item.targetId : undefined)
    const conceptId = item.conceptId && scope.concepts.some(c => c.id === item.conceptId) ? item.conceptId : undefined
    return resolvedInput(input, {
      selection: material.selection, title: (material.title || meta.title).slice(0, 160), question: item.prompt, checkKind: item.checkKind,
      ...(targetId ? { targetId } : {}), ...(conceptId ? { conceptId } : {}),
      ...(item.acceptedAnswers?.length ? { acceptedAnswers: item.acceptedAnswers } : {}), ...(item.answerRules ? { answerRules: item.answerRules } : {}),
    })
  }

  if (source.kind === 'lab3d') {
    const invocation = await findToolInvocation(agent.session, source.callId, LAB3D_TOOL_NAME)
    const meta = invocation ? study3dLabMetaFrom(invocation.result.data.meta) : undefined
    const material = requireOwnedMaterial(packMaterial, store, '3D 挑战已失效或不属于当前学习档案，请重新打开')
    if (!meta || meta.mode !== 'challenge' || !meta.spec.challenge) invalidSource('3D 挑战已失效或不属于当前学习档案，请重新打开')
    if (input.selfOutcome) invalidSource('3D 挑战由空间结构确定性判题，不能使用自查结果')
    let rawSubmission: unknown
    try { rawSubmission = JSON.parse(input.answer) } catch { invalidSource('请提交有效的 3D 挑战答案') }
    const submission = lab3dSubmissionSchema.safeParse(rawSubmission)
    if (!submission.success) invalidSource('3D 挑战答案格式无效')
    const challenge = meta.spec.challenge
    let evaluation: { outcome: 'correct' | 'incorrect'; feedback: string; summaryAnswer: string }
    try {
      if (meta.spec.engine === 'cube-net' && (challenge.kind === 'opposite-face' || challenge.kind === 'complete-net') && (submission.data.kind === 'opposite-face' || submission.data.kind === 'complete-net')) {
        evaluation = evaluateCubeNetChallenge({ ...meta.spec, challenge }, submission.data)
      } else if (meta.spec.engine === 'voxel-views' && (challenge.kind === 'build-from-views' || challenge.kind === 'draw-projection') && (submission.data.kind === 'build-from-views' || submission.data.kind === 'draw-projection')) {
        evaluation = evaluateVoxelChallenge({ ...meta.spec, challenge }, submission.data)
      } else if (meta.spec.engine === 'balance-scale' && (submission.data.kind === 'balance-weights' || submission.data.kind === 'solve-unknown')) {
        evaluation = evaluateBalanceScaleChallenge(meta.spec, submission.data)
      } else if (meta.spec.engine === 'scene-diorama' && (submission.data.kind === 'scene-pick' || submission.data.kind === 'scene-sequence')) {
        const args = z.object({ mode: z.literal('challenge'), specJson: z.string() }).parse(JSON.parse(invocation!.call.data.arguments))
        const authored = sceneDioramaSpecSchema.parse(JSON.parse(args.specJson))
        if (JSON.stringify(publicLab3dSpec(authored, 'challenge')) !== JSON.stringify(meta.spec)) invalidSource('情境盒与原始调用不一致')
        evaluation = evaluateSceneDioramaChallenge(authored, submission.data)
      } else if (meta.spec.engine === 'volume-container' && submission.data.kind === 'volume-answer') {
        evaluation = evaluateVolumeContainerChallenge(meta.spec, submission.data)
      } else invalidSource('提交类型与 3D 挑战不匹配')
    } catch { invalidSource('3D 挑战规格无效，请重新打开') }
    const scope = resolveFeedbackScope(store, JSON.stringify(store.courseOwner()), material.selection, books)
    const targetId = meta.spec.targetId && scope.targets.some(t => t.id === meta.spec.targetId) ? meta.spec.targetId : scope.submittedTargetId ?? undefined
    const conceptId = meta.spec.conceptId && scope.concepts.some(c => c.id === meta.spec.conceptId) ? meta.spec.conceptId : undefined
    return resolvedInput(input, {
      selection: material.selection, title: (material.title || meta.title).slice(0, 160), question: `3D 空间挑战：${meta.title}`,
      checkKind: 'lab3d', resolvedEvaluation: evaluation, ...(targetId ? { targetId } : {}), ...(conceptId ? { conceptId } : {}),
    })
  }

  const prepared = await prepareLocalPractice({ agent, signal }, store, source.selection, books)
  if (source.kind === 'prepared-item') {
    const item = prepared.kind === 'items' ? prepared.items?.find(c => c.id === source.itemId) : undefined
    if (!item) invalidSource('练习题已更新，请重新打开后再提交')
    allowSelfOutcome(input, item.checkKind !== 'self-check' && Boolean(item.acceptedAnswers?.length))
    return resolvedInput(input, {
      selection: prepared.selection, title: prepared.title, question: item.prompt, checkKind: item.checkKind,
      ...(item.targetId ? { targetId: item.targetId } : {}), ...(item.conceptId ? { conceptId: item.conceptId } : {}),
      ...(item.acceptedAnswers?.length ? { acceptedAnswers: item.acceptedAnswers } : {}), ...(item.answerRules ? { answerRules: item.answerRules } : {}),
    })
  }

  if (source.kind === 'variant') {
    const item = prepared.kind === 'items' ? prepared.items?.find(c => c.mistakeSource?.mistakeId === source.mistakeId && c.mistakeSource.revision === source.revision) : undefined
    const variant = item?.mistakeSource && variants.cached(workspace, source.mistakeId, source.revision, source.variantId)
    if (!item || !variant) invalidSource('同类变式已过期，请重新生成后再提交')
    if (input.selfOutcome) invalidSource('同类变式尚未核对，不能使用自查结果代替判题')
    return resolvedInput(input, {
      selection: prepared.selection, title: `${prepared.title} · 同类变式`.slice(0, 160), question: variant.prompt, checkKind: variant.checkKind,
      ...(item.targetId ? { targetId: item.targetId } : {}), ...(item.conceptId ? { conceptId: item.conceptId } : {}),
      ...(variant.acceptedAnswers?.length ? { acceptedAnswers: variant.acceptedAnswers } : {}), ...(variant.answerRules ? { answerRules: variant.answerRules } : {}),
    })
  }

  let reference: string
  if (prepared.kind === 'audio' && prepared.audio) {
    const transcript = prepared.audio.transcript
    const segment = transcript?.state === 'reviewed' ? transcript.segments.find(c => c.id === source.segmentId) : undefined
    if (!segment || source.transcriptRevision === undefined || transcript?.revision !== source.transcriptRevision) invalidSource('听读分句已更新，请重新打开后再提交')
    reference = segment.text
  } else if (prepared.kind === 'recitation' && prepared.recitation) {
    if (!source.contentSha256 || source.contentSha256 !== prepared.recitation.contentSha256) invalidSource('背诵材料已更新，请重新打开后再提交')
    if (source.segmentId === '__whole__') reference = prepared.recitation.segments.map(s => s.text).join('\n')
    else {
      const segment = prepared.recitation.segments.find(c => c.id === source.segmentId)
      if (!segment) invalidSource('找不到对应的背诵分句，请重新打开后再提交')
      reference = segment.text
    }
  } else invalidSource('请从当前听读或背诵练习提交作答')
  if (input.selfOutcome) invalidSource('朗读练习不能使用自查结果代替文字核对')
  const checkKind = input.answer && reference.length <= 8000 ? (prepared.subject === 'english' ? 'english-spell' : 'chinese-dictate') : 'self-check'
  return resolvedInput(input, {
    selection: prepared.selection, title: prepared.title, question: `${prepared.title} · ${reference}`.slice(0, 2000),
    checkKind, ...(checkKind !== 'self-check' ? { acceptedAnswers: [reference] } : {}),
  })
}
