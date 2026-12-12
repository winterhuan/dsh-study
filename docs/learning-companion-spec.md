---
description: "Interactive learning companion stage, switchable personas, contextual guidance and tiered TTS with lip-sync."
---

# Learning companion specification

English | [中文](learning-companion-spec.zh.md)

## Summary

This specification defines the interactive learning companion (Study Companion), which defaults to a draggable bottom-right floating overlay and can also dock at the bottom-left or top of the right learning workbench. Built on a pluggable renderer contract, it ships with four switchable personas—a cartoon tutor plus the three adventure characters (otter, fox and astronaut)—rendered by default as Three.js 3D figurines with automatic 2D SVG fallback, reacting to live session, listening, practice and reward states with one-click guidance actions. Speech playback supports local offline synthesis, optional external OpenAI-compatible or MiMo speech APIs with real-time audio RMS lip-sync, and automatic browser SpeechSynthesis fallback.

## Table of Contents

- [Stage and personas](#personas)
- [Contextual guidance and state machine](#guidance)
- [Tiered TTS and lip-sync](#tts-lipsync)
- [Settings and privacy boundaries](#settings-privacy)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="personas"></a>
## Stage and personas

The learning companion defaults to a floating dock in the bottom-right corner (`shell.overlay`) so it stays accessible across conversation, knowledge library and collapsed-sidebar views. A single button cycles placement between Bottom-right, Bottom-left and Workbench (embedded at the top of the right sidebar), and floating mode supports dragging within safe viewport bounds as well as minimizing into a compact pill. Only one avatar instance renders at a time, and formal exam attempts automatically silence and hide the floating overlay. Learner preferences (selected persona, 3D/2D mode, dock placement, drag offset, collapsed state, playback rate and auto-read toggle) persist in local browser storage.

Four switchable companion personas are provided: cartoon tutor, ocean otter, forest fox and space astronaut. The stage defaults to a self-contained Three.js 3D figurine (with soft studio lighting, subtle pointer gaze tracking, natural blinking, live audio-driven mouth movement, and six emotional poses with 3D props) and lets learners toggle between 3D and 2D modes at any time; when WebGL is unavailable or lost, it falls back seamlessly to the layered animated SVG renderer. When no persona has been chosen manually, the initial persona matches the active adventure theme and otherwise defaults to the cartoon tutor. Visual rendering stays behind the `AvatarRenderer` interface so future Rive, Live2D or VRM rigs can plug in without changing the guidance state machine or audio pipeline.

<a id="guidance"></a>
## Contextual guidance and state machine

The companion transitions across six states derived strictly from existing real learning signals without invoking extra model calls or inventing mastery claims:

1. Thinking while the assistant is running or generating teaching aids;
2. Listening while the learner is actively recording read-aloud audio;
3. Speaking with live mouth movement while reading guidance or assistant replies aloud;
4. Encouraging or celebrating briefly after real answer submissions or claimed growth marks;
5. Idle with one contextual prompt and at most one direct action button prioritized by pending growth goals, cold-start textbook onboarding, resumable listening sentences, recommended focused practice, ready courses or browsing the library.

When a conversation turn settles, the workbench receives the assistant's plain text reply. With Auto-read replies enabled, the companion speaks each new reply automatically after cleaning markdown; auto-read defaults to off to stay unobtrusive while manual Read aloud / Stop remains one click away.

<a id="tts-lipsync"></a>
## Tiered TTS and lip-sync

Speech synthesis follows Study's local-first and explicit-external policy across four modes:

- `auto` (default): tries Host local offline synthesis first and falls back seamlessly to browser `speechSynthesis` when unavailable;
- `browser`: uses browser speech synthesis exclusively;
- `local`: uses Host local offline synthesis only (on macOS, system `say` plus `afconvert` or `ffmpeg` produces WAV bytes and deletes temporary files immediately);
- `external`: posts to an explicitly configured HTTPS or localhost external speech endpoint, automatically supporting both standard OpenAI `/audio/speech` binary responses and Xiaomi MiMo `mimo-v2.5-tts` (`/chat/completions` with `assistant` text and base64 `audio.data` WAV), using DSH credentials (`STUDY_TTS_API_KEY` by default) or a write-only settings key.

The Host strips code blocks, HTML and markdown, bounds spoken text to 600 characters, and caches up to 48 recent results in an in-memory LRU cache so replays are immediate. When Host audio bytes arrive, the client drives smooth mouth openness from live `AudioContext` + `AnalyserNode` RMS amplitude; browser fallback drives mouth movement via word boundaries and beats. All animations respect `prefers-reduced-motion`.

<a id="settings-privacy"></a>
## Settings and privacy boundaries

The Study built-in plugin configuration page exposes a Companion voice (TTS) section for synthesis mode, optional voice, and external endpoint, model and write-only API key. Every editable voice field is declared `volatile` so saved changes take effect live without restarting the service. Secrets never echo back into UI or chat. Non-`external` modes never send text to an external speech provider. The `student.synthesizeSpeech` Host Remote enforces main-session authorization and supports request cancellation.

<a id="acceptance"></a>
## Acceptance

Acceptance covers: switching and persisting all four personas; collapsing and expanding with clean audio teardown; state transitions across thinking, listening, speaking, encouraging and celebrating along with direct action callbacks; Host TTS caching, external HTTPS enforcement, non-macOS `auto` browser fallback and browser `speechSynthesis` fallback; and editing and saving voice settings on the Study plugin configuration page. Verification runs `typecheck`, `build`, `vitest`, repository `hygiene` and `doc-sync`, plus visual checks in an isolated real DSH profile.

<a id="further-exploration"></a>
## Further Exploration

- [Learning flow onboarding, mode hierarchy and lightweight listening specification](learning-flow-spec.md) — cold-start onboarding, mode hierarchy and lightweight listening.
- [Learning workbench and personal profile specification](learning-profile-spec.md) — workbench structure and evidence rules.
- [Learning rewards specification](learning-rewards-spec.md) — adventure themes and mark claims.
- [Listening and English learning specification](english-learning-spec.md) — local speech setup and sentence listening.

<a id="dev-note"></a>
## Dev Note

Host synthesis lives under `src/student/tts/`; client presentation and settings live under `src/student/client/companion/` and `src/student/client/tts-settings.tsx`. Delivery status follows source, unit tests and isolated browser verification.
