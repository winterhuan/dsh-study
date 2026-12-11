---
description: "Specification for sidebar adventure rewards, actual-answer sources, persistence and acceptance."
---

# Learning rewards specification

English | [中文](learning-rewards-spec.zh.md)

## Summary

The growth adventure encourages children to try, use strategies and revisit learning another day. Its entry lives in the conversation's right learning sidebar; the profile, library selection, conversational learning, course generation and existing classrooms follow the [learning workbench specification](learning-profile-spec.md). Rewards do not replace knowledge states or official grades.

## Table of Contents

- [Experience](#experience)
- [Award rules](#rules)
- [Family agreement](#family)
- [Storage and authorization](#storage)
- [Acceptance](#acceptance)

<a id="experience"></a>
## Experience

Home shows one compact growth entry. Choosing ocean, forest or space for the first time grants a welcome keepsake and starts counting new answers. All three themes share progress; switching neither resets progress nor issues duplicate marks. Every five goals unlocks a collectible, with all four available at fifteen steps. Later goals still create growth moments and advance family agreements, without inventing another collectible.

After a new answer has feedback, the sidebar offers a goal to review. The child reads the question, answer and feedback before completing it; the result shows a growth mark and encouragement, with choices to view the collection or stop for today. Paginated growth moments open original profile evidence and its conversation or classroom. Unreadable sources show their state rather than fabricated answers.

The guide explains that mistakes deserve encouragement; speed, time online and consecutive days do not matter; breaks never reset progress or remove collectibles. There are no rankings, lotteries, paid redemption or deadlines. Empty history, complete collections, offline reads, save conflicts and retries have explicit states. Everything stays in the existing sidebar, with keyboard access, narrow layouts, light and dark themes, and reduced motion support.

<a id="rules"></a>
## Award rules

Rewards read actual teaching-aid and listening submissions and cached official classroom answers from the existing profile. An answer needs a material identity, question, answer text or recording, known submission time and feedback. Submission must follow the first theme selection and cannot be in the future. Ordinary chat, opening courses, listening to explanations, parent observations and untimed old results earn no marks. Reading the album neither calls a model nor synchronizes external results.

Each question in the same material counts once per learner and term. Question identity uses Unicode NFKC and whitespace normalization; material identity excludes the session, teaching-aid instance and source revision, so regeneration, switching conversations and revision changes cannot award the same question twice. Completely reworded questions cannot reliably be recognized as identical; this version does not promise semantic deduplication.

“An attempt” does not require correctness and also applies when help is unknown. “You found a way” needs an explicit correct assessment and known help status; hints are allowed. “You remembered another day” needs distinct questions on the same explicit concept, material and index revision, both independently correct and at least twenty-four hours apart. Missing evidence never grants memory encouragement. Each completion grants one mark regardless of category; receipts retain their classification and are not reissued after later assessments.

<a id="family"></a>
## Family agreement

A parent and child may enter a shared activity of up to eighty characters. Saving starts counting the next five goals, without retroactive credit or spending marks. Once eligible, they arrange it together and manually mark it completed; the app never redeems it automatically. A new agreement explicitly replaces the current one and starts counting again, with an explanation before saving. Revision checks retain drafts on conflict and require review after refreshing.

<a id="storage"></a>
## Storage and authorization

The theme, start time, agreement and growth receipts live in the existing protected SQLite store, isolated by workspace learner and term. Award transactions recheck deduplication keys, so repeated clicks, network retries, multiple windows and process restarts cannot count twice. The client sends only an evidence ID, never points, categories or award times. The ledger does not copy original answers.

Remote calls reuse the profile's main-session authorization and check each source session individually. Inaccessible answers do not inform reward classification; receipts, counts and agreement progress are also filtered by session permission. Original receipts remain when access is restored. Read failures retain loaded content and offer retry; cancellation prevents writes. Rewards share the profile resource stream, stop reading when the sidebar is hidden and clear temporary views when switching sessions.

Growth moments return twenty receipts per page. Pending goals return at most ten distinct questions and their remaining total; completing them exposes the next batch. The deduplication ledger and profile aggregation grow with history, without adding that history to model context. Rewards add no model tools.

<a id="acceptance"></a>
## Acceptance

Automated coverage includes the opt-in boundary, actual answers and feedback, unknown time and help, encouragement for mistakes, spaced memory evidence, cross-session question deduplication, request retries, restart recovery, learner and session isolation, cancellation, pagination, theme switching, agreements and conflict recovery. Client coverage includes theme choice, feedback completion, collectibles, original evidence, full collections and retained learning entries.

Run plugin type checking, builds, tests and affected documentation checks. Use an isolated real DSH profile and Ego browser to inspect the right sidebar, narrow layouts and both color themes. Acceptance data stays in the isolated workspace. Publication and daily-profile updates follow separate user instructions.

## Dev Note

Actual checks and browser evidence are recorded at delivery; this specification does not claim unexecuted acceptance has passed.
