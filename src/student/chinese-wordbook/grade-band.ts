/** Deterministic primary-Chinese grade-band parser and adaptive defaults. */
import type { ChineseWordReviewMode } from './schema.ts'
import type { ChineseSheetStyle } from '../exams/schema.ts'

/** Primary school Chinese curriculum grade band (grades 1–2, 3–4, 5–6, or unspecified). */
export type ChineseGradeBand = 'lower' | 'middle' | 'upper' | 'unknown'

/** Parsed grade number and curriculum band derived from learner profile settings. */
export interface ParsedChineseGrade {
  grade: number | null
  band: ChineseGradeBand
}

/** Adaptive non-binding UI and pedagogy defaults keyed to the learner's current grade band. */
export interface ChineseGradeDefaults {
  band: ChineseGradeBand
  grade: number | null
  defaultSpaciousLayout: boolean
  defaultShowRubyPinyin: boolean
  defaultExpandHanziCard: boolean
  defaultWordbookReviewMode: ChineseWordReviewMode
  defaultDictationStyle: ChineseSheetStyle
  dictationRepeats: 1 | 2 | 3
  dictationPauseSeconds: 5 | 8 | 10 | 15
  dictationSlowSpeed: boolean
  defaultRecitationScope: 'sentence' | 'whole'
  defaultRecitationMask: 'full' | 'keywords' | 'clue' | 'blind'
  writingStageLabel: string
  writingGuidance: string
  examGuidance: string
}

const CN_NUM: Record<string, number> = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 }

/**
 * Parse a learner's configured grade string (e.g. "二年级下册", "3年级", "Grade 5") into a Chinese curriculum band.
 * Never guesses when grade is empty or unrecognized.
 */
export function parseChineseGrade(gradeText?: string | null): ParsedChineseGrade {
  const raw = (gradeText ?? '').trim()
  if (!raw) return { grade: null, band: 'unknown' }

  const cnMatch = raw.match(/([一二三四五六七八九])\s*年级/u)
  if (cnMatch) {
    const grade = CN_NUM[cnMatch[1]!] ?? null
    return { grade, band: bandFromGrade(grade) }
  }
  const numMatch = raw.match(/(?:小学|年级|grade|g)\s*([1-9])\b|\b([1-9])\s*年级/iu)
  const digit = numMatch?.[1] ?? numMatch?.[2]
  if (digit) {
    const grade = Number(digit)
    return { grade, band: bandFromGrade(grade) }
  }
  if (/低年级|低段/u.test(raw)) return { grade: null, band: 'lower' }
  if (/中年级|中段/u.test(raw)) return { grade: null, band: 'middle' }
  if (/高年级|高段/u.test(raw)) return { grade: null, band: 'upper' }
  return { grade: null, band: 'unknown' }
}

function bandFromGrade(grade: number | null): ChineseGradeBand {
  if (grade === null) return 'unknown'
  if (grade <= 2) return 'lower'
  if (grade <= 4) return 'middle'
  return 'upper'
}

/**
 * Resolve grade-adapted defaults for Chinese reading, wordbook, dictation, recitation, writing and exams.
 * Whenever the parent updates the learner's grade in the profile, these defaults automatically follow.
 */
export function chineseGradeDefaults(gradeText?: string | null): ChineseGradeDefaults {
  const { grade, band } = parseChineseGrade(gradeText)
  if (band === 'lower') {
    return {
      band,
      grade,
      defaultSpaciousLayout: true,
      defaultShowRubyPinyin: true,
      defaultExpandHanziCard: true,
      defaultWordbookReviewMode: 'recognize',
      defaultDictationStyle: 'pinyin-tianzi',
      dictationRepeats: 3,
      dictationPauseSeconds: 10,
      dictationSlowSpeed: true,
      defaultRecitationScope: 'sentence',
      defaultRecitationMask: 'clue',
      writingStageLabel: '低年级看图写话（1–2 年级）',
      writingGuidance: '当前为小学低年级（1–2 年级）看图写话阶段：重点引导孩子观察画面中的时间、地点、人物与动作，先说清 2–3 句完整通顺的话，正确使用逗号、句号和感叹号；修改时每次只聚焦 1 处（补齐句子要素或纠正明显错别字/标点），不追求长篇大论。',
      examGuidance: '当前为小学低年级（1–2 年级）：题干简短、贴近课本原句，侧重拼音识字、看拼音写词、简单词语搭配与课内句子理解，不出现超纲文言赏析或复杂长篇概括。',
    }
  }
  if (band === 'middle') {
    return {
      band,
      grade,
      defaultSpaciousLayout: false,
      defaultShowRubyPinyin: false,
      defaultExpandHanziCard: false,
      defaultWordbookReviewMode: 'dictate',
      defaultDictationStyle: 'tianzi',
      dictationRepeats: 2,
      dictationPauseSeconds: 8,
      dictationSlowSpeed: false,
      defaultRecitationScope: 'whole',
      defaultRecitationMask: 'keywords',
      writingStageLabel: '中年级起步习作（3–4 年级）',
      writingGuidance: '当前为小学中年级（3–4 年级）起步习作阶段：重点引导理清「起因—经过—结果」段落顺序，围绕一个中心把人物动作、神态或对话写具体（1–2 个自然段）；修改时每次聚焦 1–2 处（把干巴句子写具体、用上本单元好词、修正病句或错别字）。',
      examGuidance: '当前为小学中年级（3–4 年级）：侧重词语辨析、多音字、句式仿写、自然段大意概括与课内选段阅读理解；简答题提供 2–3 条清晰采分要点（rubricSteps）供家长核验。',
    }
  }
  if (band === 'upper') {
    return {
      band,
      grade,
      defaultSpaciousLayout: false,
      defaultShowRubyPinyin: false,
      defaultExpandHanziCard: false,
      defaultWordbookReviewMode: 'sentence',
      defaultDictationStyle: 'recitation-lines',
      dictationRepeats: 2,
      dictationPauseSeconds: 5,
      dictationSlowSpeed: false,
      defaultRecitationScope: 'whole',
      defaultRecitationMask: 'clue',
      writingStageLabel: '高年级篇章习作（5–6 年级）',
      writingGuidance: '当前为小学高年级（5–6 年级）篇章习作阶段：重点引导立意选材、详略得当、环境/心理细节描写与段落衔接；修改时每次聚焦 1–2 处具体提升点（深化中心、精炼用词、优化过渡或修辞），保留初稿与修改稿对照。',
      examGuidance: '当前为小学高年级（5–6 年级）：侧重篇章阅读理解（回原文找依据、分析修辞/人物情感、主旨概括）、古诗文默写与句式转换/仿写；简答题须给出分项采分要点（rubricSteps）供家长核验。',
    }
  }
  return {
    band: 'unknown',
    grade: null,
    defaultSpaciousLayout: false,
    defaultShowRubyPinyin: true,
    defaultExpandHanziCard: false,
    defaultWordbookReviewMode: 'recognize',
    defaultDictationStyle: 'pinyin-tianzi',
    dictationRepeats: 2,
    dictationPauseSeconds: 8,
    dictationSlowSpeed: false,
    defaultRecitationScope: 'sentence',
    defaultRecitationMask: 'clue',
    writingStageLabel: '小学写话／习作（未设年级）',
    writingGuidance: '学习档案尚未填写年级，请依据所选课文篇幅和难度自适应调整引导粒度，并在合适时机温和提醒家长可在「学习档案 → 基本资料」设置当前年级。',
    examGuidance: '依据所选语文课本正文的实际难度命题，简答题提供清晰采分要点（rubricSteps）供家长核验。',
  }
}
