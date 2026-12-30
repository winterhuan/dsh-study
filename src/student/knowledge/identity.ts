import { randomUUID } from 'node:crypto'
import type { KnowledgeIndex } from './schema.ts'
import { conceptName } from './concepts.ts'

/** Resolve each match in both directions before assigning any IDs. Splits and merges require fresh identities. */
function retain<T extends { id: string }>(items: T[], prior: T[], same: (a:T,b:T) => boolean) {
  const candidates = items.map(item => prior.filter(old => same(item,old)))
  const counts = new Map<string,number>()
  for (const list of candidates) for (const c of list) counts.set(c.id,(counts.get(c.id) ?? 0)+1)
  const ids = new Map<string,string>()
  items.forEach((item,i) => {
    const matches = candidates[i]!, first = matches[0]
    const id = first && matches.length === 1 && counts.get(first.id) === 1 ? first.id : randomUUID()
    ids.set(item.id,id)
    item.id = id
  })
  return ids
}

/** Assign persistent IDs before review and digest calculation, independent of ordering and display titles. */
export function retainTextbookIds(subject: string, lessons: KnowledgeIndex['lessons'], concepts: KnowledgeIndex['concepts'], prior?: KnowledgeIndex) {
  const chapters = retain(lessons,prior?.lessons ?? [],(next,old) => next.supplemental === old.supplemental && next.pageIds.some(id => old.pageIds.includes(id)))
  for (const concept of concepts) for (const source of concept.sources) source.lessonId = chapters.get(source.lessonId)!
  const points = retain(concepts,prior?.concepts ?? [],(next,old) => {
    if (!next.sources.some(s => old.sources.some(o => o.pageId === s.pageId && o.lessonId === s.lessonId))) return false
    return conceptName(subject,next.name) === conceptName(subject,old.name) ||
      next.definition === old.definition && next.example === old.example && next.foundation === old.foundation
  })
  for (const concept of concepts) concept.related = concept.related.map(id => points.get(id)!)
}
