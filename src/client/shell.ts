/**
 * Assembly of the sandboxed frame documents used by teaching cards.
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
/** Wire type of the card→frame seek message for `study_explainer`. */
export const EXPLAINER_SEEK_EVENT_TYPE = 'dsh-study-explainer:seek'
/** Wire type of the frame→card ready notification for `study_explainer`. */
export const EXPLAINER_READY_EVENT_TYPE = 'dsh-study-explainer:ready'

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
  const token = scriptString(reportToken)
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
  const token = scriptString(reportToken)
  return `
(function () {
  var post = function () {
    var bodyRect = document.body ? document.body.getBoundingClientRect().height : 0;
    var height = bodyRect > 0 ? Math.ceil(bodyRect) + 8 : document.documentElement.scrollHeight;
    parent.postMessage({
      type: ${scriptString(HEIGHT_EVENT_TYPE)},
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
 * Mount a complete widget document for the sandbox. The CSP precedes supplied
 * document content so it applies before any widget script executes.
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
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const cspMeta = doc.createElement('meta')
  cspMeta.httpEquiv = 'Content-Security-Policy'
  cspMeta.content = WIDGET_CSP
  doc.head.prepend(cspMeta)

  const headScripts = Array.from(doc.head.children).filter(node => node.tagName === 'SCRIPT')
  const bridge = doc.createElement('script')
  bridge.textContent = answerBridge(answerToken)
  doc.body.prepend(bridge, ...headScripts)

  const reporter = doc.createElement('script')
  reporter.textContent = heightReporter(heightToken)
  doc.body.append(reporter)

  return `<!doctype html>${doc.documentElement.outerHTML}`
}

function explainerRuntime(stageToken: string, width: number, height: number): string {
  const token = scriptString(stageToken)
  const seekType = scriptString(EXPLAINER_SEEK_EVENT_TYPE)
  const readyType = scriptString(EXPLAINER_READY_EVENT_TYPE)
  return `
(function () {
  var STAGE_W = ${Math.round(width)};
  var STAGE_H = ${Math.round(height)};
  var TOKEN = ${token};
  var lastSeek = null;

  function fitStage() {
    if (!document.body) return;
    var vw = Math.max(window.innerWidth || STAGE_W, 1);
    var vh = Math.max(window.innerHeight || STAGE_H, 1);
    var scale = Math.min(vw / STAGE_W, vh / STAGE_H);
    document.body.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
  }

  function applySeek(time, activeSceneId) {
    lastSeek = { time: time, activeSceneId: activeSceneId };
    document.documentElement.style.setProperty('--hf-t', String(time));
    var scenes = document.querySelectorAll('[data-composition-id][data-start][data-duration]');
    var matched = false;
    scenes.forEach(function (el) {
      var id = el.getAttribute('data-composition-id') || '';
      var start = Number(el.getAttribute('data-start'));
      var dur = Number(el.getAttribute('data-duration'));
      var active = activeSceneId
        ? id === activeSceneId
        : (Number.isFinite(start) && Number.isFinite(dur) && time >= start - 0.005 && time <= start + dur + 0.005);
      if (active) matched = true;
      el.setAttribute('data-hf-active', active ? 'true' : 'false');
    });
    if (!matched && scenes.length > 0 && !activeSceneId) {
      var fallback = scenes[0];
      var bestDist = Infinity;
      scenes.forEach(function (el) {
        var start = Number(el.getAttribute('data-start')) || 0;
        var dur = Number(el.getAttribute('data-duration')) || 0;
        var dist = time < start ? start - time : time > start + dur ? time - (start + dur) : 0;
        if (dist < bestDist) { bestDist = dist; fallback = el; }
      });
      if (fallback) fallback.setAttribute('data-hf-active', 'true');
    }
    if (typeof window.__hfSeek === 'function') {
      try { window.__hfSeek(time, activeSceneId); } catch (_err) {}
    }
    if (window.__timelines && typeof window.__timelines === 'object') {
      Object.keys(window.__timelines).forEach(function (key) {
        var tl = window.__timelines[key];
        if (!tl || typeof tl !== 'object') return;
        try {
          if (typeof tl.pause === 'function') tl.pause();
          if (typeof tl.seek === 'function') tl.seek(time, false);
          else if (typeof tl.time === 'function') tl.time(time);
        } catch (_err) {}
      });
    }
    try {
      window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: time, activeSceneId: activeSceneId } }));
    } catch (_err) {}
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type !== ${seekType} || data.token !== TOKEN) return;
    var t = Number(data.time);
    if (!Number.isFinite(t)) return;
    applySeek(Math.max(0, t), typeof data.activeSceneId === 'string' ? data.activeSceneId : undefined);
  });

  window.addEventListener('resize', fitStage);
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(fitStage).observe(document.documentElement);
  }
  function boot() {
    fitStage();
    if (lastSeek) applySeek(lastSeek.time, lastSeek.activeSceneId);
    else applySeek(0, undefined);
    parent.postMessage({ type: ${readyType}, token: TOKEN }, '*');
  }
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot, { once: true });
})();
`
}

/**
 * Assemble a sandboxed HyperFrames-compatible explainer document for an iframe's `srcDoc`.
 * Applies the strict sandbox CSP, centers and scales the fixed design canvas to the viewport,
 * bridges `window.openmaicSubmitAnswer`, and wires deterministic timeline seeking.
 */
export function buildExplainerDoc(
  html: string,
  answerToken: string,
  stageToken = answerToken,
  width = 1280,
  height = 720,
): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const cspMeta = doc.createElement('meta')
  cspMeta.httpEquiv = 'Content-Security-Policy'
  cspMeta.content = WIDGET_CSP
  doc.head.prepend(cspMeta)

  const stageStyle = doc.createElement('style')
  stageStyle.textContent = [
    'html { width: 100%; height: 100%; margin: 0; padding: 0; overflow: hidden; background: #111827; }',
    `body { position: fixed !important; left: 50% !important; top: 50% !important; width: ${Math.round(width)}px !important; height: ${Math.round(height)}px !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; transform-origin: center center !important; }`,
    '[data-composition-id][data-start][data-duration] { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; }',
    '[data-composition-id][data-start][data-duration][data-hf-active="false"] { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; z-index: 0 !important; }',
    '[data-composition-id][data-start][data-duration][data-hf-active="true"] { opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; z-index: 2 !important; }',
  ].join('\n')
  doc.head.append(stageStyle)

  const headScripts = Array.from(doc.head.children).filter(node => node.tagName === 'SCRIPT')
  const bridge = doc.createElement('script')
  bridge.textContent = answerBridge(answerToken)
  doc.body.prepend(bridge, ...headScripts)

  const runtime = doc.createElement('script')
  runtime.textContent = explainerRuntime(stageToken, width, height)
  doc.body.append(runtime)

  return `<!doctype html>${doc.documentElement.outerHTML}`
}

function scriptString(value: string): string {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029')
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
