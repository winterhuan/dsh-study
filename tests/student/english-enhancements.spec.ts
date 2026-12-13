import { describe, expect, it } from 'vitest'
import { isPhonicsPhrase, phonicsFamilyKeys, splitEnglishPhonics } from '../../src/student/vocabulary/phonics.ts'
import { extractVocabularyFromMarkdown } from '../../src/student/vocabulary/extract.ts'
import { vocabularyReviewStates } from '../../src/student/vocabulary/review-state.ts'
import { englishGradeDefaults } from '../../src/student/vocabulary/grade-band.ts'
import { buildEnglishDictationDraft } from '../../src/student/exams/english-dictation.ts'
import { buildMistakeRedoDraft } from '../../src/student/exams/mistake-paper.ts'
import { normalizedAnswer, scoreExamAnswer } from '../../src/student/exams/scoring.ts'
import { buildEnglishRecitationSlots, maskRecitationText, splitEnglishPassages } from '../../src/student/tutoring/recitation.ts'
import { deriveWritingPortfolio } from '../../src/student/tutoring/writing-archive.ts'
import { diffEnglishSpelling } from '../../src/student/client/text-diff.ts'
import type { ExamConcept, ExamQuestion, LearningEvidence, Mistake, StudentSessionId, VocabularyEntry } from '../../src/student/types.ts'

const sha = 'a'.repeat(64)
const concept: ExamConcept = {
  bookId: 'en-3a',
  indexSha256: sha,
  lessonId: 'u1',
  conceptId: 'c1',
  conceptTitle: 'Unit 1 Hello',
  pageId: 'p1',
  contentSha256: sha,
}

describe('English v1 foundations (phonics, vocabulary extraction, scoring)', () => {
  it('supports bounded English phrases and excludes common non-magic-e words', () => {
    expect(isPhonicsPhrase('ice cream')).toBe(true)
    expect(isPhonicsPhrase('get up')).toBe(true)
    expect(isPhonicsPhrase('中文B')).toBe(false)
    expect(isPhonicsPhrase('a'.repeat(41))).toBe(false)

    expect(splitEnglishPhonics('cake').filter(c => c.kind === 'magic-e').map(c => c.text)).toEqual(['a', 'e'])
    for (const word of ['come', 'have', 'love', 'live', 'give', 'some']) {
      expect(splitEnglishPhonics(word).some(c => c.kind === 'magic-e')).toBe(false)
    }
    expect(splitEnglishPhonics('watch').some(c => c.kind === 'digraph' && c.text === 'tch')).toBe(true)
    expect(phonicsFamilyKeys('cake')).toContain('a_e')
    expect(phonicsFamilyKeys('make')).toContain('a_e')
    expect(phonicsFamilyKeys('green tree')).toContain('ee')
  })

  it('extracts English vocabulary from Let\'s learn/spell sections, bracket IPA and POS glosses', () => {
    const markdown = [
      "## Let's learn",
      'pencil [ˈpensl] n. 铅笔',
      'get up v. 起床',
      '| eraser | [ɪˈreɪzə] | 橡皮 |',
      "## Let's spell",
      '- cake（蛋糕）',
    ].join('\n')
    const items = extractVocabularyFromMarkdown(markdown, {
      bookId: 'en-3a',
      pageId: 'p1',
      lessonId: 'u1',
      contentSha256: sha,
    })
    expect(items.find(i => i.term === 'pencil')).toMatchObject({ reading: 'ˈpensl', meaning: 'n. 铅笔' })
    expect(items.find(i => i.term === 'get up')).toMatchObject({ meaning: 'v. 起床' })
    expect(items.find(i => i.term === 'eraser')).toMatchObject({ reading: 'ɪˈreɪzə', meaning: '橡皮' })
    expect(items.find(i => i.term === 'cake')).toMatchObject({ meaning: '蛋糕' })
  })

  it('matches unambiguous English contractions without conflating ambiguous he\'s/she\'s/it\'s', () => {
    const q: ExamQuestion = {
      id: 'q1',
      kind: 'fill',
      prompt: 'Rewrite',
      options: [],
      maxPoints: 10,
      acceptedAnswers: ["I don't know."],
      hint: '',
      normalizeSpaces: true,
      caseSensitive: false,
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: true, ignoreHyphen: true, contractionInsensitive: true },
      rubric: 'Match contraction or expanded form',
      concepts: [concept],
    }
    expect(scoreExamAnswer(q, 'I do not know').status).toBe('correct')
    expect(scoreExamAnswer(q, "i don't know").status).toBe('correct')
    expect(normalizedAnswer(q, "can't")).toBe(normalizedAnswer(q, 'cannot'))
    expect(normalizedAnswer(q, "I'm")).toBe(normalizedAnswer(q, 'I am'))
    // Ambiguous "he's" (he is vs he has) is not blindly expanded.
    expect(normalizedAnswer(q, "he's")).not.toBe(normalizedAnswer(q, 'he is'))

    const shortQ: ExamQuestion = { ...q, kind: 'short-answer' }
    const shortRes = scoreExamAnswer(shortQ, 'I like apples.')
    expect(shortRes.status).toBe('pending')
    expect(shortRes.reason).not.toContain('语文')
  })
})

describe('English v1.1 dictation papers, wordbook linkage, recitation and spelling diff', () => {
  const entries: VocabularyEntry[] = [
    {
      id: 'w1',
      revision: 1,
      term: 'elephant',
      normalized: 'elephant',
      reading: 'ˈelɪfənt',
      meaning: '大象',
      note: 'n. 可数名词',
      sources: [{ bookId: 'en-3a', pageId: 'p1', lessonId: 'u1', indexSha256: sha, contentSha256: sha, sentence: 'Look at the elephant at the zoo.' }],
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: 'w2',
      revision: 1,
      term: 'ice cream',
      normalized: 'ice cream',
      reading: '',
      meaning: '冰淇淋',
      note: '',
      sources: [{ bookId: 'en-3a', pageId: 'p1', lessonId: 'u1', indexSha256: sha, contentSha256: sha, sentence: 'I like ice cream.' }],
      createdAt: 1000,
      updatedAt: 1000,
    },
  ]

  it('builds zero-LLM English dictation drafts without leaking target spellings and links wordbookEntryId', () => {
    for (const mode of ['listen-spell', 'meaning-spell', 'context-cloze'] as const) {
      const version = buildEnglishDictationDraft(
        {
          requestId: 'req-1',
          paperId: 'paper-1',
          title: 'Unit 1 Dictation',
          bookId: 'en-3a',
          lessonId: 'u1',
          indexSha256: sha,
          source: 'wordbook',
          mode,
          style: 'four-line',
          firstMode: 'paper',
          includeAudioPrompt: true,
          includeMeaningPrompt: true,
          entryIds: ['w1', 'w2'],
          pointsPerQuestion: 10,
        },
        { scopeTitle: 'Unit 1', concept },
        { entries },
      )
      expect(version.subject).toBe('english')
      expect(version.questions).toHaveLength(2)
      for (const q of version.questions) {
        expect(q.kind).toBe('dictation')
        expect(q.englishSheet?.style).toBe('four-line')
        expect(q.englishSheet?.wordbookEntryId).toBeTruthy()
        expect(q.prompt.toLowerCase()).not.toContain(q.acceptedAnswers[0]!.toLowerCase())
        expect(q.audioPrompt?.kind).toBe('tts')
        expect(q.audioPrompt?.showText).toBe(false)
      }
    }
  })

  it('builds English mistake re-dictation drafts and feeds exam results back into vocabularyReviewStates', () => {
    const mistake: Mistake = {
      id: 'm1',
      batchId: 'b1',
      number: '1',
      stem: 'I like to eat elephant cookies.',
      answer: 'elefant',
      reference: 'elephant',
      note: 'ph 發 /f/',
      judgment: 'wrong',
      grading: 'parent',
      confirmed: true,
      errorTags: ['spelling'],
      regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }],
      links: [],
    }
    const version = buildEnglishDictationDraft(
      {
        requestId: 'req-2',
        paperId: 'paper-2',
        title: 'Spelling Retest',
        bookId: 'en-3a',
        lessonId: 'u1',
        indexSha256: sha,
        source: 'mistakes',
        mode: 'listen-spell',
        style: 'lined',
        firstMode: 'paper',
        includeAudioPrompt: true,
        includeMeaningPrompt: false,
        mistakeIds: ['m1'],
        pointsPerQuestion: 10,
      },
      { scopeTitle: 'Unit 1', concept },
      { mistakes: [mistake] },
    )
    expect(version.questions[0]?.acceptedAnswers).toEqual(['elephant'])
    expect(version.questions[0]?.prompt.toLowerCase()).not.toContain('elephant')

    const now = Date.now()
    const examRow: LearningEvidence = {
      id: 'exam/a1/q1',
      at: now,
      sessionId: 's1' as StudentSessionId,
      title: 'Unit 1',
      question: 'Listen and spell #1',
      answer: 'elefant',
      feedback: 'Spelling error',
      recording: false,
      source: 'exam',
      outcome: 'incorrect',
      hint: 'independent',
      exam: {
        attemptId: 'a1',
        questionId: 'q1',
        versionId: 'v1',
        paperId: 'paper-1',
        bookId: 'en-3a',
        wordbookEntryId: 'w1',
        code: 'E01',
        maxPoints: 10,
        conceptId: 'c1',
        lessonId: 'u1',
        indexSha256: sha,
        conceptTitle: 'Unit 1 Hello',
      },
    }
    const states = vocabularyReviewStates(entries, [examRow], now)
    expect(states.w1).toBe('weak')
    expect(states.w2).toBe('unknown')
  })

  it('splits English textbook passages and applies four-tier word masking preserving speaker labels', () => {
    const pages = [
      [
        "# Unit 1 Let's talk",
        'Sarah: Hello, I am Sarah!（你好，我是萨拉！）',
        'Mike: Nice to meet you, Sarah.',
        '## Vocabulary',
        'hello 你好',
      ].join('\n'),
    ]
    const segments = splitEnglishPassages(pages)
    expect(segments.map(s => s.text)).toEqual([
      "Unit 1 Let's talk",
      'Sarah: Hello, I am Sarah!',
      'Mike: Nice to meet you, Sarah.',
    ])

    const clueSlots = buildEnglishRecitationSlots('Sarah: Hello, Sarah!', 'clue')
    // Speaker label "Sarah" stays unmasked
    expect(clueSlots[0]).toMatchObject({ char: 'Sarah', masked: false })
    expect(maskRecitationText('Sarah: Hello, Sarah!', 'clue', 'english')).toMatch(/^Sarah: H_{4}, S_{4}!$/u)
    expect(maskRecitationText('I like apples.', 'blind', 'english')).not.toContain('apples')
    const kwSlots = buildEnglishRecitationSlots('I like apples and bananas.', 'keywords')
    expect(kwSlots.some(s => s.masked)).toBe(true)
    expect(kwSlots.some(s => !s.masked && /[A-Za-z]/u.test(s.char))).toBe(true)
  })

  it('produces letter-level diffs for English spelling review', () => {
    const diff = diffEnglishSpelling('because', 'becuase')
    expect(diff.some(part => part.removed)).toBe(true)
    expect(diff.some(part => part.added)).toBe(true)
    expect(diff.filter(part => !part.added).map(part => part.value).join('')).toBe('because')
    expect(diff.filter(part => !part.removed).map(part => part.value).join('')).toBe('becuase')
  })
})

describe('English v1.2 grade adaptation, writing portfolio and English mistake redo papers', () => {
  it('adapts defaults across lower, middle, upper and unknown grade bands', () => {
    const lower = englishGradeDefaults('二年级下册')
    expect(lower.band).toBe('lower')
    expect(lower.defaultSpaciousLayout).toBe(true)
    expect(lower.defaultWordReviewMode).toBe('listen-phonics')
    expect(lower.defaultDictationStyle).toBe('four-line')
    expect(lower.dictationRepeats).toBe(3)

    const middle = englishGradeDefaults('4年级')
    expect(middle.band).toBe('middle')
    expect(middle.defaultWordReviewMode).toBe('spell')
    expect(middle.defaultDictationStyle).toBe('four-line')

    const upper = englishGradeDefaults('Grade 6')
    expect(upper.band).toBe('upper')
    expect(upper.defaultWordReviewMode).toBe('context')
    expect(upper.defaultDictationStyle).toBe('lined')
    expect(upper.defaultRoleplayMode).toBe('blind')

    const unknown = englishGradeDefaults('')
    expect(unknown.band).toBe('unknown')
  })

  it('derives an isolated English writing portfolio from native writing submissions', () => {
    const evidence: LearningEvidence[] = [
      {
        id: 's1/1',
        at: 1000,
        sessionId: 's1' as StudentSessionId,
        title: '英语写句仿写 · Unit 1',
        question: 'First draft',
        answer: 'i like apple.',
        feedback: '',
        recording: false,
        source: 'conversation',
        outcome: 'unknown',
        hint: 'unknown',
        selection: { kind: 'writing', bookId: 'en-3a', lessonId: 'u1', indexSha256: sha },
      },
      {
        id: 's1/2',
        at: 2000,
        sessionId: 's1' as StudentSessionId,
        title: '英语写句仿写 · Unit 1',
        question: 'Revised draft',
        answer: 'I like red apples.',
        feedback: '',
        recording: false,
        source: 'conversation',
        outcome: 'unknown',
        hint: 'unknown',
        selection: { kind: 'writing', bookId: 'en-3a', lessonId: 'u1', indexSha256: sha },
      },
      {
        id: 's1/3',
        at: 3000,
        sessionId: 's1' as StudentSessionId,
        title: '写话伴学 · 第一课',
        question: 'Chinese draft',
        answer: '今天天气很好。',
        feedback: '',
        recording: false,
        source: 'conversation',
        outcome: 'unknown',
        hint: 'unknown',
        selection: { kind: 'writing', bookId: 'zh-2a', lessonId: 'l1', indexSha256: sha },
      },
    ]
    const enPortfolio = deriveWritingPortfolio(evidence, new Set(['en-3a']))
    expect(enPortfolio).toHaveLength(1)
    expect(enPortfolio[0]).toMatchObject({
      firstDraft: 'i like apple.',
      latestDraft: 'I like red apples.',
      draftCount: 2,
    })
  })

  it('builds zero-LLM English mistake redo papers with English matching rules', () => {
    const mistake: Mistake = {
      id: 'm1',
      batchId: 'b1',
      number: '3',
      stem: 'She ____ (go) to school by bus every day.',
      answer: 'go',
      reference: 'goes',
      note: '第三人称单数加 -es',
      judgment: 'wrong',
      grading: 'parent',
      confirmed: true,
      errorTags: ['grammar'],
      regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }],
      links: [],
    }
    const draft = buildMistakeRedoDraft(
      {
        requestId: 'req-m1',
        paperId: 'paper-m1',
        title: 'English Grammar Redo',
        mode: 'redo',
        firstMode: 'paper',
        rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
        mistakeIds: ['m1'],
        pointsPerQuestion: 10,
      },
      [{ mistake, concept, sourceTitle: 'Unit 1 Quiz' }],
      'english',
    )
    expect(draft.subject).toBe('english')
    expect(draft.questions[0]?.kind).toBe('fill')
    expect(draft.questions[0]?.answerRules?.contractionInsensitive).toBe(true)
    expect(draft.questions[0]?.acceptedAnswers).toEqual(['goes'])
  })
})
