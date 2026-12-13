# Primary Math Manipulative Widget Template (`simulation`)

Use this contract when creating hands-on primary math (grades 1–6) interactive widgets with `openmaic_widget` (`widgetType: "simulation"`). Follow the base requirements in `openmaic-widget.md` (`<!doctype html>` single document, embedded `<script type="application/json" id="widget-config">`, `postMessage` listener, mobile-safe touch targets >= 44px, and explicit `window.openmaicSubmitAnswer(question, answer)` submission).

## Five canonical manipulative patterns

Choose the pattern matching the lesson concept; keep one core concept per widget and never pre-reveal the final answer before the learner manipulates and submits:

1. **Number line & fraction strip (`number-line-fraction`)**
   - Use SVG with crisp integer/fractional ticks, draggable or step-button hop arcs (`+1`, `+10`, `-1`, `1/n` split toggles), and live highlight of the active interval.
   - Let the learner adjust denominator/numerator or hop count, then click an explicit submit button calling `window.openmaicSubmitAnswer(question, expression)`.
2. **Place-value board & column carry/borrow (`place-value-column`)**
   - Render aligned columns (千/百/十/个 or tenths/hundredths) with clickable counters or ten-bundle regrouping buttons (`满十进一` / `退一作十`).
   - Show the column arithmetic grid beside the counters so Concrete regrouping updates the Pictorial carry/borrow mark synchronously; let the learner fill each digit and submit the final result.
3. **Bar model for word problems (`bar-model`)**
   - Render proportional horizontal SVG bars for sum/difference/multiple/part-whole problems (`和差倍` / `总分关系`), with toggleable known labels, bracketed `?` target segment, and an interactive scale or segment-count control.
   - Require the learner to map numbers to bar segments or enter the equation before submitting.
4. **Grid area & shape dissection (`grid-area`)**
   - Render a 1×1 unit square grid in SVG where learners toggle unit tiles or slide a triangle/trapezoid cut-and-rearrange handle (`剪拼转化`) to turn a parallelogram/triangle into a rectangle.
   - Display unit-square counts only as learner-toggled scaffolding; submit the learner's area/perimeter expression explicitly.
5. **Clock & angle explorer (`clock-angle`)**
   - Render an SVG clock face (minute/hour hand step buttons `+5分`, `+1分`, `+1时`) or an interactive protractor ray (`0°–180°`) with clear 5°/10° ticks and right-angle square cue.
   - Ask the learner to set the target time/angle or read the elapsed duration / angle type and click submit.

## Required wiring & visual guardrails

- Bridge host theme variables (`--dsh-openmaic-foreground`, `--dsh-openmaic-card`, `--dsh-openmaic-border`, `--dsh-openmaic-primary`, `--dsh-openmaic-muted`) with clean light/dark fallbacks; avoid hard-coded black-on-dark or white-on-light strokes.
- Keep SVG viewBox explicit (`viewBox="0 0 640 280"` or similar) with responsive `width: 100%; height: auto` so narrow sidebars and expanded modals both stay legible without clipping.
- Provide a clear `重置` button (`reset-btn`) and an explicit `提交答案` button (`submit-btn`) that calls `window.openmaicSubmitAnswer(questionText, learnerAnswer)` with the learner's actual string input (never a computed score).
- Support `SET_WIDGET_STATE`, `HIGHLIGHT_ELEMENT`, `ANNOTATE_ELEMENT` and `REVEAL_ELEMENT` via `window.addEventListener('message', ...)`.
- Write inline LaTeX cleanly (`$...$` or `$$...$$`); the tool post-processes KaTeX automatically and falls back safely on invalid TeX.
