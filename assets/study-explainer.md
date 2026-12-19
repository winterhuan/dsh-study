# study_explainer authoring contract (HyperFrames-compatible micro-lesson)

You build self-contained, deterministic, step-by-step animated teaching explainers
and interactive slideshows using the HyperFrames composition & slideshow contract,
then hand the document to `study_explainer`.

## When to use `study_explainer`

- **Use `study_explainer`** when motion or progressive visual building makes a
  concept click: geometric cut-and-paste derivations, fraction partitioning,
  number-line jumps, carry/borrow regrouping, science cycles, poem/story scene
  walkthroughs, or branching "why does that work?" deep-dives.
- **Keep `study_practice_pack`** for 1–5 sequential practice questions,
  **`openmaic_render`** for quick static concept cards, and **`openmaic_widget`**
  for free-form interactive sandboxes/games.

## Hard HyperFrames contract (checked statically by the tool)

1. **Complete self-contained HTML**: `<!doctype html>` through `</html>`. Zero
   cloud API calls, zero telemetry, zero external media dependencies. Prefer pure
   inline SVG + CSS + vanilla JS so playback works 100% offline (GSAP from
   `cdn.jsdelivr.net` is allowed when helpful, never required).
2. **Fixed 16:9 stage**: Set `data-width="1280" data-height="720"` on the stage
   container (width 1280 px, height 720 px, `position: relative; overflow: hidden`).
   The host player automatically scales the stage to fit both inline cards and
   fullscreen cinema view.
3. **Top-level scenes with explicit timeline windows**:
   Every scene element carries:
   - `data-composition-id="<unique-id>"`
   - `data-start="<seconds>"` (non-negative number)
   - `data-duration="<seconds>"` (positive number)
   - `data-label="<short title>"`
   Main-line scenes must **not overlap** in time (e.g., `0..6`, `6..13`, `13..20`).
   Branch scenes live at non-overlapping times after the main timeline (e.g., `30..36`)
   and are listed **only** in `slideSequences`, never in main `slides`.
4. **Seekable deterministic animation (`window.__hfSeek(t)` or `window.__timelines`)**:
   - **Never** rely on un-seekable `setInterval` or one-shot CSS keyframes for the
     teaching motion — navigation seeks and scrubs backward and forward!
   - Define `window.__hfSeek = function (t) { ... }` (and/or register a paused GSAP
     timeline at `window.__timelines = { root: tl }`). Given any timeline second `t`,
     compute exact element positions, SVG `stroke-dashoffset`, opacities, and
     transforms deterministically from `t`.
   - The host runtime automatically toggles scene visibility (`opacity`,
     `visibility`, `pointer-events`) using `data-composition-id`, `data-start`,
     and `data-duration`, and dispatches `hf-seek` events.
5. **HyperFrames slideshow JSON island**:
   Include one `<script type="application/hyperframes-slideshow+json">` in `<body>`:

```html
<script type="application/hyperframes-slideshow+json">
{
  "slides": [
    {
      "sceneId": "hook",
      "label": "发现问题",
      "fragments": [2.0, 5.0],
      "fragmentNarrations": [
        "先看这块平行四边形花坛，底是 6 米，高是 4 米。",
        "斜边是 5 米。猜一猜，它的面积应该怎么算？"
      ]
    },
    {
      "sceneId": "transform",
      "label": "剪拼转化",
      "fragments": [8.5, 12.0],
      "fragmentNarrations": [
        "沿着高把左边的小直角三角形剪下来。",
        "水平平移到右边拼一拼，看！它变成了什么图形？"
      ],
      "hotspots": [
        {
          "id": "why-height",
          "label": "为什么必须沿高剪？",
          "target": "height-branch",
          "region": { "x": 66, "y": 74, "w": 28, "h": 14 }
        }
      ]
    }
  ],
  "slideSequences": [
    {
      "id": "height-branch",
      "label": "为什么沿高剪",
      "slides": [
        {
          "sceneId": "branch-height",
          "label": "直角才能拼成长方形",
          "narration": "沿高剪出直角，平移到右边才能正好拼出四个直角的长方形。"
        }
      ]
    }
  ]
}
</script>
```

   - `fragments` are **absolute timeline seconds** inside `[data-start, data-start + data-duration]`, sorted ascending.
   - `fragmentNarrations` (or `narration` for a single-step slide) drive synchronized subtitles and Student TTS read-aloud. Keep each narration concise (1–2 short spoken sentences, 15–55 Chinese characters).
   - `hotspots` jump to a `slideSequences[].id` branch; `region` is a percentage box `{ x, y, w, h }` over the 1280×720 stage (omit `region` to render as a pill button at the bottom of the stage).

## Pedagogical & Visual Design Rules (Elementary / Middle School)

- **One diagram grows step by step**: Never dump the entire finished diagram and
  formula on frame 0. Reveal one visual clue per fragment so the learner thinks
  before seeing the conclusion (Socratic anti-spoiler).
- **Large, legible typography**: On a 1280×720 canvas, titles ≥ 42 px, body/labels
  ≥ 26–32 px, annotations ≥ 22 px. High contrast on warm paper (`#faf7f2`) or
  chalkboard (`#16222e`) backgrounds.
- **Concrete before symbolic**: Show the visual object/manipulation first, then
  overlay measurements and formulas.
- **Interactive checkpoint (optional)**: On the final step, you may include a
  button or mini-form that calls `window.openmaicSubmitAnswer(question, answer)`
  so the learner sends their conclusion back to the tutor. Do not fabricate grades
  or mastery percentages.
- **Fact discipline**: Only use verified textbook content, exact numbers from the
  problem, and accurate geometric relationships.

## When done

Call `study_explainer` with `title` and the full document in `html` (or pass
`slidesJson` separately if preferred). If validation reports a contract issue
(e.g. fragment outside scene range or unknown `sceneId`), fix it and call
`study_explainer` again.
