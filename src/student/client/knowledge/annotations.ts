/** Separate source-page pronunciation from the main passage in textbook readers. */

/**
 * Keep the annotation section available for an independently collapsed disclosure.
 * @param text - Original page Markdown.
 * @returns Main passage and optional pronunciation section, without changing their text.
 */
export function splitPageAnnotations(text: string): { text: string; annotation: string } {
  const at = text.indexOf('\n## 原页注音\n')
  return { text: at === -1 ? text : text.slice(0, at), annotation: at === -1 ? '' : text.slice(at) }
}
