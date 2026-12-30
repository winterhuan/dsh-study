/** Cross-panel navigation intents for opening a specific library section, lesson or pending audio transcript. */
import { createIntentChannel } from './client-utils.tsx'

/** Top-level tab identifier in the knowledge library panel. */
export type KnowledgeSection = 'shelf' | 'mistakes' | 'manage' | 'reading' | 'graph' | 'bank'
export interface LearningTarget { sessionId:string; mistakeId?:string; pointId?:string; questionIds?:string[]; practice?:boolean; paperId?:string }
/** One-shot request to open a specific textbook lesson and optionally expand a demonstration recording transcript editor. */
export interface KnowledgeIntent { sessionId: string; bookId: string; lessonId: string; audioId?: string | undefined; workbook?: boolean; sequence: number }
/** One-shot request to switch top-level knowledge library tabs. */
export interface KnowledgeSectionIntent { section: KnowledgeSection; sequence: number; target?:LearningTarget }

const lessonChannel = createIntentChannel<Omit<KnowledgeIntent, 'sequence'>>()
const sectionChannel = createIntentChannel<Omit<KnowledgeSectionIntent, 'sequence'>>()

/** Request opening a specific textbook lesson (and optionally focusing one audio transcript editor). */
export function requestKnowledgeLesson(sessionId: string, bookId: string, lessonId: string, audioId?: string, workbook = false): void {
  lessonChannel.publish({ sessionId, bookId, lessonId, ...(audioId ? { audioId } : {}), ...(workbook ? { workbook } : {}) })
  sectionChannel.publish({ section: 'shelf' })
}
/** Request switching to one of the top-level knowledge library tabs. */
export function requestKnowledgeSection(section: KnowledgeSection,target?:LearningTarget): void { sectionChannel.publish({ section,...(target && {target}) }) }
/** Read the pending lesson navigation intent, if any. */
export function readKnowledgeIntent(): KnowledgeIntent | undefined { return lessonChannel.read() }
/** Clear a consumed lesson navigation intent. */
export function clearKnowledgeIntent(value: KnowledgeIntent): void { lessonChannel.consume(value.sequence) }
/** Read the pending top-level section navigation intent, if any. */
export function readKnowledgeSectionIntent(): KnowledgeSectionIntent | undefined { return sectionChannel.read() }
/** Clear a consumed section navigation intent. */
export function clearKnowledgeSectionIntent(value: KnowledgeSectionIntent): void { sectionChannel.consume(value.sequence) }
/** Subscribe to cross-panel knowledge navigation intents. */
export function subscribeKnowledgeIntent(listener: () => void): () => void { return sectionChannel.subscribe(listener) }
