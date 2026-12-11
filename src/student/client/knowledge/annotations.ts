/** Separate source-page pronunciation from the main passage in textbook readers. */

/**
 * Keep the annotation section available for an independently collapsed disclosure.
 * @param text - Original page Markdown.
 * @param english - Also split English vocabulary and IPA headings.
 * @returns Main passage and optional annotation section, without changing their text.
 */
export function splitPageAnnotations(text: string, english = false): { text: string; annotation: string } {
  const at = english ? text.search(/\n## (?:原页注音|词汇|单词表|Vocabulary|IPA)\n/u) : text.indexOf('\n## 原页注音\n')
  return { text: at === -1 ? text : text.slice(0, at), annotation: at === -1 ? '' : text.slice(at) }
}
