/** Deterministic primary-English grade-band parser and adaptive defaults. */
import { parseChineseGrade, type ChineseGradeBand } from '../chinese-wordbook/grade-band.ts'
import type { EnglishWordReviewMode } from './schema.ts'
import type { EnglishSheetStyle } from '../exams/schema.ts'

/** Primary school English curriculum grade band (grades 1–2, 3–4, 5–6, or unspecified). */
export type EnglishGradeBand = ChineseGradeBand

/** Adaptive non-binding UI and pedagogy defaults keyed to the learner's current grade band. */
export interface EnglishGradeDefaults {
  band: EnglishGradeBand
  grade: number | null
  defaultSpaciousLayout: boolean
  defaultWordReviewMode: EnglishWordReviewMode
  defaultDictationStyle: EnglishSheetStyle
  dictationRepeats: 1 | 2 | 3
  dictationPauseSeconds: 5 | 8 | 10 | 15
  dictationSlowSpeed: boolean
  defaultRoleplayMode: 'script' | 'blind'
  defaultRecitationScope: 'sentence' | 'whole'
  defaultRecitationMask: 'full' | 'keywords' | 'clue' | 'blind'
  roleplayGuidance: string
  writingStageLabel: string
  writingGuidance: string
  examGuidance: string
}

/**
 * Resolve grade-adapted defaults for English reading, vocabulary review, dictation sheets, recitation, role-play, writing and exams.
 * Whenever the parent updates the learner's grade in the profile, these defaults automatically follow while always permitting manual override.
 */
export function englishGradeDefaults(gradeText?: string | null): EnglishGradeDefaults {
  const { grade, band } = parseChineseGrade(gradeText)
  if (band === 'lower') {
    return {
      band,
      grade,
      defaultSpaciousLayout: true,
      defaultWordReviewMode: 'listen-phonics',
      defaultDictationStyle: 'four-line',
      dictationRepeats: 3,
      dictationPauseSeconds: 10,
      dictationSlowSpeed: true,
      defaultRoleplayMode: 'script',
      defaultRecitationScope: 'sentence',
      defaultRecitationMask: 'clue',
      roleplayGuidance: '当前为小学低年级英语启蒙阶段（1–2 年级）：每轮台词控制在 3–6 个核心词的极短句，围绕打招呼、颜色、数字、动物或日常物品开展问答，允许孩子复述或替换 1 个关键词。',
      writingStageLabel: '低年级英文看图补词与仿说单句（1–2 年级）',
      writingGuidance: '当前为小学低年级英语（1–2 年级）：重点引导看图认词、拼出核心单词，并在句型模板中补全 1–2 个词形成完整简单句（例如 "This is a ..." / "I like ..."）；每次只核对 1 处（首字母大写、句末标点或 1 个核心词拼写），不要求写段落。',
      examGuidance: '当前为小学低年级英语（1–2 年级）：题干极简、贴近课本词汇与图片情景，侧重词汇认读、简单情景问答和自然拼读字母音，不出长篇阅读理解或复杂时态转换。',
    }
  }
  if (band === 'middle') {
    return {
      band,
      grade,
      defaultSpaciousLayout: false,
      defaultWordReviewMode: 'spell',
      defaultDictationStyle: 'four-line',
      dictationRepeats: 2,
      dictationPauseSeconds: 8,
      dictationSlowSpeed: false,
      defaultRoleplayMode: 'script',
      defaultRecitationScope: 'sentence',
      defaultRecitationMask: 'keywords',
      roleplayGuidance: '当前为小学中年级英语起步阶段（3–4 年级）：围绕本课 Talking time / Let’s talk 句型开展 2–3 轮对话，鼓励替换人称、时间、地点或偏好关键词，逐步减少逐字提示。',
      writingStageLabel: '中年级英文看图写句与对话仿写（3–4 年级）',
      writingGuidance: '当前为小学中年级英语（3–4 年级）：重点引导围绕图片或生活话题写出 2–4 句完整英文句子（或 2 轮简短对话仿写），用上本单元核心词和基本句型；修改时每次只聚焦 1–2 处（大小写与句末标点、单词拼写、单复数或 be 动词搭配）。',
      examGuidance: '当前为小学中年级英语（3–4 年级）：侧重核心词汇拼写、情景对话选择、简单句型填空与 3–5 句短对话阅读判断/单选；阅读题组放入 passages 并关联 2–3 小题，简答题提供清晰采分要点（rubricSteps）。',
    }
  }
  if (band === 'upper') {
    return {
      band,
      grade,
      defaultSpaciousLayout: false,
      defaultWordReviewMode: 'context',
      defaultDictationStyle: 'lined',
      dictationRepeats: 2,
      dictationPauseSeconds: 5,
      dictationSlowSpeed: false,
      defaultRoleplayMode: 'blind',
      defaultRecitationScope: 'whole',
      defaultRecitationMask: 'keywords',
      roleplayGuidance: '当前为小学高年级英语综合运用阶段（5–6 年级）：默认鼓励脱离原文自由回应与追问，引导学生运用本单元核心句型和恰当时态（一般现在时、现在进行时、一般过去时或一般将来时）拓展 1–2 句理由或细节。',
      writingStageLabel: '高年级英文小短文仿写（5–6 年级）',
      writingGuidance: '当前为小学高年级英语（5–6 年级）：重点引导围绕单元主题写出 5–6 句连贯小短文（有开头、2–3 个具体细节与简短结尾），善用连接词（and / but / because / then）并保持人称和时态一致；修改时每次聚焦 1–2 处（时态与主谓一致、拼写与标点、把简单句补充具体）。',
      examGuidance: '当前为小学高年级英语（5–6 年级）：侧重语境词汇运用、人称与时态填空、句型转换/仿写及 60–120 词短文阅读理解（放入 passages 并关联 3–4 小题）；简答与仿写题提供 2–4 条分项采分要点（rubricSteps）供家长核验。',
    }
  }
  return {
    band: 'unknown',
    grade: null,
    defaultSpaciousLayout: false,
    defaultWordReviewMode: 'listen-phonics',
    defaultDictationStyle: 'four-line',
    dictationRepeats: 2,
    dictationPauseSeconds: 8,
    dictationSlowSpeed: false,
    defaultRoleplayMode: 'script',
    defaultRecitationScope: 'sentence',
    defaultRecitationMask: 'clue',
    roleplayGuidance: '学习档案尚未填写年级，请依据所选英语课文难度控制每轮台词长度，并在合适时机温和提醒家长可在「学习档案 → 基本资料」设置当前年级。',
    writingStageLabel: '小学英语写句与仿写（未设年级）',
    writingGuidance: '学习档案尚未填写年级，请依据所选英语课文的词汇量和句型难度自适应调整写句数量与支架粒度，不代写整段范文。',
    examGuidance: '依据所选英语课本正文的词汇与句型难度命题；阅读理解题将短文放入 passages 并关联多道小题，简答题提供清晰采分要点（rubricSteps）。',
  }
}
