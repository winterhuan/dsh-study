/** Resolve learner practice submissions against current Host-owned materials. */
import type { Agent } from '@deepseek-ai/dsh-agent'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { PRACTICE_PACK_TOOL_NAME, practicePackMetaFrom } from '../../practice-pack-meta.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { attemptMaterialSchema } from '../profile/schema.ts'
import { resolveFeedbackScope } from '../profile/tool.ts'
import type { StudentRecordStore } from '../records/store.ts'
import type { z } from 'zod'
import { prepareLocalPractice } from './prepare.ts'
import type { PracticeVariantPrefetcher } from './prefetch.ts'
import {
  verifiedPracticeRecordInputSchema,
  type PracticeRecordInput,
  type VerifiedPracticeRecordInput,
} from './schema.ts'

type AttemptMaterial = z.infer<typeof attemptMaterialSchema>
type PracticeSessionEvents = Pick<Agent['session'], 'readEvents'>

function invalidSource(message: string): never {
  throw new RemoteError('gateway/bad-request', message, {})
}

function sameOwner(left: AttemptMaterial['owner'], right: AttemptMaterial['owner']): boolean {
  return left.learnerId === right.learnerId && left.termId === right.termId
}

async function sourceMaterial(session: PracticeSessionEvents, callId: string) {
  const events = await session.readEvents()
  const callIndex = events.findIndex(event => event.type === 'tool/call' && event.data.callId === callId && event.data.name === PRACTICE_PACK_TOOL_NAME)
  if (callIndex < 0) return undefined
  const result = events.slice(callIndex + 1).find(event => event.type === 'tool/result' && event.data.message.toolCallId === callId)
  if (!result || result.type !== 'tool/result' || result.data.message.isError) return undefined
  return practicePackMetaFrom(result.data.meta)
}

function resolvedInput(input: PracticeRecordInput, data: Omit<VerifiedPracticeRecordInput, 'requestId' | 'source' | 'answer' | 'recording' | 'usedHint' | 'selfOutcome'>): VerifiedPracticeRecordInput {
  return verifiedPracticeRecordInputSchema.parse({
    requestId: input.requestId,
    source: input.source,
    answer: input.answer,
    recording: input.recording,
    usedHint: input.usedHint,
    ...(input.selfOutcome ? { selfOutcome: input.selfOutcome } : {}),
    ...data,
  })
}

function allowSelfOutcome(input: PracticeRecordInput, objective: boolean) {
  if (input.selfOutcome && objective) invalidSource('客观题不能使用自查结果代替判题')
}

/** Reconstruct one record from the current material before it reaches persistent evidence. */
export async function resolvePracticeRecord(
  agent: Agent,
  store: StudentRecordStore,
  workspace: string,
  books: KnowledgeBook[],
  variants: PracticeVariantPrefetcher,
  input: PracticeRecordInput,
  signal: AbortSignal,
  packMaterial?: AttemptMaterial,
): Promise<VerifiedPracticeRecordInput> {
  const source = input.source
  if (source.kind === 'pack') {
    const meta = await sourceMaterial(agent.session, source.callId)
    const item = meta?.items.find(candidate => candidate.id === source.itemId)
    const material = attemptMaterialSchema.safeParse(packMaterial).data
    if (!meta || !item || !material || !sameOwner(material.owner, store.courseOwner())) {
      invalidSource('练习题已失效或不属于当前学习档案，请重新打开')
    }
    const objective = item.checkKind !== 'self-check' && Boolean(item.acceptedAnswers?.length)
    allowSelfOutcome(input, objective)
    const ownerKey = JSON.stringify(store.courseOwner())
    const scope = resolveFeedbackScope(store, ownerKey, material.selection, books, item.targetId)
    const targetId = scope.submittedTargetId
      ?? (material.selection.kind === 'mistake' && item.targetId === material.selection.mistakeId ? item.targetId : undefined)
    const conceptId = item.conceptId && scope.concepts.some(concept => concept.id === item.conceptId)
      ? item.conceptId
      : undefined
    return resolvedInput(input, {
      selection: material.selection,
      title: (material.title || meta.title).slice(0, 160),
      question: item.prompt,
      checkKind: item.checkKind,
      ...(targetId ? { targetId } : {}),
      ...(conceptId ? { conceptId } : {}),
      ...(item.acceptedAnswers?.length ? { acceptedAnswers: item.acceptedAnswers } : {}),
      ...(item.answerRules ? { answerRules: item.answerRules } : {}),
    })
  }

  const prepared = await prepareLocalPractice({ agent, signal }, store, source.selection, books)
  if (source.kind === 'prepared-item') {
    const item = prepared.kind === 'items' ? prepared.items?.find(candidate => candidate.id === source.itemId) : undefined
    if (!item) invalidSource('练习题已更新，请重新打开后再提交')
    const objective = item.checkKind !== 'self-check' && Boolean(item.acceptedAnswers?.length)
    allowSelfOutcome(input, objective)
    return resolvedInput(input, {
      selection: prepared.selection,
      title: prepared.title,
      question: item.prompt,
      checkKind: item.checkKind,
      ...(item.targetId ? { targetId: item.targetId } : {}),
      ...(item.conceptId ? { conceptId: item.conceptId } : {}),
      ...(item.acceptedAnswers?.length ? { acceptedAnswers: item.acceptedAnswers } : {}),
      ...(item.answerRules ? { answerRules: item.answerRules } : {}),
    })
  }

  if (source.kind === 'variant') {
    const item = prepared.kind === 'items'
      ? prepared.items?.find(candidate => candidate.mistakeSource?.mistakeId === source.mistakeId && candidate.mistakeSource.revision === source.revision)
      : undefined
    const mistakeSource = item?.mistakeSource
    const variant = mistakeSource && variants.cached(workspace, source.mistakeId, source.revision, source.variantId)
    if (!item || !mistakeSource || !variant) invalidSource('同类变式已过期，请重新生成后再提交')
    if (input.selfOutcome) invalidSource('同类变式尚未核对，不能使用自查结果代替判题')
    return resolvedInput(input, {
      selection: prepared.selection,
      title: `${prepared.title} · 同类变式`.slice(0, 160),
      question: variant.prompt,
      checkKind: variant.checkKind,
      ...(item.targetId ? { targetId: item.targetId } : {}),
      ...(item.conceptId ? { conceptId: item.conceptId } : {}),
      ...(variant.acceptedAnswers?.length ? { acceptedAnswers: variant.acceptedAnswers } : {}),
      ...(variant.answerRules ? { answerRules: variant.answerRules } : {}),
    })
  }

  let reference: string
  let title: string
  if (prepared.kind === 'audio' && prepared.audio) {
    const transcript = prepared.audio.transcript
    const segment = transcript?.state === 'reviewed' ? transcript.segments.find(candidate => candidate.id === source.segmentId) : undefined
    if (!segment || source.transcriptRevision === undefined || transcript?.revision !== source.transcriptRevision) {
      invalidSource('听读分句已更新，请重新打开后再提交')
    }
    reference = segment.text
    title = prepared.title
  } else if (prepared.kind === 'recitation' && prepared.recitation) {
    if (!source.contentSha256 || source.contentSha256 !== prepared.recitation.contentSha256) {
      invalidSource('背诵材料已更新，请重新打开后再提交')
    }
    if (source.segmentId === '__whole__') {
      reference = prepared.recitation.segments.map(segment => segment.text).join('\n')
    } else {
      const segment = prepared.recitation.segments.find(candidate => candidate.id === source.segmentId)
      if (!segment) invalidSource('找不到对应的背诵分句，请重新打开后再提交')
      reference = segment.text
    }
    title = prepared.title
  } else {
    invalidSource('请从当前听读或背诵练习提交作答')
  }
  if (input.selfOutcome) invalidSource('朗读练习不能使用自查结果代替文字核对')
  const checkKind = input.answer && reference.length <= 8000
    ? prepared.subject === 'english' ? 'english-spell' : 'chinese-dictate'
    : 'self-check'
  return resolvedInput(input, {
    selection: prepared.selection,
    title,
    question: `${title} · ${reference}`.slice(0, 2000),
    checkKind,
    ...(checkKind !== 'self-check' ? { acceptedAnswers: [reference] } : {}),
  })
}
