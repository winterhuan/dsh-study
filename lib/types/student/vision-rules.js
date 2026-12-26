/** Single source of truth for primary-school grading marks and subject handwriting fidelity rules across vision pipelines. */
/** Primary-school marking-color rule shared by mistake, workbook, and paper-exam vision prompts. */
export const PRIMARY_MARKING_COLOR_RULE = 'Marking color rule (CRITICAL for primary-school papers): a RED checkmark (✓/√) alone with no red circle, red cross, red slash or deduction means the question was answered correctly on first pass. A BLACK/DARK/PENCIL checkmark (✓/√) is a post-correction recheck mark on a MISTAKE that the child already corrected; ANY question carrying a black/dark checkmark, a red circle around an answer/blank/number, a red cross (×), a red half-check/slash, or a direct red deduction mark is an ORIGINAL MISTAKE, EVEN IF the child has already written or overwritten the correct answer during correction. Verify the mark is directly on that sub-question rather than misattributing a margin score (like -1 or -4) to a neighboring red-checked correct item.';
/** Transcription guidance for marked papers and close-ups. */
export const RESPONSE_EVIDENCE_RULE = ' Keep every equals sign and blank in the stem. For multiple blanks or subquestions supply parts in print order, each with prompt, answer, reference (empty unless printed), judgment (unknown, correct, wrong, partial, blank). Never combine blanks as alternatives. answer is only the currently visible learner response. Include responseEvidence {firstResponseStatus,firstResponse,correctedResponse,marking}. firstResponseStatus is visible if the original can be read, not-recorded if overwritten or missing, unclear if uncertain. firstResponse must be null unless visible. Never guess the first answer or its cause from a correction. correctedResponse is the later learner correction or null, never teacher writing. marking is wrong for clear original errors including dark rechecks, correct for red check alone, none if absent, unclear if ambiguous.';
/** Additional paper-exam instruction separating crossed-out drafts and parent/teacher red-pen marks from the learner's response. */
export const EXAM_PAPER_ANNOTATION_RULE = 'Distinguish crossed-out or erased drafts from the learner’s intended final handwritten answer, noting crossed-out work only in reason. If the paper was already marked by a parent or teacher in red pen, NEVER copy a red-pen correction as the learner’s response; transcribe only the learner’s own handwriting and follow the primary-school marking color rule (red checkmark alone = correct; black/dark checkmark or red circle/cross = originally wrong, even if corrected later, and note the visible marking in reason).';
/** Return subject-specific anti-autocorrect guidance shared by mistakes, workbooks, and paper exams. */
export function subjectHandwritingGuidance(subject, mode) {
    if (subject === 'chinese') {
        const suffix = mode === 'mistake'
            ? ' mark suspected miswritten or non-standard strokes as [疑似错字] with a tight, clear crop region for parent visual inspection, and you may suggest errorTags from pinyin, typo, polyphone, word-usage, recitation, sentence or reading.'
            : mode === 'exam'
                ? ' mark clearly malformed or non-standard strokes as [疑似错字] and note the stroke difference briefly in reason for parent visual inspection.'
                : ' mark suspected miswritten or non-standard strokes as [疑似错字] instead of silently fixing them.';
        return ' For Chinese papers, transcribe the child’s handwritten characters stroke-faithfully and NEVER auto-correct miswritten, look-alike, missing-stroke or extra-stroke characters into standard correct words based on context;' + suffix;
    }
    if (subject === 'math') {
        const suffix = mode === 'mistake'
            ? ' distinguish equation setup from arithmetic result, mark illegible digits [待核对], include every referenced geometry figure, number line or table completely in regions, and you may suggest errorTags from calculation, concept, reading-condition, modeling, unit-format, geometry-visual or verification.'
            : mode === 'exam'
                ? ' transcribe intermediate equations/column work and the final answer verbatim as written, preserving omitted units and marking illegible digits as unreadable.'
                : ' distinguish equation setup from arithmetic result, preserve missing units, and mark illegible digits [待核对].';
        return ' For math papers, transcribe the child’s handwritten equations, intermediate column/step work, cross-outs, missing units and wrong final digits verbatim and NEVER auto-correct mathematically wrong work into a correct value;' + suffix;
    }
    if (subject === 'english') {
        const suffix = mode === 'mistake'
            ? ' mark illegible letters [待核对] with a clear crop region for parent inspection, and you may suggest errorTags from spelling, grammar, vocabulary, comprehension or listening; the parent confirms them.'
            : mode === 'exam'
                ? ' mark illegible letters as unreadable and note the visual ambiguity briefly in reason for parent inspection.'
                : ' mark illegible letters [待核对] instead of guessing standard spelling.';
        return ' For English papers, transcribe the learner’s handwritten letters, capitalization, spacing, apostrophes, punctuation and word endings (-s, -es, -ed, -ing) verbatim and NEVER auto-correct misspelled words (such as "aple" or "becuase"), swapped letters, wrong capitalization or grammatical errors into standard English based on context;' + suffix;
    }
    return '';
}
/** True when a transcribed response contains an explicit ambiguity marker requiring human inspection instead of deterministic scoring. */
export function hasAmbiguousTranscriptionMarker(response) {
    return /\[疑似错字\]|\[待核对\]/u.test(response);
}
//# sourceMappingURL=vision-rules.js.map