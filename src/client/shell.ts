/**
 * Pure assembly of the sandboxed frame document a teaching card renders in.
 * DOM-free so the node-side specs exercise it directly; the browser card is
 * its only production caller.
 *
 * Security model: the card mounts `<iframe sandbox="allow-scripts">`, an
 * opaque origin with no access to the host page, and this document's own CSP
 * meta tag confines what runs inside: inline script/style plus a fixed CDN
 * allowlist, no fetch/XHR/WebSocket (`connect-src` covers only blob/data), no
 * nested frames, no form posts.
 *
 * @module @openmaic/dsh-openmaic/shell
 */

import { FRAME_CSS } from './frame-css.ts'

/** CDN origins a fragment may load static resources from. */
export const RESOURCE_ORIGINS = [
  'https://cdnjs.cloudflare.com',
  'https://cdn.jsdelivr.net',
  'https://esm.sh',
  'https://fonts.bunny.net',
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
  'https://unpkg.com',
] as const

const RESOURCE_SOURCES = ['blob:', 'data:', ...RESOURCE_ORIGINS].join(' ')

/** The frame document's Content-Security-Policy. */
export const FRAME_CSP = [
  "default-src 'none'",
  `script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' ${RESOURCE_SOURCES}`,
  `style-src 'unsafe-inline' ${RESOURCE_SOURCES}`,
  `img-src ${RESOURCE_SOURCES}`,
  `font-src ${RESOURCE_SOURCES}`,
  `media-src ${RESOURCE_SOURCES}`,
  "worker-src blob:",
  'connect-src blob: data:',
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Wire type of the frame→card height report message. */
export const HEIGHT_EVENT_TYPE = 'dsh-openmaic:height'

/** Inputs to one frame document assembly. */
export interface FrameDocOptions {
  /** The validated fragment body. */
  fragment: string
  /** Document title (escaped here). */
  title: string
  /** Host palette bridged into the frame as `--dsh-openmaic-*` custom properties. */
  themeVars: Record<string, string>
  /** Host `color-scheme` so `light-dark()` in the frame follows the host theme. */
  colorScheme: 'light' | 'dark'
  /** Correlation token echoed in every height report (the tool callId in production). */
  reportToken: string
}

/**
 * Detect whether a teaching-card fragment contains inline or display TeX math
 * outside an explicit KaTeX bundle, so KaTeX auto-render loads only when needed.
 * @param fragment - Inline HTML body for one teaching card.
 * @returns True when `$...$`, `$$...$$`, `\(...\)` or `\[...\]` appears.
 */
export function fragmentHasMath(fragment: string): boolean {
  if (/katex/iu.test(fragment)) return false
  return /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<![\\$])\$(?!\s)(?:[^$\\]|\\.)+?(?<!\s)\$(?!\d)/u.test(fragment)
}

const KATEX_RENDER_HEAD = `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"></script>`

const KATEX_RENDER_BOOT = `
(function () {
  var run = function () {
    if (typeof renderMathInElement !== 'function') return;
    try {
      renderMathInElement(document.body, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\\\(', right: '\\\\)', display: false },
          { left: '\\\\[', right: '\\\\]', display: true }
        ],
        throwOnError: false,
        strict: false
      });
    } catch (_err) { /* keep literal TeX fallback */ }
  };
  addEventListener('load', run);
  if (document.readyState === 'complete') run();
})();
`

/**
 * Assemble the complete srcdoc document for one teaching card frame.
 * @param options - fragment, title, bridged palette, and report token.
 * @returns the HTML document string for the iframe's `srcDoc`.
 */
export function buildFrameDoc(options: FrameDocOptions): string {
  const rootVars = Object.entries(options.themeVars)
    .map(([name, value]) => [name, sanitizeCssValue(value)] as const)
    .filter(([, value]) => value.length > 0)
    .map(([name, value]) => `--dsh-openmaic-${name}: ${value};`)
    .join(' ')
  const lang = typeof document !== 'undefined' && document.documentElement.lang ? escapeHtml(document.documentElement.lang) : 'zh-CN'
  const withMath = fragmentHasMath(options.fragment)
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}">
<title>${escapeHtml(options.title)}</title>
${withMath ? KATEX_RENDER_HEAD + '\n' : ''}<style>${FRAME_CSS}
:root { ${rootVars} color-scheme: ${options.colorScheme}; }
body { padding: 4px 2px; }</style>
</head>
<body>
<script>${answerBridge(options.reportToken)}</script>
${options.fragment}
${withMath ? `<script>${KATEX_RENDER_BOOT}</script>\n` : ''}<script>${heightReporter(options.reportToken)}</script>
</body>
</html>
`
}

/**
 * Frame-side answer bridge injected before fragment scripts: defines
 * `window.openmaicSubmitAnswer` (coercing string/number values) and dispatches
 * synthetic JS `submit` events for `<form>` submit controls inside
 * `sandbox="allow-scripts"` frames where native form submission is blocked.
 */
function answerBridge(reportToken: string): string {
  const token = JSON.stringify(reportToken)
  return `
(function () {
  window.openmaicSubmitAnswer = function (question, answer, targetId) {
    if (question === null || question === undefined || answer === null || answer === undefined) return;
    var q = String(question);
    var a = String(answer);
    if (!a.trim()) return;
    var payload = { type: 'dsh-openmaic:answer', token: ${token}, question: q, answer: a };
    if (targetId !== null && targetId !== undefined && String(targetId).trim()) payload.targetId = String(targetId).trim();
    parent.postMessage(payload, '*');
  };
  document.addEventListener('click', function (event) {
    if (event.defaultPrevented) return;
    var target = event.target && event.target.closest ? event.target.closest('button, input[type="submit"]') : null;
    if (!target || target.disabled) return;
    var form = target.form || (target.closest ? target.closest('form') : null);
    if (!form) return;
    var tag = target.tagName;
    var type = (target.getAttribute('type') || '').toLowerCase();
    if (tag === 'BUTTON' && type && type !== 'submit') return;
    if (tag === 'INPUT' && type !== 'submit') return;
    event.preventDefault();
    if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  document.addEventListener('keydown', function (event) {
    if (event.defaultPrevented || event.key !== 'Enter' || event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    var target = event.target;
    if (!target || target.tagName !== 'INPUT') return;
    var form = target.form || (target.closest ? target.closest('form') : null);
    if (!form) return;
    event.preventDefault();
    if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
})();
`
}

/**
 * The frame-side height reporter: posts the document's scroll height to the
 * parent on load and on every resize, so the card can size the iframe to its
 * content (a sandboxed frame's document is unreachable from the parent).
 * @param reportToken - correlation token echoed in each message.
 * @returns the inline script body.
 */
function heightReporter(reportToken: string): string {
  const token = JSON.stringify(reportToken)
  return `
(function () {
  var post = function () {
    var bodyRect = document.body ? document.body.getBoundingClientRect().height : 0;
    var height = bodyRect > 0 ? Math.ceil(bodyRect) + 8 : document.documentElement.scrollHeight;
    parent.postMessage({
      type: ${JSON.stringify(HEIGHT_EVENT_TYPE)},
      token: ${token},
      height: height,
    }, '*');
  };
  new ResizeObserver(post).observe(document.body || document.documentElement);
  addEventListener('load', post);
  post();
})();
`
}

/**
 * Mount a complete widget document for the sandboxed frame: inject the answer
 * bridge early and the height reporter before `</body>` so the card can capture
 * answers and size the iframe to the widget's full document height.
 * @param html - the complete HTML document produced by @openmaic/generation.
 * @param answerToken - correlation token echoed in answer bridge messages.
 * @param heightToken - optional separate token for height reports (prevents modal/inline crosstalk).
 * @returns the document string for the iframe's `srcDoc`.
 */
const WIDGET_CSP = [
  "default-src 'none'",
  `script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.tailwindcss.com ${RESOURCE_SOURCES}`,
  `style-src 'unsafe-inline' ${RESOURCE_SOURCES}`,
  `img-src ${RESOURCE_SOURCES}`,
  `font-src ${RESOURCE_SOURCES}`,
  `media-src ${RESOURCE_SOURCES}`,
  'worker-src blob:',
  `connect-src blob: data: ${RESOURCE_ORIGINS.join(' ')}`,
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

export function buildWidgetDoc(html: string, answerToken: string, heightToken = answerToken): string {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${WIDGET_CSP}">`
  // Always inject our CSP meta (browsers intersect multiple CSPs, preventing comment or lax-meta bypass).
  const openHead = /<head\b[^>]*>/iu
  const openHtml = /<html\b[^>]*>/iu
  const doctype = /<!doctype\b[^>]*>/iu
  const withCsp = openHead.test(html)
    ? html.replace(openHead, match => `${match}${cspMeta}`)
    : openHtml.test(html)
      ? html.replace(openHtml, match => `${match}<head>${cspMeta}</head>`)
      : doctype.test(html)
        ? html.replace(doctype, match => `${match}<head>${cspMeta}</head>`)
        : `${cspMeta}${html}`
  const bridge = `<script>${answerBridge(answerToken)}</script>`
  const reporter = `<script>${heightReporter(heightToken)}</script>`
  const openBody = /<body\b[^>]*>/iu
  const withBridge = openBody.test(withCsp) ? withCsp.replace(openBody, match => `${match}${bridge}`) : `${bridge}${withCsp}`
  const closeBody = /<\/body\s*>/iu
  if (closeBody.test(withBridge)) return withBridge.replace(closeBody, `${reporter}</body>`)
  return `${withBridge}${reporter}`
}

/**
 * Keep one bridged palette value inert inside a style block: resolved
 * computed-style colors never contain declaration or block delimiters, so any
 * occurrence marks a malformed value, dropped rather than repaired.
 * @param value - the raw computed-style value.
 * @returns the trimmed value, or empty when it must be dropped.
 */
export function sanitizeCssValue(value: string): string {
  const trimmed = value.trim()
  return /[;{}<>]/u.test(trimmed) ? '' : trimmed
}

/**
 * Minimal HTML text escape for the frame `<title>`.
 * @param text - raw text.
 * @returns the escaped text.
 */
function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}
