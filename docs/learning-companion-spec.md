---
description: "Interactive learning companion stage, switchable personas, contextual guidance and tiered TTS with lip-sync."
---

# Learning companion specification

English | [中文](learning-companion-spec.zh.md)

## Summary

The learning companion offers one prompt and at most one learning action in the workbench or beside the conversation. It uses real resume positions, submission receipts and the current question. It does not create a second chat, generate plans, predict scores or contact a model in the background.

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

Automatic docking embeds the companion on the visible workbench home and shows a compact portrait when the workbench closes. Bottom left, bottom right and workbench are explicit alternatives. Preserve existing character, placement, drag offset, collapse, rate and auto-read preferences in the browser. Messages and rewards never undo manual collapse. After zoom, drag, content or keyboard changes, avoid the composer, send, audio and submission controls. Fall back to a compact entry when space is scarce and allow explicit expansion on small screens. Formal exams suppress all companion surfaces and speech.

Target 320 × 144 CSS pixels when expanded, allowing longer copy to wrap. The compact portrait is about 48 pixels. The unframed bust sits beside the main action, read or stop, more and collapse controls. More offers teacher, otter, fox, astronaut or adventure theme following, 3D or illustrated rendering, placement, rate and auto-read. Mount one stage, falling back to illustration on WebGL loss or unavailability. Characters change greetings and gestures, not learning rules. Reduced motion retains text and static poses.

<a id="guidance"></a>
## Contextual guidance and state machine

Recording, original audio and dictation take priority over companion speech. Acknowledge receipt only on successful submission and celebrate briefly on an actual claim. The active exercise precedes pending tasks. Idle order is onboarding, unfinished test, listening or recitation, targeted practice, ready class, pending marks and material selection. Resume the original test attempt. Keep other workbench choices without repeating the same action.

Prefer a current-session position over one from the same workspace, then the most recently updated listening or recitation position. Use known titles and sentence positions only. Position is not a completion count. Recheck source and revision on activation; offer reselection on change instead of opening a different lesson. Restore segments and recitation masks without reading hidden text as guidance.

Only an explicit request in the current ordinary answer form reveals a first step for that question. For example, guide regrouping subtraction toward a round number without giving the result. If no hint is available, append a request to the current composer for the learner to send. Clear stale hints when questions change. Tests keep their own hint controls and records with no companion bypass.

Read guidance speaks the current prompt. Listen to tutor reply separately plays the settled reply. Auto-read defaults off and reads newly completed replies once after activation. Cancellation also works during synthesis. Collapse, session change, exam entry, recording, original audio and dictation stop playback; late responses cannot play or interrupt other players.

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

- Use an isolated real DSH profile at desktop, 390 and 320 pixel widths. Check at most four common controls, a clickable collapsed avatar and unobstructed input and submit controls. Switch all four characters, reload, switch illustration mode and simulate WebGL loss to verify persistence and fallback.
- Save listening and recitation positions together. Check current session priority and recency in the same workspace. Change the text or recording segments and expect a prompt to select again. Resume the original quiz attempt.
- Activate an ordinary exercise. Reveal the first step only on request and clear it on question change or close. For unsupported questions, check the draft and verify zero sends.
- Recording, original audio and dictation interrupt pending narration. Switching sessions, collapsing or entering and leaving a formal exam never replays old replies. Verify receipts and celebrations require successful submissions and claims respectively.
- Run `typecheck`, `build`, `vitest`, `hygiene` and `doc-sync`. Check Host caching, external endpoint validation, automatic fallback and saving voice settings.

<a id="further-exploration"></a>
## Further Exploration

- [Learning flow onboarding, mode hierarchy and lightweight listening specification](learning-flow-spec.md) — cold-start onboarding, mode hierarchy and lightweight listening.
- [Learning workbench and personal profile specification](learning-profile-spec.md) — workbench structure and evidence rules.
- [Learning rewards specification](learning-rewards-spec.md) — adventure themes and mark claims.
- [Listening and English learning specification](english-learning-spec.md) — local speech setup and sentence listening.

<a id="dev-note"></a>
## Dev Note

Host synthesis lives under `src/student/tts/`; client presentation and settings live under `src/student/client/companion/` and `src/student/client/tts-settings.tsx`. Delivery status follows source, unit tests and isolated browser verification.
