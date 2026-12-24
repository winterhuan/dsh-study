/**
 * Assembly of sandboxed frame documents used by teaching cards (`<iframe sandbox="allow-scripts">`
 * with an opaque origin and a strict inline CSP meta tag).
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

function buildCsp(extraScript = '', extraConnect = ''): string {
  return [
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'${extraScript} ${RESOURCE_SOURCES}`,
    `style-src 'unsafe-inline' ${RESOURCE_SOURCES}`,
    `img-src ${RESOURCE_SOURCES}`,
    `font-src ${RESOURCE_SOURCES}`,
    `media-src ${RESOURCE_SOURCES}`,
    'worker-src blob:',
    `connect-src blob: data:${extraConnect}`,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

/** The frame document's Content-Security-Policy. */
export const FRAME_CSP = buildCsp()
const WIDGET_CSP = buildCsp(' https://cdn.tailwindcss.com', ` ${RESOURCE_ORIGINS.join(' ')}`)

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

const KATEX_RENDER_BOOT = `(function () {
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
    } catch (_err) {}
  };
  addEventListener('load', run);
  if (document.readyState === 'complete') run();
})();`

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

function answerBridge(reportToken: string): string {
  const token = scriptString(reportToken)
  return `(function () {
  window.openmaicSubmitAnswer = function (question, answer, targetId) {
    if (question == null || answer == null) return;
    var a = String(answer);
    if (!a.trim()) return;
    var payload = { type: 'dsh-openmaic:answer', token: ${token}, question: String(question), answer: a };
    if (targetId != null && String(targetId).trim()) payload.targetId = String(targetId).trim();
    parent.postMessage(payload, '*');
  };
  function dispatchFormSubmit(event, el) {
    var form = el && (el.form || (el.closest ? el.closest('form') : null));
    if (!form) return;
    event.preventDefault();
    if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }
  document.addEventListener('click', function (event) {
    if (event.defaultPrevented) return;
    var target = event.target && event.target.closest ? event.target.closest('button, input[type="submit"]') : null;
    if (!target || target.disabled) return;
    var type = (target.getAttribute('type') || '').toLowerCase();
    if (target.tagName === 'BUTTON' && type && type !== 'submit') return;
    if (target.tagName === 'INPUT' && type !== 'submit') return;
    dispatchFormSubmit(event, target);
  });
  document.addEventListener('keydown', function (event) {
    if (event.defaultPrevented || event.key !== 'Enter' || event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!event.target || event.target.tagName !== 'INPUT') return;
    dispatchFormSubmit(event, event.target);
  });
})();`
}

function heightReporter(reportToken: string): string {
  const token = scriptString(reportToken)
  return `(function () {
  var post = function () {
    var bodyRect = document.body ? document.body.getBoundingClientRect().height : 0;
    var height = bodyRect > 0 ? Math.ceil(bodyRect) + 8 : document.documentElement.scrollHeight;
    parent.postMessage({ type: ${scriptString(HEIGHT_EVENT_TYPE)}, token: ${token}, height: height }, '*');
  };
  new ResizeObserver(post).observe(document.body || document.documentElement);
  addEventListener('load', post);
  post();
})();`
}

function assembleHtmlDoc(html: string, answerToken: string, tailScript: string, headStyle?: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const cspMeta = doc.createElement('meta')
  cspMeta.httpEquiv = 'Content-Security-Policy'
  cspMeta.content = WIDGET_CSP
  doc.head.prepend(cspMeta)

  if (headStyle) {
    const style = doc.createElement('style')
    style.textContent = headStyle
    doc.head.append(style)
  }

  const headScripts = Array.from(doc.head.children).filter(node => node.tagName === 'SCRIPT')
  const bridge = doc.createElement('script')
  bridge.textContent = answerBridge(answerToken)
  doc.body.prepend(bridge, ...headScripts)

  const tail = doc.createElement('script')
  tail.textContent = tailScript
  doc.body.append(tail)

  return `<!doctype html>${doc.documentElement.outerHTML}`
}

/**
 * Mount a complete widget document for the sandbox. The CSP precedes supplied
 * document content so it applies before any widget script executes.
 * @param html - the complete HTML document produced by @openmaic/generation.
 * @param answerToken - correlation token echoed in answer bridge messages.
 * @param heightToken - optional separate token for height reports (prevents modal/inline crosstalk).
 * @returns the document string for the iframe's `srcDoc`.
 */
export function buildWidgetDoc(html: string, answerToken: string, heightToken = answerToken): string {
  return assembleHtmlDoc(html, answerToken, heightReporter(heightToken))
}

function explainerRuntime(stageToken: string, width: number, height: number): string {
  const token = scriptString(stageToken)
  const seekType = scriptString(EXPLAINER_SEEK_EVENT_TYPE)
  const readyType = scriptString(EXPLAINER_READY_EVENT_TYPE)
  return `(function () {
  var STAGE_W = ${Math.round(width)}, STAGE_H = ${Math.round(height)}, TOKEN = ${token}, lastSeek = null;
  function fitStage() {
    if (!document.body) return;
    var scale = Math.min(Math.max(window.innerWidth || STAGE_W, 1) / STAGE_W, Math.max(window.innerHeight || STAGE_H, 1) / STAGE_H);
    document.body.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
  }
  function applySeek(time, activeSceneId) {
    lastSeek = { time: time, activeSceneId: activeSceneId };
    document.documentElement.style.setProperty('--hf-t', String(time));
    var scenes = document.querySelectorAll('[data-composition-id][data-start][data-duration]');
    var matched = false;
    scenes.forEach(function (el) {
      var id = el.getAttribute('data-composition-id') || '';
      var start = Number(el.getAttribute('data-start')), dur = Number(el.getAttribute('data-duration'));
      var active = activeSceneId
        ? id === activeSceneId
        : (Number.isFinite(start) && Number.isFinite(dur) && time >= start - 0.005 && time <= start + dur + 0.005);
      if (active) matched = true;
      el.setAttribute('data-hf-active', active ? 'true' : 'false');
    });
    if (!matched && scenes.length > 0 && !activeSceneId) {
      var fallback = scenes[0], bestDist = Infinity;
      scenes.forEach(function (el) {
        var start = Number(el.getAttribute('data-start')) || 0, dur = Number(el.getAttribute('data-duration')) || 0;
        var dist = time < start ? start - time : time > start + dur ? time - (start + dur) : 0;
        if (dist < bestDist) { bestDist = dist; fallback = el; }
      });
      if (fallback) fallback.setAttribute('data-hf-active', 'true');
    }
    if (typeof window.__hfSeek === 'function') { try { window.__hfSeek(time, activeSceneId); } catch (_err) {} }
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
    try { window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: time, activeSceneId: activeSceneId } })); } catch (_err) {}
  }
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || typeof data !== 'object' || data.type !== ${seekType} || data.token !== TOKEN) return;
    var t = Number(data.time);
    if (Number.isFinite(t)) applySeek(Math.max(0, t), typeof data.activeSceneId === 'string' ? data.activeSceneId : undefined);
  });
  window.addEventListener('resize', fitStage);
  if (typeof ResizeObserver === 'function') new ResizeObserver(fitStage).observe(document.documentElement);
  function boot() {
    fitStage();
    applySeek(lastSeek ? lastSeek.time : 0, lastSeek ? lastSeek.activeSceneId : undefined);
    parent.postMessage({ type: ${readyType}, token: TOKEN }, '*');
  }
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot, { once: true });
})();`
}

/**
 * Assemble a sandboxed HyperFrames-compatible explainer document for an iframe's `srcDoc`.
 * @param html - Complete HyperFrames composition HTML.
 * @param answerToken - Correlation token echoed in answer bridge messages.
 * @param stageToken - Optional separate token for seek/ready messages.
 * @param width - Design canvas width in pixels.
 * @param height - Design canvas height in pixels.
 * @returns The document string for the iframe's `srcDoc`.
 */
export function buildExplainerDoc(html: string, answerToken: string, stageToken = answerToken, width = 1280, height = 720): string {
  const stageStyle = [
    'html { width: 100%; height: 100%; margin: 0; padding: 0; overflow: hidden; background: #111827; }',
    `body { position: fixed !important; left: 50% !important; top: 50% !important; width: ${Math.round(width)}px !important; height: ${Math.round(height)}px !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; transform-origin: center center !important; }`,
    '[data-composition-id][data-start][data-duration] { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; }',
    '[data-composition-id][data-start][data-duration][data-hf-active="false"] { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; z-index: 0 !important; }',
    '[data-composition-id][data-start][data-duration][data-hf-active="true"] { opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; z-index: 2 !important; }',
  ].join('\n')
  return assembleHtmlDoc(html, answerToken, explainerRuntime(stageToken, width, height), stageStyle)
}

function scriptString(value: string): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')
}

/**
 * Keep one bridged palette value inert inside a style block.
 * @param value - the raw computed-style value.
 * @returns the trimmed value, or empty when it must be dropped.
 */
export function sanitizeCssValue(value: string): string {
  const trimmed = value.trim()
  return /[;{}<>]/u.test(trimmed) ? '' : trimmed
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}
