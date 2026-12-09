# Conversational tutoring specification

English | [中文](tutoring-spec.zh.md)

Scope: teaching-aid answers, English listening and mistake consolidation in the current learning session.

## Summary

Children interact and submit real answers or recordings in the current conversation, and the tutor continues from those attempts. Parents review materials, answers and feedback in native history; official classroom scores remain separate.

## Contents

- [Teaching flow](#teaching-flow)
- [Persistence and failures](#persistence-and-failures)
- [Acceptance](#acceptance)

<a id="teaching-flow"></a>

## Teaching flow

1. A passage starts with one small question and an explicit way to answer. A teaching aid sends its question and answer to an external submission form for the child to check and submit; older aids support typing into that form. The tutor receives the real answer in the same conversation before offering hints or explanations.
2. Listening uses reviewed sentence times bound to the original audio. Children listen, enter what they heard, record themselves, replay for comparison, submit and select the next sentence. Without reviewed times, use the whole recording without guessing boundaries. Recording requires an explicit click; leaving releases the microphone, and permission failure permits audio upload.
3. Mistakes start with an independent retry. The tutor gives the smallest useful hint, explains using current linked textbook pages when necessary, then asks a similar question and waits. Stale pages cannot count as reviewed material; missing links are identified. Answers visible in old photos are not the current attempt.

<a id="persistence-and-failures"></a>

## Persistence and failures

The Host validates the session and teaching-aid or listening-message source, and bounds answer and recording sizes. Stable request identities deduplicate submissions; network failure retains inputs for retry, and success appears only after admission. Frame messages must originate from the current iframe and cannot impersonate another aid. Recordings become native attachments with their sentence and demonstration source identified in text. The tutor evaluates speech only when it can actually read the recording and never invents pronunciation scores.

<a id="acceptance"></a>

## Acceptance

- All three entries provide a first action; teaching-aid answers reach the same conversation, receive targeted follow-up and remain readable after refresh.
- Listening covers sentence selection, playback boundaries, recognition, recording or upload, replay, submission, next sentence, missing timings, microphone failure and cleanup.
- Mistakes cover retry, graduated hints, explanations from valid pages, similar-question attempts and stale links, without revealing the old answer first.
- Automated checks cover source validation, duplicate submission, retry and interaction; real DSH uses a deterministic model to check light, dark and narrow layouts. Real speech-understanding quality is reported separately.
