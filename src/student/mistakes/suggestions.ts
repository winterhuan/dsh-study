/** Candidate ranking and verbatim evidence validation for human-confirmed textbook links. */
import { z } from 'zod'
import { knowledgeLinks } from '../knowledge/links.ts'
import { skillHint } from '../knowledge/skills.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { mistakeLinkKey, mistakeLinkSchema, type MistakeLink } from './schema.ts'

/** A suggestion never becomes a formal link until the user saves the question. */
export const linkSuggestionSchema = z.object({ link: mistakeLinkSchema, quote: z.string().min(1).max(1200), reason: z.string().min(1).max(600) })
/** A source link with verbatim evidence and a model-provided explanation. */
export type LinkSuggestion = z.infer<typeof linkSuggestionSchema>
/** Select a small subject-matched source set using lexical evidence before model ranking.
 * @param books - Validated catalog with confirmed page digests.
 * @param subject - Intake subject.
 * @param stem - Human-reviewed question text.
 * @returns At most twelve lesson or concept links ranked by lexical overlap.
 */
export function linkCandidates(books: KnowledgeBook[], subject: string, stem: string, reference = '', anchors: MistakeLink[] = [], conceptsOnly = false): MistakeLink[] {
  const hint = skillHint(subject, stem, reference)
  const query = `${stem.slice(-240)} ${reference.slice(0, 240)}`.toLowerCase()
  const tokens = new Set(query.match(/[a-z]{2,}/gu) ?? [])
  for (const run of query.match(/[\p{Script=Han}]+/gu) ?? []) for (let i = 0; i + 1 < run.length; i++) tokens.add(run.slice(i, i + 2))
  if (!hint && /[+＋]/u.test(stem)) for (const token of ['加法', 'addition', 'add']) tokens.add(token)
  if (/[-−－]/u.test(stem)) for (const token of ['减法', '退位', 'subtraction']) tokens.add(token)
  if (/[×*]/u.test(stem)) for (const token of ['乘法', 'multiplication']) tokens.add(token)
  const available = books.filter(book => book.book.subject === subject && book.book.enabled !== false && book.indexState === 'current')
  const links = knowledgeLinks(available), anchorKeys = new Set(anchors.map(mistakeLinkKey))
  const currentAnchors = anchors.length ? links.filter(link => anchorKeys.has(mistakeLinkKey(link))) : []
  const seen = new Set<string>()
  return links.filter(link => conceptsOnly ? link.conceptId : link.lessonId).map(link => {
    const concept = available.find(book => book.book.id === link.bookId)?.index?.concepts.find(item => item.id === link.conceptId)
    const text = [link.label, concept?.definition, concept?.example].join(' ').toLocaleLowerCase()
    const anchor = currentAnchors.filter(a => a.bookId === link.bookId)
    const near = anchor.some(a => a.pageId === link.pageId) ? 8 : anchor.some(a => a.lessonId === link.lessonId) ? 5 : 0
    const overlap = [...tokens].filter(token => text.includes(token)).reduce((score, token) => score + token.length, 0)
    const skill = hint && concept ? hint.matches.test(concept.name) ? 100 : near && hint.fallback?.test(concept.name) ? 50 : 0 : 0
    const supported = !hint || !conceptsOnly || skill || (near && overlap)
    return { link, score: supported ? skill + near + Math.min(overlap, 40) : 0 }
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).filter(({ link }) => {
    const key = JSON.stringify([link.bookId, link.conceptId ? 'concept' : 'lesson', link.conceptId ?? link.lessonId])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).slice(0, 12).map(item => item.link)
}
/** Validate model choices against the exact supplied source text.
 * @param value - Untrusted model output.
 * @param candidates - Numbered source excerpts provided in the model request.
 * @returns At most three distinct suggestions with verbatim evidence.
 */
export function parseSuggestions(value: unknown, candidates: { link: MistakeLink; text: string }[]): LinkSuggestion[] {
  const rows = z.object({ suggestions: z.array(z.object({ candidate: z.number().int().nonnegative(), quote: z.string().trim().min(1).max(1200), reason: z.string().trim().min(1).max(600) }).strict()).max(3) }).strict().parse(value).suggestions
  if (new Set(rows.map(row => row.candidate)).size !== rows.length) throw new Error('模型返回了重复的教材关联')
  return rows.map(row => { const source = candidates[row.candidate]; if (!source || !source.text.includes(row.quote)) throw new Error('关联建议缺少可核对的正文依据，请重试'); return { link: source.link, quote: row.quote, reason: row.reason } })
}
