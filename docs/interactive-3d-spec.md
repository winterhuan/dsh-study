---
description: "Deterministic 3D subject manipulatives, dual-channel WebGL slot budget, micro-adventures and play skins, 3D growth diorama and weekly movie integration."
---

# Interactive 3D manipulatives and growth diorama specification

English | [中文](interactive-3d-spec.zh.md)

## Summary

Learners can use five deterministic 3D manipulatives inside conversations to fold cube nets, build voxels from three views, balance physical scales, explore box volume and cone pouring, or explore English treasure-hunt and Chinese poem-imagery diorama boxes; use a 5-minute micro-adventure vehicle builder plus optional phonics syllable rails and Chinese radical wooden workshops in local practice; and arrange collectibles, open subject landmarks, and view family agreement banners in the 3D growth diorama with verified snapshots embedded into the weekly recap movie. The Host owns all grading, anti-spoiler stripping, and unlock checks, while WebGL unavailability or context loss falls back cleanly to accessible 2D controls.

## Table of Contents

- [Scope and educational guardrails](#guardrails)
- [WebGL slot budget and shared base](#webgl-budget)
- [3D manipulative tool and grading](#lab3d)
- [Micro-adventures, play skins and 3D diorama integration](#diorama)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="guardrails"></a>
## Scope and educational guardrails

All 3D manipulatives, micro-adventure vehicles, and dioramas use procedural low-poly toy geometry with no external model or texture downloads, working fully offline. The model emits structured JSON parameters only and never executes generated scene scripts on the client.

Grading and unlocks keep a single source of truth: 3D challenge submissions send only source identity and normalized actions, and the Host reconstructs the complete exercise from the session result and its matching tool call to grade deterministically into `practice_attempts`, feeding the learning profile and rewards album. Unlocked diorama items derive strictly from reward receipts; the client cannot unlock items or forge marks.

There are no speed contests, countdowns, leaderboards, lotteries, or streak penalties. Local practice phonics rails and Chinese radical workshops stay collapsed by default and honestly record `usedHint: true` (`assisted`) once expanded so tile scaffolding never masquerades as blind independent mastery. Formal exam quiet mode hides the 3D diorama stage, micro-adventure, and play skins and stops speech; read-aloud and collectible narration respect the existing audio priority rules without interrupting recordings, reference audio, or dictation; all animations honor `prefers-reduced-motion`.

<a id="webgl-budget"></a>
## WebGL slot budget and shared base

Active WebGL contexts on the page are bounded to at most two through a dual-channel slot manager:

- `companion` channel (at most one): shared exclusively by the 3D learning companion and the growth diorama; opening the diorama yields the companion avatar to 2D illustration and restores 3D when the diorama hides.
- `aid` channel (at most one): shared by all `study_3d_lab` cards in the conversation and the local practice micro-adventure vehicle stage; `study_3d_lab` cards start dormant in flat interactive mode, acquire the slot when enabled, and capture a PNG snapshot before disposing their renderer when evicted.

The shared 3D base loads Three.js inside lazy chunks so the initial client bundle budget stays unchanged. The lightweight orbit controller supports 360-degree horizontal rotation, clamped elevation, 6-pixel tap-vs-drag separation, and preserved vertical page scrolling. Fixed-height 3D containers mount separately from 2D branches; missing WebGL or `webglcontextlost` switches immediately to full 2D controls without losing the learner's current answer.

<a id="lab3d"></a>
## 3D manipulative tool and grading

The OpenMAIC toolset adds `study_3d_lab` with `demo` (guided exploration) and `challenge` (interactive answer submission) modes across five deterministic engines:

- **`cube-net` (folding cube nets)**: validates 5- or 6-face four-connected nets around `baseCellId` without face overlaps, supporting `opposite-face` and `complete-net` (placing the missing sixth face) challenges. Folding stays locked before submission unless a hint unlocks a 45-degree half-fold (recording `usedHint: true`), and a correct submission animates full folding; flat fallback renders an equivalent interactive grid.
- **`voxel-views` (orthographic views and block building)**: supports 2×2×2 through 5×5×5 grids, including `build-from-views` (building any valid structure matching front, left, and top silhouettes with optional count and gravity support rules) and `draw-projection` (observing blocks and painting a requested orthographic view with that orthographic button locked before submission). For `build-from-views`, the Host precomputes `targetViews` and strips reference `voxels` from public metadata to prevent spoilers; flat fallback provides layer-by-layer grid editing.
- **`balance-scale` (3D physical balance scale)**: supports `balance-weights` (placing multiset weights from a validated solvable pool onto the target pan with optional `exactCount`/`maxCount`) and `solve-unknown` (solving simple equations where the Host strips `unknown.value` from public metadata and verifies balance directly by substitution). The beam tilts proportionally to the mass difference and highlights level balance; flat fallback offers a tilting SVG beam, weight buttons, and numeric input.
- **`volume-container` (unit-cube filling and cone-to-cylinder pouring)**: supports `fill-box` (1..5 integer box dimensions up to 60 unit cubes with progressive fill controls plus `box-total-volume` and `box-remaining-blocks` challenges) and `cone-cylinder` (equal-base equal-height 1/3→2/3→3/3 pouring animation plus `cone-pours-to-fill` and `cone-volume` challenges); flat fallback renders layered grids and third-marked gauges.
- **`scene-diorama` (English/Chinese 3D miniature scene boxes)**: provides `room`, `park`, `shop`, and `poem-landscape` bases with 20 procedural props. `demo` mode speaks tapped objects while respecting audio priority; `find-item` challenges play listening cues for 3D treasure hunts, and `light-imagery` challenges light poem/passage imagery in order with undo and reset; public metadata strips `targetPropId` and `targetOrder` while the Host reconstructs the authoritative spec from the session `tool/call`; flat fallback renders an accessible prop grid.

Challenge submissions reuse `student.practice` with `source: { kind: 'lab3d', callId }`, graded deterministically on the Host via the pure TypeScript kernel `src/lab3d-math.ts` with idempotent persistence. Missed attempts can escalate directly to the main conversation through `source.kind = 'aid'` with the exercise, answer summary, and feedback.

<a id="diorama"></a>
## Micro-adventures, play skins and 3D diorama integration

The local deterministic `PracticeRunner` provides two lightweight surfaces in `adventure` mode (both suppressed in formal exam quiet mode):

- **5-minute micro-adventure vehicle stage**: lazy-loaded, following the growth theme to assemble submarine sonar plates (ocean), creek bridge planks (forest), or rocket wing panels (space) via the `aid` WebGL slot with 2D SVG fallback; every submitted attempt adds a piece (mistakes still encourage trying), and completion displays a calm rest prompt with a direct link to the diorama.
- **English and Chinese play skins** (zero Three.js dependency, collapsed by default and recording `usedHint: true` when opened): English spelling offers `PhonicsTrackBuilder` (phonics chunks plus gentle distractors on a clickable train rail with chunk speech); Chinese dictation offers `ChineseRadicalWorkshop` (built-in elementary decomposable character wooden blocks with meaning clues and look-alike distractors).

The rewards album in `LearningRewards` embeds an interactive 3D growth diorama reusing the ocean, forest, and space themes, 12 collectibles, and 4 companion characters: unlocked items appear on preset slots with read-aloud fun facts and 8-slot arrangement persistence (`rewardSettingsSchema` adds an optional backward-compatible `diorama` map validated with optimistic `revision` locking); three clickable mini subject landmarks (math observatory, Chinese bookhouse, English signal tower) and a 5-lamp family agreement banner ring the island; any `remember` receipt lights soft starlight accents.

After rendering or saving an arrangement, the 3D diorama captures a bounded PNG snapshot to local `localStorage` (`diorama-snapshot.ts`); when generating the weekly review movie (`weekly-review-explainer.ts`), an enabled growth album inserts a zero-hallucination `diorama` scene between overview and improvements showing verified mark counts, unlocked collectible names, agreement progress, and the local PNG snapshot (falling back to a themed summary card when unavailable), fully compatible with inline playback and local MP4 export.

<a id="acceptance"></a>
## Acceptance

- Run `pnpm run typecheck`, `pnpm run build`, and `pnpm test` (covering all five 3D engines and anti-spoiler checks, Host deterministic grading, diorama unlock/slot/revision checks, landmarks and agreement banner, micro-adventures and honest play-skin scaffolding, weekly diorama movie scenes, dual-channel slot budgeting, client bundle limits, and client UI suites), plus `pnpm run doc-sync` and `pnpm run hygiene` in the parent repository.
- Verify desktop and narrow-column interaction for all five 3D lab engines, micro-adventure and play skins, diorama arrangement persistence, landmark/banner navigation, diorama snapshot capture and weekly movie integration, multi-card slot eviction snapshots, WebGL context-loss fallback, and exam quiet guardrails in an isolated real DSH profile with Ego browser.

<a id="further-exploration"></a>
## Further Exploration

- [Learning rewards specification](learning-rewards-spec.md) — growth album award rules, verified evidence, and family agreements.
- [Learning companion specification](learning-companion-spec.md) — companion personas, audio priority, and exam quiet rules.
- [Responsive learning specification](responsive-learning-spec.md) — local deterministic practice runner and `practice_attempts` persistence.

<a id="dev-note"></a>
## Dev Note

The kernel and tool live in `src/lab3d-math.ts`, `src/lab3d-meta.ts`, and `src/lab3d.ts`; the shared 3D base and models live in `src/student/client/scene3d/`; client surfaces live in `src/client/Lab3dCard.tsx`, `src/student/client/lab3d/`, `src/student/client/micro-adventure.tsx`, `src/student/client/practice-play-skins.tsx`, `src/student/client/reward-diorama.tsx`, `src/student/client/diorama-snapshot.ts`, and `src/student/client/weekly-review-explainer.ts`. Real browser verification evidence is recorded upon acceptance.
