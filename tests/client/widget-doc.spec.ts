// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { buildWidgetDoc } from '../../src/client/shell.ts'

it('places the restrictive CSP before widget scripts despite tag-like comments', () => {
  const html = '<!doctype html><html><head><!-- fake <head><body> --><script>window.widgetStarted = true</script></head><body><img src="https://tracker.invalid/pixel"><p>Widget</p></body></html>'
  const output = buildWidgetDoc(html, 'answer-token', 'height-token')
  const doc = new DOMParser().parseFromString(output, 'text/html')
  const csp = doc.head.querySelector('meta[http-equiv="Content-Security-Policy"]')

  expect(csp).toBe(doc.head.firstElementChild)
  expect(csp?.getAttribute('content')).toContain("object-src 'none'")
  expect(csp?.getAttribute('content')).toContain("'wasm-unsafe-eval'")
  expect(doc.head.querySelector('script')).toBeNull()
  expect(doc.body.firstElementChild?.tagName).toBe('SCRIPT')
  expect(doc.body.firstElementChild?.textContent).toContain('answer-token')
  expect(doc.body.querySelectorAll('script')[1]?.textContent).toContain('window.widgetStarted = true')
  expect(doc.body.querySelector('img')?.getAttribute('src')).toBe('https://tracker.invalid/pixel')
  expect(doc.body.lastElementChild?.tagName).toBe('SCRIPT')
  expect(doc.body.lastElementChild?.textContent).toContain('height-token')
})

it('keeps bridge tokens inert in script source', () => {
  const token = '</script><script>parent.pwned = true</script>'
  const output = buildWidgetDoc('<html><body></body></html>', token)

  expect(output).not.toContain(token)
  expect(output).toContain('\\u003c/script>')
})

it('preserves html/body attributes and head styles in full widget documents', () => {
  const html = '<!doctype html><html lang="zh"><head><title>Sim</title><style>body{padding:20px}</style><script>window.headInit = 1</script></head><body class="flex flex-col min-h-screen md:flex-row" data-mode="sim"><main id="app">Ready</main></body></html>'
  const output = buildWidgetDoc(html, 'ans-1', 'height-1')
  const doc = new DOMParser().parseFromString(output, 'text/html')

  expect(doc.documentElement.getAttribute('lang')).toBe('zh')
  expect(doc.body.getAttribute('class')).toBe('flex flex-col min-h-screen md:flex-row')
  expect(doc.body.getAttribute('data-mode')).toBe('sim')
  expect(doc.head.firstElementChild?.getAttribute('http-equiv')).toBe('Content-Security-Policy')
  expect(doc.head.querySelector('style')?.textContent).toBe('body{padding:20px}')
  expect(doc.head.querySelector('script')).toBeNull()
  expect(doc.body.querySelector('#app')?.textContent).toBe('Ready')
  expect(doc.body.querySelectorAll('script')[0]?.textContent).toContain('ans-1')
  expect(doc.body.querySelectorAll('script')[1]?.textContent).toContain('window.headInit = 1')
  expect(doc.body.lastElementChild?.textContent).toContain('height-1')
})
